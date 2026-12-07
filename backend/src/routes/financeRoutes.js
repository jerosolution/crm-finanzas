import express from 'express';
import { Client } from '../models/Client.js';
import { Sale } from '../models/Sale.js';
import { Payment } from '../models/Payment.js';
import { Activity } from '../models/Activity.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { enrichClientsWithCredit } from '../services/creditService.js';

const router = express.Router();
router.use(requireAuth);

// Panel de Finanzas: vencimientos, deuda total, aprobaciones pendientes y clientes en riesgo
router.get('/dashboard', async (_req, res) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const in7Days = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [clients, openSales, pendingSales, recentPayments] = await Promise.all([
      Client.find({ active: true }).populate('assignedSeller', 'name').lean(),
      Sale.find({ status: 'aprobada' })
        .populate('client', 'name taxId phone contactName creditLimit')
        .populate('seller', 'name')
        .sort({ dueDate: 1 })
        .lean(),
      Sale.find({ status: 'pendiente_aprobacion' })
        .populate('client', 'name taxId creditLimit')
        .populate('seller', 'name')
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find()
        .populate('client', 'name')
        .populate('sale', 'number')
        .populate('recordedBy', 'name')
        .sort({ date: -1 })
        .limit(15)
        .lean(),
    ]);

    const enrichedClients = await enrichClientsWithCredit(clients);

    let totalReceivable = 0;
    let totalOverdue = 0;
    let totalUpcoming7d = 0;
    const dueSchedule = [];

    for (const s of openSales) {
      const remaining = Math.max(0, Number(s.total) - Number(s.paidAmount || 0));
      if (remaining <= 0) continue;

      totalReceivable += remaining;
      const due = new Date(s.dueDate);
      const daysDiff = Math.ceil((due.getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000));

      let dueStatus = 'vigente';
      if (due < startOfToday) {
        dueStatus = 'vencido';
        totalOverdue += remaining;
      } else if (due <= in7Days) {
        dueStatus = 'por_vencer';
        totalUpcoming7d += remaining;
      }

      dueSchedule.push({
        ...s,
        remaining,
        daysDiff,
        dueStatus,
      });
    }

    const blockedClients = enrichedClients.filter((c) => c.credit.status === 'bloqueado');
    const alertClients = enrichedClients.filter((c) => c.credit.status === 'alerta');
    const okClients = enrichedClients.filter((c) => c.credit.status === 'habilitado');

    res.json({
      kpis: {
        totalReceivable,
        totalOverdue,
        totalUpcoming7d,
        pendingApprovals: pendingSales.length,
        blockedClientsCount: blockedClients.length,
        alertClientsCount: alertClients.length,
        okClientsCount: okClients.length,
        totalClientsCount: enrichedClients.length,
      },
      dueSchedule,
      pendingSales,
      recentPayments,
      riskClients: [...blockedClients, ...alertClients],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar el panel de finanzas' });
  }
});

// Registrar pago / abono (SOLO Finanzas / Admin)
router.post('/payments', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { clientId, saleId, amount, method, reference, date, notes } = req.body || {};
    const numAmount = Number(amount);

    if (!clientId || !numAmount || numAmount <= 0) {
      return res.status(400).json({ error: 'Indica un cliente y un monto mayor a 0' });
    }

    const client = await Client.findById(clientId);
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const payment = await Payment.create({
      client: client._id,
      sale: saleId || null,
      amount: numAmount,
      method: ['transferencia', 'efectivo', 'cheque', 'tarjeta'].includes(method)
        ? method
        : 'transferencia',
      reference: reference ? String(reference).trim() : '',
      date: date ? new Date(date) : new Date(),
      recordedBy: req.user._id,
      notes: notes ? String(notes).trim() : '',
    });

    // Imputar pago: si eligió una venta, aplicar a esa; si no, FIFO a las ventas más viejas
    let remainingToApply = numAmount;
    if (saleId) {
      const targetSale = await Sale.findOne({ _id: saleId, client: client._id, status: 'aprobada' });
      if (targetSale) {
        const owed = Math.max(0, targetSale.total - targetSale.paidAmount);
        const applied = Math.min(owed, remainingToApply);
        targetSale.paidAmount += applied;
        if (targetSale.paidAmount >= targetSale.total) {
          targetSale.status = 'pagada';
        }
        await targetSale.save();
        remainingToApply -= applied;
      }
    }

    if (remainingToApply > 0) {
      const openSales = await Sale.find({ client: client._id, status: 'aprobada' }).sort({
        dueDate: 1,
      });
      for (const s of openSales) {
        if (remainingToApply <= 0) break;
        const owed = Math.max(0, s.total - s.paidAmount);
        if (owed <= 0) continue;
        const applied = Math.min(owed, remainingToApply);
        s.paidAmount += applied;
        if (s.paidAmount >= s.total) {
          s.status = 'pagada';
        }
        await s.save();
        remainingToApply -= applied;
      }
    }

    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'pago',
      summary: `Cobro registrado por $${numAmount.toLocaleString('es-AR')} (${payment.method})`,
      outcome: reference ? `Ref: ${reference}` : notes ? String(notes).trim() : '',
    });

    res.status(201).json({ payment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo registrar el pago' });
  }
});

// Reprogramar fecha de vencimiento de un cobro/comprobante a una fecha exacta (SOLO Finanzas / Admin)
router.patch('/sales/:id/due-date', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { dueDate, reason } = req.body || {};
    if (!dueDate) {
      return res.status(400).json({ error: 'Selecciona una nueva fecha de vencimiento' });
    }
    const parsedDate = new Date(`${String(dueDate).slice(0, 10)}T12:00:00`);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'Fecha inválida' });
    }

    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ error: 'Comprobante no encontrado' });

    const prevDate = new Date(sale.dueDate).toLocaleDateString('es-AR');
    const nextDate = parsedDate.toLocaleDateString('es-AR');
    sale.dueDate = parsedDate;
    await sale.save();

    await Activity.create({
      client: sale.client,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'cobranza',
      summary: `Vencimiento de ${sale.number} reprogramado de ${prevDate} a ${nextDate}`,
      outcome: reason ? String(reason).trim() : 'Nueva fecha de cobro acordada',
    });

    res.json({ sale });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo reprogramar la fecha de vencimiento' });
  }
});

export default router;

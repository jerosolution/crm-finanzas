import express from 'express';
import { Client } from '../models/Client.js';
import { Sale } from '../models/Sale.js';
import { Payment } from '../models/Payment.js';
import { Activity } from '../models/Activity.js';
import { Reminder } from '../models/Reminder.js';
import { Employee } from '../models/Employee.js';
import { EmployeeMovement } from '../models/EmployeeMovement.js';
import { PayrollClose } from '../models/PayrollClose.js';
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
    const { clientId, saleId, allocations, amount, method, reference, date, notes } = req.body || {};
    const numAmount = Number(amount);

    if (!clientId || !numAmount || numAmount <= 0) {
      return res.status(400).json({ error: 'Indica un cliente y un monto mayor a 0' });
    }

    const client = await Client.findById(clientId);
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const hasExplicitAllocations = Array.isArray(allocations) && allocations.length > 0;
    const primarySaleId = hasExplicitAllocations
      ? allocations.length === 1
        ? allocations[0].saleId || null
        : null
      : saleId || null;

    let remainingToApply = numAmount;
    const appliedDetails = [];

    if (hasExplicitAllocations) {
      for (const item of allocations) {
        if (remainingToApply <= 0) break;
        const targetId = item?.saleId;
        const requested = Number(item?.amount || 0);
        if (!targetId || requested <= 0) continue;

        const targetSale = await Sale.findOne({
          _id: targetId,
          client: client._id,
          status: 'aprobada',
        });
        if (!targetSale) continue;

        const owed = Math.max(0, targetSale.total - targetSale.paidAmount);
        if (owed <= 0) continue;

        const applied = Math.min(owed, requested, remainingToApply);
        if (applied <= 0) continue;

        targetSale.paidAmount += applied;
        if (targetSale.paidAmount >= targetSale.total) {
          targetSale.status = 'pagada';
        }
        await targetSale.save();
        remainingToApply = Math.max(0, remainingToApply - applied);
        appliedDetails.push(`${targetSale.number} ($${applied.toLocaleString('es-AR')})`);
      }
    } else {
      // Flujo individual o FIFO automático (compatibilidad con cobro rápido)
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
          if (applied > 0) {
            appliedDetails.push(`${targetSale.number} ($${applied.toLocaleString('es-AR')})`);
          }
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
          appliedDetails.push(`${s.number} ($${applied.toLocaleString('es-AR')})`);
        }
      }
    }

    const extraNotes = [
      notes ? String(notes).trim() : '',
      appliedDetails.length > 1 ? `Imputado a: ${appliedDetails.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const payment = await Payment.create({
      client: client._id,
      sale: primarySaleId,
      amount: numAmount,
      method: ['transferencia', 'efectivo', 'cheque', 'tarjeta'].includes(method)
        ? method
        : 'transferencia',
      reference: reference ? String(reference).trim() : '',
      date: date ? new Date(date) : new Date(),
      recordedBy: req.user._id,
      notes: extraNotes,
    });

    const outcomeParts = [
      reference ? `Ref: ${reference}` : '',
      appliedDetails.length > 0 ? `Facturas: ${appliedDetails.join(', ')}` : '',
      notes ? String(notes).trim() : '',
    ].filter(Boolean);

    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'pago',
      summary: `Cobro registrado por $${numAmount.toLocaleString('es-AR')} (${payment.method})`,
      outcome: outcomeParts.join(' · '),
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

// --- Conciliación Bancaria y de Cuentas (SOLO Finanzas / Admin) ---
router.get('/reconciliation', requireRole('admin', 'finanzas'), async (_req, res) => {
  try {
    const [bankEvents, payments, sales, clients] = await Promise.all([
      Activity.find({ type: 'pago_banco' })
        .populate('client', 'name contactName phone')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Payment.find()
        .populate('client', 'name')
        .populate('sale', 'number')
        .sort({ date: -1 })
        .limit(100)
        .lean(),
      Sale.find({ status: { $in: ['aprobada', 'pagada'] } })
        .populate('client', 'name')
        .sort({ issueDate: -1 })
        .limit(100)
        .lean(),
      Client.find({ active: true }).sort({ name: 1 }).lean(),
    ]);

    const enrichedClients = await enrichClientsWithCredit(clients);

    res.json({
      bankEvents,
      payments,
      sales,
      clients: enrichedClients,
    });
  } catch {
    res.status(500).json({ error: 'Error al cargar conciliación bancaria' });
  }
});

router.patch('/reconciliation/sale/:id', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { reconciled, reconcileNote } = req.body || {};
    const update = {};
    if (['conciliado', 'pendiente', 'con_diferencia'].includes(reconciled)) {
      update.reconciled = reconciled;
    }
    if (reconcileNote !== undefined) update.reconcileNote = String(reconcileNote).trim();
    const sale = await Sale.findByIdAndUpdate(req.params.id, { $set: update }, { new: true }).lean();
    if (!sale) return res.status(404).json({ error: 'Comprobante no encontrado' });
    res.json({ sale });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar la conciliación del comprobante' });
  }
});

router.patch('/reconciliation/payment/:id', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { reconciled, reconcileNote } = req.body || {};
    const update = {};
    if (['conciliado', 'pendiente', 'con_diferencia'].includes(reconciled)) {
      update.reconciled = reconciled;
    }
    if (reconcileNote !== undefined) update.reconcileNote = String(reconcileNote).trim();
    const payment = await Payment.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true }
    ).lean();
    if (!payment) return res.status(404).json({ error: 'Pago no encontrado' });
    res.json({ payment });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar la conciliación del pago' });
  }
});

router.patch('/reconciliation/client/:id', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { reconciliationStatus, reconciledBalance, reconciliationNotes } = req.body || {};
    const status = ['conciliado', 'pendiente', 'con_diferencia'].includes(reconciliationStatus)
      ? reconciliationStatus
      : 'conciliado';
    const balance = Number(reconciledBalance ?? 0);
    const notes = reconciliationNotes ? String(reconciliationNotes).trim() : '';

    const client = await Client.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          reconciliationStatus: status,
          lastReconciledAt: new Date(),
          reconciledBalance: balance,
          reconciliationNotes: notes,
        },
      },
      { new: true }
    ).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'conciliacion',
      summary:
        status === 'conciliado'
          ? `Cuenta conciliada ($${Math.round(balance).toLocaleString('es-AR')})`
          : `Conciliación registrada como "${status}"`,
      outcome: notes,
    });

    res.json({ client });
  } catch {
    res.status(500).json({ error: 'No se pudo registrar la conciliación del cliente' });
  }
});

// Respaldo JSON completo de la base de datos (sin contraseñas) — SOLO Finanzas / Admin
router.get('/export-backup', requireRole('admin', 'finanzas'), async (_req, res) => {
  try {
    const [clients, sales, payments, activities, reminders, employees, staffMovements, payrollCloses] =
      await Promise.all([
        Client.find().lean(),
        Sale.find().lean(),
        Payment.find().lean(),
        Activity.find().lean(),
        Reminder.find().lean(),
        Employee.find().lean(),
        EmployeeMovement.find().lean(),
        PayrollClose.find().lean(),
      ]);

    res.json({
      exportedAt: new Date().toISOString(),
      app: 'Telsoft Agenda',
      clients,
      sales,
      payments,
      activities,
      reminders,
      employees,
      staffMovements,
      payrollCloses,
    });
  } catch {
    res.status(500).json({ error: 'No se pudo generar el respaldo JSON' });
  }
});

export default router;

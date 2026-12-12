import express from 'express';
import { Client } from '../models/Client.js';
import { Sale } from '../models/Sale.js';
import { Activity } from '../models/Activity.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getClientCreditSummary } from '../services/creditService.js';

const router = express.Router();
router.use(requireAuth);

// Listar ventas (filtrable por estado o cliente)
router.get('/', async (req, res) => {
  try {
    const { status, clientId } = req.query;
    const filter = {};
    if (status) filter.status = String(status);
    if (clientId) filter.client = String(clientId);

    const sales = await Sale.find(filter)
      .populate('client', 'name taxId creditLimit paymentTermsDays')
      .populate('seller', 'name role')
      .populate('approvedBy', 'name')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ sales });
  } catch {
    res.status(500).json({ error: 'Error al cargar las ventas' });
  }
});

// Registrar factura manual para cobranzas (Finanzas / Admin — sin detalle de artículos)
router.post('/manual-invoice', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { clientId, number, amount, issueDate, dueDate, notes } = req.body || {};
    const cleanNumber = String(number || '').trim();
    const total = Number(amount);

    if (!clientId || !cleanNumber || !total || total <= 0) {
      return res
        .status(400)
        .json({ error: 'Indica cliente, número de factura y un monto mayor a 0' });
    }

    const client = await Client.findById(clientId).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });
    if (client.active === false) {
      return res
        .status(400)
        .json({ error: 'El cliente está inactivo; reactívalo antes de cargar ventas' });
    }

    const existing = await Sale.findOne({ number: cleanNumber }).lean();
    if (existing) {
      return res
        .status(409)
        .json({ error: `Ya existe una factura registrada con el número ${cleanNumber}` });
    }

    const issue = issueDate ? new Date(`${String(issueDate).slice(0, 10)}T12:00:00`) : new Date();
    const computedDue = dueDate
      ? new Date(`${String(dueDate).slice(0, 10)}T12:00:00`)
      : new Date(issue.getTime() + Number(client.paymentTermsDays || 30) * 24 * 60 * 60 * 1000);

    const cleanNotes = notes ? String(notes).trim() : '';

    const sale = await Sale.create({
      number: cleanNumber,
      client: client._id,
      seller: req.user._id,
      items: [
        {
          description: cleanNotes || `Factura manual ${cleanNumber}`,
          quantity: 1,
          unitPrice: total,
          subtotal: total,
        },
      ],
      total,
      paidAmount: 0,
      issueDate: issue,
      dueDate: computedDue,
      status: 'aprobada',
      creditCheckNote: 'Factura cargada manualmente por Finanzas',
      notes: cleanNotes,
      approvedBy: req.user._id,
      approvedAt: new Date(),
    });

    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'venta',
      summary: `Factura ${cleanNumber} cargada manualmente por $${total.toLocaleString('es-AR')}`,
      outcome: cleanNotes,
    });

    const populated = await Sale.findById(sale._id)
      .populate('client', 'name taxId')
      .populate('seller', 'name')
      .lean();

    res.status(201).json({ sale: populated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo cargar la factura manual' });
  }
});

// Registrar nueva venta con validación automática contra límite de deuda y vencimientos
router.post('/', async (req, res) => {
  try {
    const {
      clientId,
      items,
      dueDate,
      notes,
      requestApproval,
      deliveryType,
      deliverySchedule,
      paymentCondition,
      paymentMethod,
    } = req.body || {};

    if (!clientId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Selecciona un cliente y al menos un ítem' });
    }

    const client = await Client.findById(clientId).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });
    if (client.active === false) {
      return res
        .status(400)
        .json({ error: 'El cliente está inactivo; reactívalo antes de cargar ventas' });
    }

    const normalizedItems = items.map((it) => {
      const qty = Math.max(1, Number(it.quantity || 1));
      const price = Math.max(0, Number(it.unitPrice || 0));
      return {
        description: String(it.description || 'Producto / Servicio').trim(),
        quantity: qty,
        unitPrice: price,
        subtotal: qty * price,
      };
    });

    const total = normalizedItems.reduce((acc, it) => acc + it.subtotal, 0);
    if (total <= 0) {
      return res.status(400).json({ error: 'El total de la venta debe ser mayor a 0' });
    }

    // Evaluar crédito actual del cliente en tiempo real
    const credit = await getClientCreditSummary(client);
    const projectedDebt = credit.totalDebt + total;
    const exceedsLimit =
      credit.override !== 'habilitado' &&
      (credit.creditLimit <= 0 || projectedDebt > credit.creditLimit);
    const blocked = !credit.canSell || exceedsLimit;

    const reasons = [...credit.reasons];
    if (exceedsLimit && credit.creditLimit > 0) {
      reasons.push(
        `Esta venta lleva la deuda a $${projectedDebt.toLocaleString('es-AR')} (límite: $${credit.creditLimit.toLocaleString('es-AR')})`
      );
    }

    if (blocked && !requestApproval) {
      return res.status(409).json({
        error: 'Venta bloqueada por límite de deuda o vencimientos impagos',
        blocked: true,
        reasons,
        credit,
      });
    }

    // Generar número correlativo V-0001
    const count = await Sale.countDocuments();
    const number = `V-${String(count + 1).padStart(4, '0')}`;

    const safeDelivery = ['anticipada', 'contra_entrega'].includes(deliveryType)
      ? deliveryType
      : 'contra_entrega';
    const cleanDeliverySchedule = deliverySchedule ? String(deliverySchedule).trim() : '';
    const safeCondition = ['cuenta_corriente', 'contado'].includes(paymentCondition)
      ? paymentCondition
      : 'cuenta_corriente';
    const safeMethod = ['efectivo', 'transferencia', 'cheque', 'tarjeta', 'cuenta_corriente'].includes(
      paymentMethod
    )
      ? paymentMethod
      : 'transferencia';

    const issue = new Date();
    const computedDue = dueDate
      ? new Date(dueDate)
      : safeCondition === 'cuenta_corriente'
      ? new Date(issue.getTime() + Number(client.paymentTermsDays || 30) * 24 * 60 * 60 * 1000)
      : issue;

    const status = blocked ? 'pendiente_aprobacion' : 'aprobada';

    const sale = await Sale.create({
      number,
      client: client._id,
      seller: req.user._id,
      items: normalizedItems,
      total,
      paidAmount: 0,
      issueDate: issue,
      dueDate: computedDue,
      status,
      deliveryType: safeDelivery,
      deliverySchedule: cleanDeliverySchedule,
      paymentCondition: safeCondition,
      paymentMethod: safeMethod,
      creditCheckNote: blocked ? reasons.join(' · ') : 'Aprobada automáticamente dentro del límite',
      notes: notes ? String(notes).trim() : '',
      approvedBy: status === 'aprobada' ? req.user._id : null,
      approvedAt: status === 'aprobada' ? new Date() : null,
    });

    const populated = await Sale.findById(sale._id)
      .populate('client', 'name taxId')
      .populate('seller', 'name')
      .lean();

    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'ventas',
      type: 'venta',
      summary:
        status === 'pendiente_aprobacion'
          ? `Solicitud de venta ${number} por $${total.toLocaleString('es-AR')} (pendiente de Finanzas)`
          : `Venta ${number} registrada por $${total.toLocaleString('es-AR')}`,
      outcome: notes ? String(notes).trim() : '',
    });

    res.status(201).json({ sale: populated, status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo registrar la venta' });
  }
});

// Aprobar una venta pendiente (SOLO Finanzas / Admin)
router.patch('/:id/approve', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ error: 'Venta no encontrada' });
    if (sale.status !== 'pendiente_aprobacion') {
      return res.status(400).json({ error: 'Esta venta no está pendiente de aprobación' });
    }
    sale.status = 'aprobada';
    sale.approvedBy = req.user._id;
    sale.approvedAt = new Date();
    await sale.save();

    await Activity.create({
      client: sale.client,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'credito',
      summary: `Venta ${sale.number} aprobada por Finanzas ($${sale.total.toLocaleString('es-AR')})`,
      outcome: 'Excepción autorizada',
    });

    res.json({ sale });
  } catch {
    res.status(500).json({ error: 'No se pudo aprobar la venta' });
  }
});

// Rechazar una venta pendiente (SOLO Finanzas / Admin)
router.patch('/:id/reject', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { reason } = req.body || {};
    const sale = await Sale.findById(req.params.id);
    if (!sale) return res.status(404).json({ error: 'Venta no encontrada' });
    if (sale.status !== 'pendiente_aprobacion') {
      return res.status(400).json({ error: 'Esta venta no está pendiente de aprobación' });
    }
    sale.status = 'rechazada';
    sale.rejectionReason = reason ? String(reason).trim() : 'Rechazada por Finanzas';
    sale.approvedBy = req.user._id;
    sale.approvedAt = new Date();
    await sale.save();

    await Activity.create({
      client: sale.client,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'credito',
      summary: `Venta ${sale.number} rechazada por Finanzas`,
      outcome: sale.rejectionReason,
    });

    res.json({ sale });
  } catch {
    res.status(500).json({ error: 'No se pudo rechazar la venta' });
  }
});

export default router;

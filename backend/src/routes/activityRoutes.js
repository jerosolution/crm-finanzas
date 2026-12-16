import express from 'express';
import { Activity } from '../models/Activity.js';
import { Reminder } from '../models/Reminder.js';
import { Client } from '../models/Client.js';
import { Sale } from '../models/Sale.js';
import { Payment } from '../models/Payment.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { enrichClientsWithCredit } from '../services/creditService.js';

const router = express.Router();
router.use(requireAuth);

const COMMERCIAL_TYPES = ['llamada', 'whatsapp', 'visita', 'reunion', 'email', 'nota'];
const FINANCE_TYPES = [
  'venta',
  'pago',
  'credito',
  'cobranza',
  'consulta_factura',
  'promesa_pago',
  'pago_banco',
  'conciliacion',
];
const MANUAL_TYPES = [
  ...COMMERCIAL_TYPES,
  'cobranza',
  'consulta_factura',
  'promesa_pago',
  'pago_banco',
];

function resolveDepartment(user, requestedDept) {
  if (user.role === 'vendedor') return 'ventas';
  if (user.role === 'finanzas') return 'finanzas';
  return requestedDept === 'finanzas' ? 'finanzas' : 'ventas';
}

// Historial cronológico de un cliente separado estrictamente por departamento
router.get('/client/:clientId', async (req, res) => {
  try {
    const department = resolveDepartment(req.user, req.query.department);
    const filter = { client: req.params.clientId, department };

    const [activities, reminders] = await Promise.all([
      Activity.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
      Reminder.find({ client: req.params.clientId, status: 'pendiente', department })
        .populate('assignedTo', 'name role')
        .sort({ dueAt: 1 })
        .lean(),
    ]);

    res.json({ activities, reminders, department });
  } catch {
    res.status(500).json({ error: 'No se pudo cargar el historial del cliente' });
  }
});

// Registrar nueva interacción (+ recordatorio opcional en el mismo departamento)
router.post('/client/:clientId', async (req, res) => {
  try {
    const {
      type,
      summary,
      outcome,
      reminder,
      department: reqDept,
      promisedAmount,
      promisedDate,
      reportedAmount,
      estimatedDate,
      paymentMethod,
      askReceipt,
    } = req.body || {};
    if (!summary || !String(summary).trim()) {
      return res.status(400).json({ error: 'Escribe el resumen de la gestión' });
    }

    const client = await Client.findById(req.params.clientId).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const department = resolveDepartment(req.user, reqDept);
    const safeType = MANUAL_TYPES.includes(type) ? type : 'nota';

    const payload = {
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department,
      type: safeType,
      summary: String(summary).trim(),
      outcome: outcome ? String(outcome).trim() : '',
    };

    if (safeType === 'promesa_pago') {
      payload.promisedAmount = Math.max(0, Number(promisedAmount || 0));
      payload.promisedDate = promisedDate ? new Date(`${String(promisedDate).slice(0, 10)}T12:00:00`) : new Date();
      payload.promiseStatus = 'pendiente';
    }

    if (safeType === 'pago_banco') {
      payload.reportedAmount = Math.max(0, Number(reportedAmount || 0));
      payload.estimatedDate = estimatedDate ? new Date(`${String(estimatedDate).slice(0, 10)}T12:00:00`) : new Date();
      payload.paymentMethod = paymentMethod ? String(paymentMethod).trim() : 'Transferencia';
      payload.askReceipt = Boolean(askReceipt);
      payload.bankStatus = 'pendiente_banco';
    }

    const activity = await Activity.create(payload);

    let createdReminder = null;
    if (reminder && reminder.title && reminder.dueAt) {
      createdReminder = await Reminder.create({
        client: client._id,
        assignedTo: reminder.assignedTo || req.user._id,
        createdBy: req.user._id,
        department,
        title: String(reminder.title).trim(),
        notes: reminder.notes ? String(reminder.notes).trim() : '',
        dueAt: new Date(reminder.dueAt),
        priority: reminder.priority === 'alta' ? 'alta' : 'normal',
      });
    }

    res.status(201).json({ activity, reminder: createdReminder });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo registrar la gestión' });
  }
});

// Editar una nota o gestión manual (estrictamente dentro del mismo departamento; Admin edita ambos)
router.patch('/:id', async (req, res) => {
  try {
    const { summary, outcome, type } = req.body || {};
    const cleanSummary = String(summary || '').trim();
    if (!cleanSummary) {
      return res.status(400).json({ error: 'El resumen de la nota no puede estar vacío' });
    }

    const act = await Activity.findById(req.params.id);
    if (!act) return res.status(404).json({ error: 'Nota o gestión no encontrada' });

    if (!MANUAL_TYPES.includes(act.type)) {
      return res
        .status(403)
        .json({ error: 'No se pueden editar registros automáticos del sistema' });
    }

    if (req.user.role === 'vendedor' && act.department !== 'ventas') {
      return res
        .status(403)
        .json({ error: 'Ventas no puede editar notas del departamento de Finanzas' });
    }
    if (req.user.role === 'finanzas' && act.department !== 'finanzas') {
      return res
        .status(403)
        .json({ error: 'Finanzas no puede editar notas del departamento de Ventas' });
    }

    act.summary = cleanSummary;
    if (outcome !== undefined) {
      act.outcome = String(outcome || '').trim();
    }
    if (type && MANUAL_TYPES.includes(type)) {
      act.type = type;
    }

    await act.save();
    res.json({ activity: act });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo actualizar la nota' });
  }
});

// Listar recordatorios separados por departamento (enriquecidos con semáforo de crédito)
router.get('/reminders', async (req, res) => {
  try {
    const { status = 'pendiente', scope, department: reqDept } = req.query;
    const department = resolveDepartment(req.user, reqDept);
    const filter = { department };
    if (status === 'pendiente' || status === 'completado') {
      filter.status = status;
    }

    // Vendedores ven sus propios recordatorios; Admin/Finanzas pueden ver todos los de su departamento
    if (req.user.role === 'vendedor' || scope === 'mine') {
      filter.assignedTo = req.user._id;
    }

    const reminders = await Reminder.find(filter)
      .populate('client')
      .populate('assignedTo', 'name role')
      .sort({ dueAt: status === 'completado' ? -1 : 1 })
      .limit(100)
      .lean();

    const uniqueClientsMap = new Map();
    for (const r of reminders) {
      if (r.client && r.client._id) {
        uniqueClientsMap.set(String(r.client._id), r.client);
      }
    }

    const enrichedClients = await enrichClientsWithCredit(Array.from(uniqueClientsMap.values()));
    const creditByClientId = new Map(enrichedClients.map((c) => [String(c._id), c.credit]));

    const result = reminders.map((r) => ({
      ...r,
      client: r.client
        ? {
            _id: r.client._id,
            name: r.client.name,
            contactName: r.client.contactName,
            phone: r.client.phone,
            credit: creditByClientId.get(String(r.client._id)) || null,
          }
        : null,
    }));

    res.json({ reminders: result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudieron cargar los recordatorios' });
  }
});

// Crear nuevo recordatorio
router.post('/reminders', async (req, res) => {
  try {
    const { clientId, title, notes, dueAt, priority, assignedTo, department: reqDept } = req.body || {};
    if (!clientId || !title || !dueAt) {
      return res.status(400).json({ error: 'Selecciona cliente, título y fecha del recordatorio' });
    }

    const client = await Client.findById(clientId).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const department = resolveDepartment(req.user, reqDept);

    const reminder = await Reminder.create({
      client: client._id,
      assignedTo: assignedTo || req.user._id,
      createdBy: req.user._id,
      department,
      title: String(title).trim(),
      notes: notes ? String(notes).trim() : '',
      dueAt: new Date(dueAt),
      priority: priority === 'alta' ? 'alta' : 'normal',
    });

    res.status(201).json({ reminder });
  } catch {
    res.status(500).json({ error: 'No se pudo agendar el recordatorio' });
  }
});

function canAccessReminder(user, reminder) {
  if (user.role === 'admin') return true;
  const uid = String(user._id);
  return String(reminder.assignedTo) === uid || String(reminder.createdBy) === uid;
}

// Marcar recordatorio como completado y guardarlo automáticamente en el historial del cliente
router.patch('/reminders/:id/complete', async (req, res) => {
  try {
    const { completionNote, activityType } = req.body || {};
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) return res.status(404).json({ error: 'Recordatorio no encontrado' });
    if (!canAccessReminder(req.user, reminder)) {
      return res.status(403).json({ error: 'No tienes permiso para modificar este recordatorio' });
    }

    reminder.status = 'completado';
    reminder.completedAt = new Date();
    reminder.completionNote = completionNote ? String(completionNote).trim() : '';
    await reminder.save();

    // Registrar automáticamente en el historial del mismo departamento
    const safeType = MANUAL_TYPES.includes(activityType) ? activityType : 'llamada';
    await Activity.create({
      client: reminder.client,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: reminder.department || resolveDepartment(req.user),
      type: safeType,
      summary: `Recordatorio completado: ${reminder.title}`,
      outcome: reminder.completionNote || 'Gestión realizada',
    });

    res.json({ reminder });
  } catch {
    res.status(500).json({ error: 'No se pudo completar el recordatorio' });
  }
});

// Posponer recordatorio (+1 día por defecto o a una fecha específica)
router.patch('/reminders/:id/snooze', async (req, res) => {
  try {
    const { dueAt, days = 1 } = req.body || {};
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) return res.status(404).json({ error: 'Recordatorio no encontrado' });
    if (!canAccessReminder(req.user, reminder)) {
      return res.status(403).json({ error: 'No tienes permiso para posponer este recordatorio' });
    }

    if (dueAt) {
      reminder.dueAt = new Date(dueAt);
    } else {
      const base = Math.max(Date.now(), new Date(reminder.dueAt).getTime());
      reminder.dueAt = new Date(base + Number(days) * 24 * 60 * 60 * 1000);
    }
    await reminder.save();

    res.json({ reminder });
  } catch {
    res.status(500).json({ error: 'No se pudo posponer el recordatorio' });
  }
});

// Eliminar recordatorio
router.delete('/reminders/:id', async (req, res) => {
  try {
    const reminder = await Reminder.findById(req.params.id);
    if (!reminder) return res.status(404).json({ error: 'Recordatorio no encontrado' });
    if (!canAccessReminder(req.user, reminder)) {
      return res.status(403).json({ error: 'No tienes permiso para eliminar este recordatorio' });
    }
    await reminder.deleteOne();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'No se pudo eliminar el recordatorio' });
  }
});

// Completar una promesa de pago
router.patch('/:id/complete-promise', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const act = await Activity.findById(req.params.id);
    if (!act || act.type !== 'promesa_pago') {
      return res.status(404).json({ error: 'Promesa de pago no encontrada' });
    }
    act.promiseStatus = 'cumplida';
    await act.save();
    res.json({ activity: act });
  } catch {
    res.status(500).json({ error: 'No se pudo marcar la promesa como cumplida' });
  }
});

// Posponer una promesa de pago (+1 día, +7 días o fecha exacta)
router.patch('/:id/postpone-promise', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { days = 1, dueDate } = req.body || {};
    const act = await Activity.findById(req.params.id);
    if (!act || act.type !== 'promesa_pago') {
      return res.status(404).json({ error: 'Promesa de pago no encontrada' });
    }
    if (dueDate) {
      act.promisedDate = new Date(`${String(dueDate).slice(0, 10)}T12:00:00`);
    } else {
      const next = new Date();
      next.setDate(next.getDate() + Number(days));
      next.setHours(12, 0, 0, 0);
      act.promisedDate = next;
    }
    act.promiseStatus = 'pendiente';
    await act.save();
    res.json({ activity: act });
  } catch {
    res.status(500).json({ error: 'No se pudo posponer la promesa' });
  }
});

// Resolver pago informado pendiente de verificación bancaria (SOLO Finanzas / Admin)
router.patch('/:id/resolve-bank', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { resolution, confirmedAmount, note } = req.body || {};
    if (!['confirmado', 'con_diferencia', 'no_encontrado'].includes(resolution)) {
      return res.status(400).json({ error: 'Resolución inválida' });
    }

    const act = await Activity.findById(req.params.id);
    if (!act || act.type !== 'pago_banco') {
      return res.status(404).json({ error: 'Verificación bancaria no encontrada' });
    }
    if (act.bankStatus !== 'pendiente_banco') {
      return res.status(409).json({ error: 'Este pago ya fue resuelto anteriormente' });
    }

    const finalAmount =
      confirmedAmount !== undefined && Number(confirmedAmount) > 0
        ? Number(confirmedAmount)
        : Number(act.reportedAmount || 0);

    act.bankStatus = resolution;
    if (resolution === 'confirmado') act.confirmedAmount = finalAmount;
    if (note && String(note).trim()) {
      act.outcome = act.outcome ? `${act.outcome} · ${String(note).trim()}` : String(note).trim();
    }
    await act.save();

    // Si se confirma en banco, registrar el cobro automáticamente e imputar FIFO a ventas abiertas
    if (resolution === 'confirmado' && finalAmount > 0) {
      const methodMap = {
        transferencia: 'transferencia',
        efectivo: 'efectivo',
        cheque: 'cheque',
        tarjeta: 'tarjeta',
      };
      const safeMethod =
        methodMap[String(act.paymentMethod || '').toLowerCase()] || 'transferencia';

      await Payment.create({
        client: act.client,
        amount: finalAmount,
        method: safeMethod,
        reference: 'Verificado en banco',
        date: act.estimatedDate || new Date(),
        recordedBy: req.user._id,
        notes: note ? String(note).trim() : act.summary,
        reconciled: 'conciliado',
        reconcileNote: 'Confirmado desde verificación bancaria',
      });

      let remainingToApply = finalAmount;
      const openSales = await Sale.find({ client: act.client, status: 'aprobada' }).sort({
        dueDate: 1,
      });
      for (const s of openSales) {
        if (remainingToApply <= 0) break;
        const owed = Math.max(0, s.total - s.paidAmount);
        if (owed <= 0) continue;
        const applied = Math.min(owed, remainingToApply);
        s.paidAmount += applied;
        if (s.paidAmount >= s.total) s.status = 'pagada';
        await s.save();
        remainingToApply -= applied;
      }
    }

    res.json({ activity: act });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo resolver la verificación bancaria' });
  }
});

// Resumen de Hoy interactivo (filtrado por rol para campana, luces y modal)
router.get('/today-summary', async (req, res) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const canSeeFinance = ['admin', 'finanzas'].includes(req.user.role);

    const remFilter = {
      status: 'pendiente',
      dueAt: { $lte: endOfToday },
    };
    if (req.user.role === 'vendedor') {
      remFilter.department = 'ventas';
      remFilter.assignedTo = req.user._id;
    } else if (req.user.role === 'finanzas') {
      remFilter.department = 'finanzas';
    }

    const [todayReminders, brokenPromises, pendingBankPayments, clients] = await Promise.all([
      Reminder.find(remFilter)
        .populate('client', 'name contactName phone')
        .populate('assignedTo', 'name')
        .sort({ dueAt: 1 })
        .limit(50)
        .lean(),
      canSeeFinance
        ? Activity.find({
            type: 'promesa_pago',
            promiseStatus: { $ne: 'cumplida' },
            promisedDate: { $lt: startOfToday },
          })
            .populate('client', 'name contactName phone')
            .sort({ promisedDate: 1 })
            .limit(30)
            .lean()
        : Promise.resolve([]),
      canSeeFinance
        ? Activity.find({
            type: 'pago_banco',
            bankStatus: 'pendiente_banco',
          })
            .populate('client', 'name contactName phone')
            .sort({ createdAt: -1 })
            .limit(30)
            .lean()
        : Promise.resolve([]),
      Client.find({ active: true }).lean(),
    ]);

    const enriched = await enrichClientsWithCredit(clients);
    const nearLimitClients = enriched
      .filter((c) => c.credit.utilizationPct >= 90)
      .map((c) => ({
        _id: c._id,
        name: c.name,
        creditLimit: c.creditLimit,
        credit: c.credit,
      }));

    const totalCount =
      todayReminders.length +
      brokenPromises.length +
      pendingBankPayments.length +
      nearLimitClients.length;

    res.json({
      todayReminders,
      brokenPromises,
      pendingBankPayments,
      nearLimitClients,
      totalCount,
      hasCritical: brokenPromises.length > 0 || pendingBankPayments.length > 0,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar el Resumen de Hoy' });
  }
});

// Feed global de incidencias, llamadas y gestiones (para Finanzas / Admin)
router.get('/feed', async (req, res) => {
  try {
    const department = resolveDepartment(req.user, req.query.department || 'finanzas');
    const { type, q } = req.query;
    const filter = { department };
    if (type && type !== 'all') {
      filter.type = String(type);
    }

    const activities = await Activity.find(filter)
      .populate('client', 'name taxId phone contactName city')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const term = String(q || '').trim().toLowerCase();
    const filtered = term
      ? activities.filter((a) => {
          const clientName = String(a.client?.name || '').toLowerCase();
          const summary = String(a.summary || '').toLowerCase();
          const outcome = String(a.outcome || '').toLowerCase();
          const author = String(a.authorName || '').toLowerCase();
          return (
            clientName.includes(term) ||
            summary.includes(term) ||
            outcome.includes(term) ||
            author.includes(term)
          );
        })
      : activities;

    res.json({ activities: filtered, department });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo cargar el registro de incidencias' });
  }
});

export default router;

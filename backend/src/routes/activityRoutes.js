import express from 'express';
import { Activity } from '../models/Activity.js';
import { Reminder } from '../models/Reminder.js';
import { Client } from '../models/Client.js';
import { requireAuth } from '../middleware/auth.js';
import { enrichClientsWithCredit } from '../services/creditService.js';

const router = express.Router();
router.use(requireAuth);

const COMMERCIAL_TYPES = ['llamada', 'whatsapp', 'visita', 'reunion', 'email', 'nota'];
const FINANCE_TYPES = ['venta', 'pago', 'credito', 'cobranza', 'consulta_factura', 'promesa_pago'];
const MANUAL_TYPES = [...COMMERCIAL_TYPES, 'cobranza', 'consulta_factura', 'promesa_pago'];

// Historial cronológico de un cliente (combina actividades + notas previas)
router.get('/client/:clientId', async (req, res) => {
  try {
    const { category } = req.query;
    const filter = { client: req.params.clientId };
    if (category === 'comercial') filter.type = { $in: COMMERCIAL_TYPES };
    if (category === 'financiero') filter.type = { $in: FINANCE_TYPES };

    const [activities, reminders] = await Promise.all([
      Activity.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
      Reminder.find({ client: req.params.clientId, status: 'pendiente' })
        .populate('assignedTo', 'name role')
        .sort({ dueAt: 1 })
        .lean(),
    ]);

    res.json({ activities, reminders });
  } catch {
    res.status(500).json({ error: 'No se pudo cargar el historial del cliente' });
  }
});

// Registrar nueva interacción comercial (+ recordatorio opcional en el mismo paso)
router.post('/client/:clientId', async (req, res) => {
  try {
    const { type, summary, outcome, reminder } = req.body || {};
    if (!summary || !String(summary).trim()) {
      return res.status(400).json({ error: 'Escribe el resumen de la gestión' });
    }

    const client = await Client.findById(req.params.clientId).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const safeType = MANUAL_TYPES.includes(type) ? type : 'nota';

    const activity = await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      type: safeType,
      summary: String(summary).trim(),
      outcome: outcome ? String(outcome).trim() : '',
    });

    let createdReminder = null;
    if (reminder && reminder.title && reminder.dueAt) {
      createdReminder = await Reminder.create({
        client: client._id,
        assignedTo: reminder.assignedTo || req.user._id,
        createdBy: req.user._id,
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

// Listar recordatorios (enriquecidos con el semáforo de crédito actual del cliente)
router.get('/reminders', async (req, res) => {
  try {
    const { status = 'pendiente', scope } = req.query;
    const filter = {};
    if (status === 'pendiente' || status === 'completado') {
      filter.status = status;
    }

    // Vendedores ven sus propios recordatorios; Admin/Finanzas pueden ver todos o solo los suyos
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
    const { clientId, title, notes, dueAt, priority, assignedTo } = req.body || {};
    if (!clientId || !title || !dueAt) {
      return res.status(400).json({ error: 'Selecciona cliente, título y fecha del recordatorio' });
    }

    const client = await Client.findById(clientId).lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const reminder = await Reminder.create({
      client: client._id,
      assignedTo: assignedTo || req.user._id,
      createdBy: req.user._id,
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

    // Registrar automáticamente en el historial del cliente
    const safeType = COMMERCIAL_TYPES.includes(activityType) ? activityType : 'llamada';
    await Activity.create({
      client: reminder.client,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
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

export default router;

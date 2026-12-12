import express from 'express';
import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Sale } from '../models/Sale.js';
import { Payment } from '../models/Payment.js';
import { Activity } from '../models/Activity.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { enrichClientsWithCredit, getClientCreditSummary } from '../services/creditService.js';

const router = express.Router();

router.use(requireAuth);

// Listar clientes con su semáforo de crédito calculado en vivo
router.get('/', async (req, res) => {
  try {
    const { q, status, active } = req.query;
    const canSeeInactive = ['admin', 'finanzas'].includes(req.user.role);
    const filter = {};
    if (canSeeInactive && active === 'false') {
      filter.active = false;
    } else if (canSeeInactive && active === 'all') {
      // sin filtro de active
    } else {
      filter.active = { $ne: false };
    }
    if (q && String(q).trim()) {
      const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { name: regex },
        { taxId: regex },
        { contactName: regex },
        { city: regex },
        { category: regex },
      ];
    }

    const clients = await Client.find(filter)
      .populate('assignedSeller', 'name email role')
      .sort({ name: 1 })
      .lean();

    let enriched = await enrichClientsWithCredit(clients);

    if (status && ['habilitado', 'alerta', 'bloqueado'].includes(String(status))) {
      enriched = enriched.filter((c) => c.credit.status === status);
    }

    res.json({ clients: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al cargar los clientes' });
  }
});

// Detalle completo del cliente (ficha + crédito + ventas + pagos)
router.get('/:id', async (req, res) => {
  try {
    const client = await Client.findById(req.params.id)
      .populate('assignedSeller', 'name email role')
      .lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const [credit, sales, payments] = await Promise.all([
      getClientCreditSummary(client),
      Sale.find({ client: client._id })
        .populate('seller', 'name')
        .populate('approvedBy', 'name')
        .sort({ issueDate: -1 })
        .lean(),
      Payment.find({ client: client._id })
        .populate('recordedBy', 'name')
        .populate('sale', 'number')
        .sort({ date: -1 })
        .lean(),
    ]);

    res.json({
      client: { ...client, credit },
      sales,
      payments,
    });
  } catch {
    res.status(500).json({ error: 'Error al cargar el detalle del cliente' });
  }
});

// Crear cliente (Ventas puede crear ficha; solo Finanzas/Admin define límite inicial)
router.post('/', async (req, res) => {
  try {
    const {
      name,
      taxId,
      contactName,
      email,
      phone,
      address,
      city,
      category,
      assignedSeller,
      creditLimit,
      paymentTermsDays,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'El nombre o razón social es obligatorio' });
    }

    const canSetCredit = ['admin', 'finanzas'].includes(req.user.role);

    const client = await Client.create({
      name: String(name).trim(),
      taxId: taxId ? String(taxId).trim() : '',
      contactName: contactName ? String(contactName).trim() : '',
      email: email ? String(email).trim().toLowerCase() : '',
      phone: phone ? String(phone).trim() : '',
      address: address ? String(address).trim() : '',
      city: city ? String(city).trim() : '',
      category: category ? String(category).trim() : 'General',
      assignedSeller: assignedSeller || (req.user.role === 'vendedor' ? req.user._id : null),
      creditLimit: canSetCredit ? Math.max(0, Number(creditLimit || 0)) : 0,
      paymentTermsDays: canSetCredit ? Math.max(0, Number(paymentTermsDays || 30)) : 30,
    });

    const credit = await getClientCreditSummary(client.toObject());
    res.status(201).json({ client: { ...client.toObject(), credit } });
  } catch {
    res.status(500).json({ error: 'No se pudo crear el cliente' });
  }
});

// Editar datos comerciales del cliente (SOLO Finanzas / Admin)
router.patch('/:id', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const stringFields = ['name', 'taxId', 'contactName', 'email', 'phone', 'address', 'city', 'category'];
    const update = {};
    for (const key of stringFields) {
      if (req.body[key] !== undefined && typeof req.body[key] !== 'object') {
        update[key] = key === 'email' ? String(req.body[key]).trim().toLowerCase() : String(req.body[key]).trim();
      }
    }
    if (update.name !== undefined && !update.name) {
      return res.status(400).json({ error: 'El nombre o razón social es obligatorio' });
    }
    if (req.body.assignedSeller !== undefined) {
      if (req.body.assignedSeller === null || req.body.assignedSeller === '') {
        update.assignedSeller = null;
      } else if (mongoose.Types.ObjectId.isValid(String(req.body.assignedSeller))) {
        update.assignedSeller = String(req.body.assignedSeller);
      }
    }

    const client = await Client.findByIdAndUpdate(req.params.id, update, { new: true })
      .populate('assignedSeller', 'name email role')
      .lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const credit = await getClientCreditSummary(client);
    res.json({ client: { ...client, credit } });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar el cliente' });
  }
});

// Inactivar o reactivar un cliente sin borrar historial (SOLO Finanzas / Admin)
router.patch('/:id/active', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { active, reason } = req.body || {};
    if (typeof active !== 'boolean') {
      return res.status(400).json({ error: 'Indica el estado activo (true/false)' });
    }

    const client = await Client.findByIdAndUpdate(
      req.params.id,
      { active },
      { new: true }
    )
      .populate('assignedSeller', 'name email role')
      .lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const cleanReason = reason ? String(reason).trim() : '';
    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'credito',
      summary: active ? 'Cliente reactivado' : 'Cliente inactivado',
      outcome: cleanReason,
    });

    const credit = await getClientCreditSummary(client);
    res.json({ client: { ...client, credit } });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar el estado del cliente' });
  }
});

// Configurar límite de deuda y estado de crédito (SOLO Finanzas / Admin)
router.patch('/:id/credit', requireRole('admin', 'finanzas'), async (req, res) => {
  try {
    const { creditLimit, paymentTermsDays, creditStatusOverride, creditNotes } = req.body || {};
    const update = {};
    if (creditLimit !== undefined) update.creditLimit = Math.max(0, Number(creditLimit));
    if (paymentTermsDays !== undefined)
      update.paymentTermsDays = Math.max(0, Number(paymentTermsDays));
    if (['auto', 'habilitado', 'bloqueado'].includes(creditStatusOverride)) {
      update.creditStatusOverride = creditStatusOverride;
    }
    if (creditNotes !== undefined) update.creditNotes = String(creditNotes).trim();

    const client = await Client.findByIdAndUpdate(req.params.id, update, { new: true })
      .populate('assignedSeller', 'name email role')
      .lean();
    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

    const credit = await getClientCreditSummary(client);
    await Activity.create({
      client: client._id,
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      department: 'finanzas',
      type: 'credito',
      summary: `Política de crédito actualizada: límite $${Number(client.creditLimit || 0).toLocaleString('es-AR')} · regla ${client.creditStatusOverride}`,
      outcome: client.creditNotes || '',
    });
    res.json({ client: { ...client, credit } });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar la política de crédito' });
  }
});

// Agregar nota de seguimiento en la ficha del cliente
router.post('/:id/notes', async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: 'Escribe una nota antes de guardar' });
    }
    const client = await Client.findByIdAndUpdate(
      req.params.id,
      {
        $push: {
          notes: {
            $each: [
              {
                text: String(text).trim(),
                authorName: req.user.name,
                authorRole: req.user.role,
              },
            ],
            $position: 0,
          },
        },
      },
      { new: true }
    ).lean();

    if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });
    res.status(201).json({ notes: client.notes });
  } catch {
    res.status(500).json({ error: 'No se pudo guardar la nota' });
  }
});

export default router;

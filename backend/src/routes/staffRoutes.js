import express from 'express';
import { Employee } from '../models/Employee.js';
import { EmployeeMovement } from '../models/EmployeeMovement.js';
import { PayrollClose } from '../models/PayrollClose.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Solo Finanzas y Gerencia pueden ver y operar Personal / Sueldos
router.use(requireAuth, requireRole('admin', 'finanzas'));

function normalizePeriod(input) {
  if (input && /^\d{4}-\d{2}$/.test(String(input))) return String(input);
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function periodFromDate(dateVal) {
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return normalizePeriod();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

async function computePayrollForPeriod(period) {
  const [employees, movements] = await Promise.all([
    Employee.find({ active: true }).sort({ name: 1 }).lean(),
    EmployeeMovement.find({ period }).lean(),
  ]);

  const byEmp = new Map();
  for (const m of movements) {
    const key = String(m.employee);
    if (!byEmp.has(key)) byEmp.set(key, []);
    byEmp.get(key).push(m);
  }

  const lines = employees.map((emp) => {
    const empMovs = byEmp.get(String(emp._id)) || [];
    let bonusesInClose = 0;
    let bonusesApart = 0;
    let purchasesToDeduct = 0;
    let purchasesApart = 0;
    let paymentsApplied = 0;

    for (const m of empMovs) {
      const amt = Number(m.amount || 0);
      if (m.type === 'bono') {
        if (m.settlementMode === 'aparte') bonusesApart += amt;
        else bonusesInClose += amt;
      } else if (m.type === 'compra') {
        if (m.settlementMode === 'aparte') purchasesApart += amt;
        else purchasesToDeduct += amt;
      } else if (m.type === 'pago') {
        paymentsApplied += amt;
      }
    }

    const baseSalary = Number(emp.baseSalary || 0);
    const discountLimit = Number(emp.discountLimit || 0);
    const remainingPurchaseDebt = Math.max(0, purchasesToDeduct - paymentsApplied);
    const netToPay = baseSalary + bonusesInClose - remainingPurchaseDebt;
    const exceededDiscountLimit = discountLimit > 0 && remainingPurchaseDebt > discountLimit;

    return {
      employeeId: emp._id,
      name: emp.name,
      position: emp.position || 'General',
      baseSalary,
      discountLimit,
      bonusesInClose,
      bonusesApart,
      purchasesToDeduct,
      purchasesApart,
      paymentsApplied,
      remainingPurchaseDebt,
      netToPay,
      exceededDiscountLimit,
    };
  });

  const totals = lines.reduce(
    (acc, l) => ({
      baseSalary: acc.baseSalary + l.baseSalary,
      bonusesInClose: acc.bonusesInClose + l.bonusesInClose,
      bonusesApart: acc.bonusesApart + l.bonusesApart,
      purchasesToDeduct: acc.purchasesToDeduct + l.purchasesToDeduct,
      purchasesApart: acc.purchasesApart + l.purchasesApart,
      paymentsApplied: acc.paymentsApplied + l.paymentsApplied,
      remainingPurchaseDebt: acc.remainingPurchaseDebt + l.remainingPurchaseDebt,
      netToPay: acc.netToPay + l.netToPay,
    }),
    {
      baseSalary: 0,
      bonusesInClose: 0,
      bonusesApart: 0,
      purchasesToDeduct: 0,
      purchasesApart: 0,
      paymentsApplied: 0,
      remainingPurchaseDebt: 0,
      netToPay: 0,
    }
  );

  return { lines, totals };
}

// --- Empleados ---
router.get('/employees', async (_req, res) => {
  try {
    const employees = await Employee.find().sort({ active: -1, name: 1 }).lean();
    res.json({ employees });
  } catch {
    res.status(500).json({ error: 'No se pudieron cargar los trabajadores' });
  }
});

router.post('/employees', async (req, res) => {
  try {
    const { name, documentId, position, baseSalary, discountLimit, discountRule } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'El nombre del trabajador es obligatorio' });
    }
    const employee = await Employee.create({
      name: String(name).trim(),
      documentId: documentId ? String(documentId).trim() : '',
      position: position ? String(position).trim() : 'General',
      baseSalary: Math.max(0, Number(baseSalary || 0)),
      discountLimit: Math.max(0, Number(discountLimit || 0)),
      discountRule: discountRule ? String(discountRule).trim() : '',
    });
    res.status(201).json({ employee });
  } catch {
    res.status(500).json({ error: 'No se pudo registrar el trabajador' });
  }
});

router.patch('/employees/:id', async (req, res) => {
  try {
    const { name, documentId, position, baseSalary, discountLimit, discountRule, active } =
      req.body || {};
    const update = {};
    if (name !== undefined && String(name).trim()) update.name = String(name).trim();
    if (documentId !== undefined) update.documentId = String(documentId).trim();
    if (position !== undefined) update.position = String(position).trim();
    if (baseSalary !== undefined) update.baseSalary = Math.max(0, Number(baseSalary || 0));
    if (discountLimit !== undefined) update.discountLimit = Math.max(0, Number(discountLimit || 0));
    if (discountRule !== undefined) update.discountRule = String(discountRule).trim();
    if (typeof active === 'boolean') update.active = active;

    const employee = await Employee.findByIdAndUpdate(req.params.id, { $set: update }, { new: true }).lean();
    if (!employee) return res.status(404).json({ error: 'Trabajador no encontrado' });
    res.json({ employee });
  } catch {
    res.status(500).json({ error: 'No se pudo actualizar el trabajador' });
  }
});

// --- Movimientos (Compras, Bonos y Pagos) ---
router.get('/movements', async (req, res) => {
  try {
    const { period, employeeId, type } = req.query;
    const filter = {};
    if (period && /^\d{4}-\d{2}$/.test(String(period))) filter.period = String(period);
    if (employeeId) filter.employee = String(employeeId);
    if (['compra', 'bono', 'pago'].includes(String(type))) filter.type = String(type);

    const movements = await EmployeeMovement.find(filter)
      .populate('employee', 'name position')
      .populate('recordedBy', 'name')
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();

    res.json({ movements });
  } catch {
    res.status(500).json({ error: 'No se pudieron cargar los movimientos de personal' });
  }
});

router.post('/movements', async (req, res) => {
  try {
    const { employeeId, type, date, amount, description, reference, settlementMode, paymentMethod, period } =
      req.body || {};
    const numAmount = Number(amount);

    if (!employeeId || !['compra', 'bono', 'pago'].includes(type) || !numAmount || numAmount <= 0) {
      return res.status(400).json({ error: 'Completa empleado, tipo y monto mayor a 0' });
    }
    if (!description || !String(description).trim()) {
      return res.status(400).json({ error: 'Ingresa el detalle o motivo del movimiento' });
    }

    const emp = await Employee.findById(employeeId).lean();
    if (!emp) return res.status(404).json({ error: 'Trabajador no encontrado' });

    const movDate = date ? new Date(`${String(date).slice(0, 10)}T12:00:00`) : new Date();
    const movPeriod =
      period && /^\d{4}-\d{2}$/.test(String(period)) ? String(period) : periodFromDate(movDate);

    const closed = await PayrollClose.findOne({ period: movPeriod }).lean();
    if (closed) {
      return res.status(409).json({
        error: `El período ${movPeriod} ya está cerrado. No se pueden agregar movimientos.`,
      });
    }

    const movement = await EmployeeMovement.create({
      employee: emp._id,
      period: movPeriod,
      type,
      date: movDate,
      amount: numAmount,
      description: String(description).trim(),
      reference: reference ? String(reference).trim() : '',
      settlementMode: settlementMode === 'aparte' ? 'aparte' : 'cierre_sueldo',
      paymentMethod:
        type === 'pago' && ['efectivo', 'transferencia'].includes(paymentMethod)
          ? paymentMethod
          : '',
      recordedBy: req.user._id,
    });

    res.status(201).json({ movement });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo registrar el movimiento' });
  }
});

router.delete('/movements/:id', async (req, res) => {
  try {
    const mov = await EmployeeMovement.findById(req.params.id);
    if (!mov) return res.status(404).json({ error: 'Movimiento no encontrado' });

    const closed = await PayrollClose.findOne({ period: mov.period }).lean();
    if (closed) {
      return res.status(409).json({
        error: `El período ${mov.period} ya está cerrado y no se puede modificar.`,
      });
    }
    await mov.deleteOne();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'No se pudo eliminar el movimiento' });
  }
});

// --- Cierre de Sueldos ---
router.get('/payroll', async (req, res) => {
  try {
    const period = normalizePeriod(req.query.period);
    const [closedRecord, history] = await Promise.all([
      PayrollClose.findOne({ period }).lean(),
      PayrollClose.find().sort({ period: -1 }).limit(24).lean(),
    ]);

    if (closedRecord) {
      return res.json({
        period,
        isClosed: true,
        closedRecord,
        lines: closedRecord.lines,
        totals: closedRecord.totals,
        history,
      });
    }

    const { lines, totals } = await computePayrollForPeriod(period);
    res.json({
      period,
      isClosed: false,
      closedRecord: null,
      lines,
      totals,
      history,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al calcular el cierre de sueldos' });
  }
});

router.post('/payroll/close', async (req, res) => {
  try {
    const period = normalizePeriod(req.body?.period);
    const notes = req.body?.notes ? String(req.body.notes).trim() : '';

    const existing = await PayrollClose.findOne({ period }).lean();
    if (existing) {
      return res.status(409).json({ error: `El período ${period} ya fue cerrado anteriormente` });
    }

    const { lines, totals } = await computePayrollForPeriod(period);
    const closedRecord = await PayrollClose.create({
      period,
      closedAt: new Date(),
      closedBy: req.user._id,
      closedByName: req.user.name,
      notes,
      totals,
      lines,
    });

    res.status(201).json({ closedRecord });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo cerrar el período' });
  }
});

export default router;

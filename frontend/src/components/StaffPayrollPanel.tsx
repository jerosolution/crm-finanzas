import React, { useEffect, useState } from 'react';
import { Plus, Lock, Trash2, X, Search, UserPlus, CheckCircle2, AlertTriangle } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';

function currentMonthStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function StaffPayrollPanel() {
  const [period, setPeriod] = useState(currentMonthStr());
  const [subTab, setSubTab] = useState<'cierre' | 'movimientos' | 'personal'>('cierre');
  const [search, setSearch] = useState('');
  const [movFilter, setMovFilter] = useState<'' | 'compra' | 'bono' | 'pago'>('');

  const [payroll, setPayroll] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal nuevo/editar empleado
  const [empModal, setEmpModal] = useState<boolean>(false);
  const [editingEmp, setEditingEmp] = useState<any>(null);
  const [empForm, setEmpForm] = useState({
    name: '',
    documentId: '',
    position: '',
    baseSalary: '',
    discountLimit: '',
    discountRule: '',
  });
  const [savingEmp, setSavingEmp] = useState(false);

  // Modal nuevo movimiento (compra / bono / pago)
  const [movModal, setMovModal] = useState(false);
  const [movForm, setMovForm] = useState({
    employeeId: '',
    type: 'compra',
    date: new Date().toISOString().slice(0, 10),
    amount: '',
    description: '',
    reference: '',
    settlementMode: 'cierre_sueldo',
    paymentMethod: 'efectivo',
  });
  const [movError, setMovError] = useState('');
  const [savingMov, setSavingMov] = useState(false);

  // Modal cerrar período
  const [closeModal, setCloseModal] = useState(false);
  const [closeNotes, setCloseNotes] = useState('');
  const [closing, setClosing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [payRes, empRes, movRes] = await Promise.all([
        apiRequest(`/api/staff/payroll?period=${period}`),
        apiRequest('/api/staff/employees'),
        apiRequest(`/api/staff/movements?period=${period}`),
      ]);
      setPayroll(payRes);
      setEmployees(empRes.employees || []);
      setMovements(movRes.movements || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [period]);

  const openNewEmployee = () => {
    setEditingEmp(null);
    setEmpForm({
      name: '',
      documentId: '',
      position: '',
      baseSalary: '',
      discountLimit: '',
      discountRule: '',
    });
    setEmpModal(true);
  };

  const openEditEmployee = (emp: any) => {
    setEditingEmp(emp);
    setEmpForm({
      name: emp.name || '',
      documentId: emp.documentId || '',
      position: emp.position || '',
      baseSalary: String(emp.baseSalary || ''),
      discountLimit: String(emp.discountLimit || ''),
      discountRule: emp.discountRule || '',
    });
    setEmpModal(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmp(true);
    try {
      const payload = {
        ...empForm,
        baseSalary: Number(empForm.baseSalary || 0),
        discountLimit: Number(empForm.discountLimit || 0),
      };
      if (editingEmp) {
        await apiRequest(`/api/staff/employees/${editingEmp._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/staff/employees', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setEmpModal(false);
      await load();
    } finally {
      setSavingEmp(false);
    }
  };

  const toggleEmployeeActive = async (emp: any) => {
    await apiRequest(`/api/staff/employees/${emp._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !emp.active }),
    });
    await load();
  };

  const openMovementModal = (employeeId = '', defaultType: 'compra' | 'bono' | 'pago' = 'compra') => {
    setMovError('');
    setMovForm({
      employeeId,
      type: defaultType,
      date: `${period}-${String(Math.min(28, new Date().getDate())).padStart(2, '0')}`,
      amount: '',
      description: '',
      reference: '',
      settlementMode: 'cierre_sueldo',
      paymentMethod: 'efectivo',
    });
    setMovModal(true);
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setMovError('');
    setSavingMov(true);
    try {
      await apiRequest('/api/staff/movements', {
        method: 'POST',
        body: JSON.stringify({
          ...movForm,
          period,
          amount: Number(movForm.amount),
        }),
      });
      setMovModal(false);
      await load();
    } catch (err: any) {
      setMovError(err.message || 'No se pudo guardar el movimiento');
    } finally {
      setSavingMov(false);
    }
  };

  const handleDeleteMovement = async (id: string) => {
    await apiRequest(`/api/staff/movements/${id}`, { method: 'DELETE' });
    await load();
  };

  const handleClosePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setClosing(true);
    try {
      await apiRequest('/api/staff/payroll/close', {
        method: 'POST',
        body: JSON.stringify({ period, notes: closeNotes }),
      });
      setCloseModal(false);
      setCloseNotes('');
      await load();
    } finally {
      setClosing(false);
    }
  };

  if (loading || !payroll) {
    return (
      <div className="card">
        <div className="empty-state">Cargando módulo de personal y sueldos...</div>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const lines = (payroll.lines || []).filter(
    (l: any) =>
      !q ||
      String(l.name || '').toLowerCase().includes(q) ||
      String(l.position || '').toLowerCase().includes(q)
  );
  const filteredMovements = movements.filter((m) => {
    if (movFilter && m.type !== movFilter) return false;
    if (!q) return true;
    return (
      String(m.employee?.name || '').toLowerCase().includes(q) ||
      String(m.description || '').toLowerCase().includes(q) ||
      String(m.reference || '').toLowerCase().includes(q)
    );
  });
  const filteredEmployees = employees.filter(
    (e) =>
      !q ||
      String(e.name || '').toLowerCase().includes(q) ||
      String(e.position || '').toLowerCase().includes(q)
  );

  const totals = payroll.totals || {};

  return (
    <div>
      {payroll.isClosed && (
        <div className="banner banner-green">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle2 size={20} />
            <div>
              <div style={{ fontWeight: 700 }}>
                Período {period} CERRADO el {formatDate(payroll.closedRecord?.closedAt)} por{' '}
                {payroll.closedRecord?.closedByName}
              </div>
              {payroll.closedRecord?.notes && (
                <div style={{ fontSize: 12.5, marginTop: 2 }}>{payroll.closedRecord.notes}</div>
              )}
            </div>
          </div>
          <span className="badge badge-green">Historial bloqueado</span>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Sueldos base ({period})</div>
          <div className="kpi-value num">{formatMoney(totals.baseSalary)}</div>
          <div className="kpi-meta">{(payroll.lines || []).length} trabajador(es)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Bonos al cierre</div>
          <div className="kpi-value num green">+{formatMoney(totals.bonusesInClose)}</div>
          <div className="kpi-meta">
            Aparte: {formatMoney(totals.bonusesApart)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Compras a descontar (neto)</div>
          <div className={`kpi-value num ${totals.remainingPurchaseDebt > 0 ? 'amber' : ''}`}>
            -{formatMoney(totals.remainingPurchaseDebt)}
          </div>
          <div className="kpi-meta">
            Compras: {formatMoney(totals.purchasesToDeduct)} · Pagos: {formatMoney(totals.paymentsApplied)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Neto total a liquidar</div>
          <div className="kpi-value num green">{formatMoney(totals.netToPay)}</div>
          <div className="kpi-meta">{payroll.isClosed ? 'Cierre definitivo' : 'Cálculo en vivo'}</div>
        </div>
      </div>

      <div className="toolbar">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="form-label" style={{ margin: 0 }}>
              Período:
            </span>
            <input
              type="month"
              className="input num"
              style={{ width: 155 }}
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            />
          </div>

          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 260 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--ink-muted)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="Buscar trabajador..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${subTab === 'cierre' ? 'active' : ''}`}
              onClick={() => setSubTab('cierre')}
            >
              Cierre de sueldos
            </button>
            <button
              type="button"
              className={`filter-pill ${subTab === 'movimientos' ? 'active' : ''}`}
              onClick={() => setSubTab('movimientos')}
            >
              Compras, bonos y pagos ({movements.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${subTab === 'personal' ? 'active' : ''}`}
              onClick={() => setSubTab('personal')}
            >
              Personal ({employees.length})
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={openNewEmployee}>
            <UserPlus size={14} /> Nuevo trabajador
          </button>
          {!payroll.isClosed && (
            <>
              <button className="btn btn-primary" onClick={() => openMovementModal('', 'compra')}>
                <Plus size={14} /> Registrar movimiento
              </button>
              <button
                className="btn btn-amber"
                onClick={() => setCloseModal(true)}
                disabled={(payroll.lines || []).length === 0}
              >
                <Lock size={14} /> Cerrar {period}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-vista 1: Cierre de Sueldos */}
      {subTab === 'cierre' && (
        <div className="card">
          <div className="table-wrap">
            {lines.length === 0 ? (
              <div className="empty-state">
                No hay trabajadores cargados aún. Haz clic en <strong>Nuevo trabajador</strong> para
                comenzar.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Trabajador / Área</th>
                    <th className="text-right">Sueldo base</th>
                    <th className="text-right">+ Bonos</th>
                    <th className="text-right">- Compras sueldo</th>
                    <th className="text-right">Pagos previos</th>
                    <th className="text-right">Saldo a descontar</th>
                    <th className="text-right">Neto a liquidar</th>
                    {!payroll.isClosed && <th className="text-right">Cargar</th>}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l: any) => (
                    <tr key={l.employeeId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{l.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{l.position}</div>
                      </td>
                      <td className="text-right num">{formatMoney(l.baseSalary)}</td>
                      <td className="text-right num" style={{ color: 'var(--green)', fontWeight: 600 }}>
                        {l.bonusesInClose > 0 ? `+${formatMoney(l.bonusesInClose)}` : '—'}
                        {l.bonusesApart > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 400 }}>
                            Aparte: {formatMoney(l.bonusesApart)}
                          </div>
                        )}
                      </td>
                      <td className="text-right num">
                        {l.purchasesToDeduct > 0 ? formatMoney(l.purchasesToDeduct) : '—'}
                        {l.purchasesApart > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            Aparte: {formatMoney(l.purchasesApart)}
                          </div>
                        )}
                      </td>
                      <td className="text-right num" style={{ color: 'var(--green)' }}>
                        {l.paymentsApplied > 0 ? formatMoney(l.paymentsApplied) : '—'}
                      </td>
                      <td className="text-right num">
                        <span
                          style={{
                            fontWeight: l.remainingPurchaseDebt > 0 ? 700 : 400,
                            color: l.exceededDiscountLimit
                              ? 'var(--red)'
                              : l.remainingPurchaseDebt > 0
                              ? 'var(--amber)'
                              : 'var(--ink-muted)',
                          }}
                        >
                          {l.remainingPurchaseDebt > 0
                            ? `-${formatMoney(l.remainingPurchaseDebt)}`
                            : '—'}
                        </span>
                        {l.exceededDiscountLimit && (
                          <div
                            style={{
                              fontSize: 11,
                              color: 'var(--red)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <AlertTriangle size={11} /> Supera límite ({formatMoney(l.discountLimit)})
                          </div>
                        )}
                      </td>
                      <td className="text-right num" style={{ fontWeight: 700, fontSize: 14 }}>
                        {formatMoney(l.netToPay)}
                      </td>
                      {!payroll.isClosed && (
                        <td className="text-right">
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => openMovementModal(l.employeeId, 'compra')}
                          >
                            + Mov.
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Sub-vista 2: Movimientos del período */}
      {subTab === 'movimientos' && (
        <div>
          <div style={{ marginBottom: 12 }}>
            <div className="filter-pills">
              {[
                { id: '', label: 'Todos' },
                { id: 'compra', label: 'Compras de empleado' },
                { id: 'bono', label: 'Bonos' },
                { id: 'pago', label: 'Pagos / Cancelaciones' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`filter-pill ${movFilter === f.id ? 'active' : ''}`}
                  onClick={() => setMovFilter(f.id as any)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="table-wrap">
              {filteredMovements.length === 0 ? (
                <div className="empty-state">No hay movimientos registrados en {period}.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Trabajador</th>
                      <th>Tipo</th>
                      <th>Detalle / Motivo</th>
                      <th>Modalidad</th>
                      <th className="text-right">Monto</th>
                      {!payroll.isClosed && <th className="text-right">Acción</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMovements.map((m) => (
                      <tr key={m._id}>
                        <td className="num">{formatDate(m.date)}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{m.employee?.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            {m.employee?.position}
                          </div>
                        </td>
                        <td>
                          {m.type === 'compra' && <span className="badge badge-amber">Compra</span>}
                          {m.type === 'bono' && <span className="badge badge-green">Bono</span>}
                          {m.type === 'pago' && <span className="badge badge-neutral">Pago</span>}
                        </td>
                        <td>
                          <div>{m.description}</div>
                          {m.reference && (
                            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                              Comp.: {m.reference}
                            </div>
                          )}
                        </td>
                        <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          {m.type === 'compra' &&
                            (m.settlementMode === 'aparte'
                              ? 'Pago aparte'
                              : 'Descuento por sueldo')}
                          {m.type === 'bono' &&
                            (m.settlementMode === 'aparte'
                              ? 'Se liquida aparte'
                              : 'Suma al cierre')}
                          {m.type === 'pago' &&
                            `Abono (${m.paymentMethod || 'efectivo'})`}
                        </td>
                        <td className="text-right num" style={{ fontWeight: 700 }}>
                          {formatMoney(m.amount)}
                        </td>
                        {!payroll.isClosed && (
                          <td className="text-right">
                            <button
                              className="btn-icon"
                              onClick={() => handleDeleteMovement(m._id)}
                              title="Eliminar movimiento"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sub-vista 3: Personal + Historial de Cierres */}
      {subTab === 'personal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Trabajadores registrados</h3>
            </div>
            <div className="table-wrap">
              {filteredEmployees.length === 0 ? (
                <div className="empty-state">No hay trabajadores registrados.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Nombre / DNI</th>
                      <th>Puesto / Área</th>
                      <th className="text-right">Sueldo base ref.</th>
                      <th className="text-right">Límite descuento</th>
                      <th>Regla</th>
                      <th>Estado</th>
                      <th className="text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((emp) => (
                      <tr key={emp._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{emp.name}</div>
                          {emp.documentId && (
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                              {emp.documentId}
                            </div>
                          )}
                        </td>
                        <td>{emp.position}</td>
                        <td className="text-right num">{formatMoney(emp.baseSalary)}</td>
                        <td className="text-right num">
                          {emp.discountLimit > 0 ? formatMoney(emp.discountLimit) : 'Sin tope'}
                        </td>
                        <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          {emp.discountRule || '—'}
                        </td>
                        <td>
                          <span className={`badge ${emp.active ? 'badge-green' : 'badge-red'}`}>
                            {emp.active ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="text-right">
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditEmployee(emp)}
                            >
                              Editar
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => toggleEmployeeActive(emp)}
                            >
                              {emp.active ? 'Desactivar' : 'Reactivar'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                Historial de cierres de sueldo ({(payroll.history || []).length})
              </h3>
            </div>
            <div className="table-wrap">
              {(payroll.history || []).length === 0 ? (
                <div className="empty-state">Todavía no hay períodos cerrados.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Período</th>
                      <th>Cerrado el</th>
                      <th>Cerrado por</th>
                      <th className="text-right">Bonos</th>
                      <th className="text-right">Descuentos netos</th>
                      <th className="text-right">Total liquidado</th>
                      <th className="text-right">Ver</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payroll.history.map((h: any) => (
                      <tr key={h._id}>
                        <td className="num" style={{ fontWeight: 700 }}>
                          {h.period}
                        </td>
                        <td className="num">{formatDate(h.closedAt)}</td>
                        <td>{h.closedByName}</td>
                        <td className="text-right num" style={{ color: 'var(--green)' }}>
                          +{formatMoney(h.totals?.bonusesInClose)}
                        </td>
                        <td className="text-right num" style={{ color: 'var(--amber)' }}>
                          -{formatMoney(h.totals?.remainingPurchaseDebt)}
                        </td>
                        <td className="text-right num" style={{ fontWeight: 700 }}>
                          {formatMoney(h.totals?.netToPay)}
                        </td>
                        <td className="text-right">
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setPeriod(h.period);
                              setSubTab('cierre');
                            }}
                          >
                            Ver cierre
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Trabajador */}
      {empModal && (
        <div className="modal-backdrop" onClick={() => setEmpModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editingEmp ? 'Editar trabajador' : 'Nuevo trabajador'}
              </h3>
              <button className="btn-icon" onClick={() => setEmpModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Nombre completo *</label>
                    <input
                      className="input"
                      required
                      value={empForm.name}
                      onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">DNI / CUIL (opcional)</label>
                    <input
                      className="input"
                      value={empForm.documentId}
                      onChange={(e) => setEmpForm({ ...empForm, documentId: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Puesto / Área</label>
                    <input
                      className="input"
                      placeholder="Ej: Ventas, Depósito, Administración"
                      value={empForm.position}
                      onChange={(e) => setEmpForm({ ...empForm, position: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Sueldo base de referencia ($)</label>
                    <input
                      type="number"
                      min="0"
                      className="input num"
                      placeholder="Opcional"
                      value={empForm.baseSalary}
                      onChange={(e) => setEmpForm({ ...empForm, baseSalary: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Límite mensual de descuento ($)</label>
                    <input
                      type="number"
                      min="0"
                      className="input num"
                      placeholder="0 = sin tope"
                      value={empForm.discountLimit}
                      onChange={(e) => setEmpForm({ ...empForm, discountLimit: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Regla de descuento / observaciones</label>
                    <input
                      className="input"
                      placeholder="Ej: Máximo 30% del sueldo en compras de mercadería"
                      value={empForm.discountRule}
                      onChange={(e) => setEmpForm({ ...empForm, discountRule: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEmpModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEmp}>
                  {savingEmp ? 'Guardando...' : 'Guardar trabajador'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Movimiento (Compra / Bono / Pago) */}
      {movModal && (
        <div className="modal-backdrop" onClick={() => setMovModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Registrar movimiento de personal ({period})</h3>
              <button className="btn-icon" onClick={() => setMovModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveMovement}>
              <div className="modal-body">
                {movError && (
                  <div className="banner banner-red" style={{ padding: '10px 12px' }}>
                    {movError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Trabajador *</label>
                    <select
                      className="select"
                      required
                      value={movForm.employeeId}
                      onChange={(e) => setMovForm({ ...movForm, employeeId: e.target.value })}
                    >
                      <option value="">Seleccionar trabajador...</option>
                      {employees
                        .filter((e) => e.active)
                        .map((e) => (
                          <option key={e._id} value={e._id}>
                            {e.name} — {e.position}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Tipo de movimiento *</label>
                    <select
                      className="select"
                      value={movForm.type}
                      onChange={(e) => setMovForm({ ...movForm, type: e.target.value })}
                    >
                      <option value="compra">Compra de empleado</option>
                      <option value="bono">Bono / Premio / Incentivo</option>
                      <option value="pago">Pago / Cancelación parcial</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Fecha *</label>
                    <input
                      type="date"
                      required
                      className="input num"
                      value={movForm.date}
                      onChange={(e) => setMovForm({ ...movForm, date: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Monto ($) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      className="input num"
                      value={movForm.amount}
                      onChange={(e) => setMovForm({ ...movForm, amount: e.target.value })}
                    />
                  </div>

                  {movForm.type !== 'pago' ? (
                    <div className="form-field">
                      <label className="form-label">
                        {movForm.type === 'compra' ? 'Forma de cobro' : 'Liquidación del bono'}
                      </label>
                      <select
                        className="select"
                        value={movForm.settlementMode}
                        onChange={(e) => setMovForm({ ...movForm, settlementMode: e.target.value })}
                      >
                        <option value="cierre_sueldo">
                          {movForm.type === 'compra' ? 'Descuento por sueldo' : 'Suma al cierre de sueldo'}
                        </option>
                        <option value="aparte">
                          {movForm.type === 'compra' ? 'Pago aparte' : 'Se liquida aparte'}
                        </option>
                      </select>
                    </div>
                  ) : (
                    <div className="form-field">
                      <label className="form-label">Medio de pago</label>
                      <select
                        className="select"
                        value={movForm.paymentMethod}
                        onChange={(e) => setMovForm({ ...movForm, paymentMethod: e.target.value })}
                      >
                        <option value="efectivo">Efectivo</option>
                        <option value="transferencia">Transferencia</option>
                      </select>
                    </div>
                  )}

                  <div className="form-field full">
                    <label className="form-label">
                      {movForm.type === 'compra'
                        ? 'Detalle de mercadería / producto retirado *'
                        : movForm.type === 'bono'
                        ? 'Motivo del bono (cumplimiento, premio, incentivo...) *'
                        : 'Detalle del pago / cancelación *'}
                    </label>
                    <input
                      className="input"
                      required
                      value={movForm.description}
                      onChange={(e) => setMovForm({ ...movForm, description: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Nº comprobante / referencia (opcional)</label>
                    <input
                      className="input"
                      placeholder="Ej: Remito #1042 o TRF-9981"
                      value={movForm.reference}
                      onChange={(e) => setMovForm({ ...movForm, reference: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setMovModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingMov}>
                  {savingMov ? 'Guardando...' : 'Guardar movimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Cerrar Período */}
      {closeModal && (
        <div className="modal-backdrop" onClick={() => setCloseModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Cerrar período de sueldos — {period}</h3>
              <button className="btn-icon" onClick={() => setCloseModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleClosePeriod}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="banner banner-amber" style={{ marginBottom: 0 }}>
                  Al cerrar el período <strong>{period}</strong>, se guardará el historial definitivo
                  de liquidación ({formatMoney(totals.netToPay)} netos) y ya no se podrán agregar ni
                  borrar movimientos de este mes.
                </div>
                <div className="form-field">
                  <label className="form-label">Observaciones del cierre (opcional)</label>
                  <input
                    className="input"
                    placeholder="Ej: Liquidación aprobada por Gerencia"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setCloseModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={closing}>
                  {closing ? 'Cerrando...' : `Confirmar cierre ${period}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X, DollarSign, Search, CalendarClock, History } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreditBadge, CreditBar } from '../components/CreditBadge';
import { ClientTimeline } from '../components/ClientTimeline';
import { StaffPayrollPanel } from '../components/StaffPayrollPanel';

export function FinancePage() {
  const { canManageFinance } = useAuth();
  const [data, setData] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [tab, setTab] = useState<'vencimientos' | 'aprobaciones' | 'limites' | 'pagos' | 'personal'>(
    'vencimientos'
  );
  const [dueFilter, setDueFilter] = useState<'todos' | 'vencido' | 'por_vencer'>('todos');
  const [clientSearch, setClientSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal registrar cobro
  const [payTarget, setPayTarget] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('transferencia');
  const [payRef, setPayRef] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Modal reprogramar fecha exacta de vencimiento
  const [dueTarget, setDueTarget] = useState<any>(null);
  const [newDueDate, setNewDueDate] = useState('');
  const [dueReason, setDueReason] = useState('');
  const [savingDue, setSavingDue] = useState(false);

  // Modal historial de cobranzas y dudas de facturas por cliente
  const [historyClient, setHistoryClient] = useState<{ _id: string; name: string } | null>(null);

  // Modal editar cupo y plazo de cobro directo en Finanzas
  const [creditTarget, setCreditTarget] = useState<any>(null);
  const [creditEditForm, setCreditEditForm] = useState({
    creditLimit: '0',
    paymentTermsDays: '30',
    creditStatusOverride: 'auto',
    creditNotes: '',
  });
  const [savingCredit, setSavingCredit] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [dashRes, clientsRes] = await Promise.all([
        apiRequest('/api/finance/dashboard'),
        apiRequest('/api/clients'),
      ]);
      setData(dashRes);
      setClients(clientsRes.clients || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openQuickPay = (item: any) => {
    setPayTarget(item);
    setPayAmount(String(item.remaining || ''));
    setPayMethod('transferencia');
    setPayRef('');
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setSavingPay(true);
    try {
      await apiRequest('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          clientId: payTarget.client?._id,
          saleId: payTarget._id,
          amount: Number(payAmount),
          method: payMethod,
          reference: payRef,
        }),
      });
      setPayTarget(null);
      await load();
    } finally {
      setSavingPay(false);
    }
  };

  const handleDecision = async (saleId: string, action: 'approve' | 'reject') => {
    await apiRequest(`/api/sales/${saleId}/${action}`, {
      method: 'PATCH',
      body: JSON.stringify(action === 'reject' ? { reason: 'Rechazada por Finanzas' } : {}),
    });
    await load();
  };

  const openRescheduleDue = (item: any) => {
    setDueTarget(item);
    setNewDueDate(new Date(item.dueDate).toISOString().slice(0, 10));
    setDueReason('');
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dueTarget || !newDueDate) return;
    setSavingDue(true);
    try {
      await apiRequest(`/api/finance/sales/${dueTarget._id}/due-date`, {
        method: 'PATCH',
        body: JSON.stringify({ dueDate: newDueDate, reason: dueReason }),
      });
      setDueTarget(null);
      await load();
    } finally {
      setSavingDue(false);
    }
  };

  const openCreditEdit = (c: any) => {
    setCreditTarget(c);
    setCreditEditForm({
      creditLimit: String(c.creditLimit ?? 0),
      paymentTermsDays: String(c.paymentTermsDays ?? 30),
      creditStatusOverride: c.creditStatusOverride || 'auto',
      creditNotes: c.creditNotes || '',
    });
  };

  const handleCreditEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditTarget) return;
    setSavingCredit(true);
    try {
      await apiRequest(`/api/clients/${creditTarget._id}/credit`, {
        method: 'PATCH',
        body: JSON.stringify({
          creditLimit: Number(creditEditForm.creditLimit || 0),
          paymentTermsDays: Number(creditEditForm.paymentTermsDays || 0),
          creditStatusOverride: creditEditForm.creditStatusOverride,
          creditNotes: creditEditForm.creditNotes,
        }),
      });
      setCreditTarget(null);
      await load();
    } finally {
      setSavingCredit(false);
    }
  };

  if (loading || !data) {
    return <div className="empty-state">Cargando módulo de Finanzas...</div>;
  }

  const { kpis, dueSchedule, pendingSales, recentPayments } = data;
  const q = clientSearch.trim().toLowerCase();
  const matchesClient = (name?: string) => !q || String(name || '').toLowerCase().includes(q);

  const filteredDue = (
    dueFilter === 'todos'
      ? dueSchedule
      : dueSchedule.filter((item: any) => item.dueStatus === dueFilter)
  ).filter((item: any) => matchesClient(item.client?.name));

  const filteredPending = pendingSales.filter((s: any) => matchesClient(s.client?.name));
  const filteredClients = clients.filter((c: any) => matchesClient(c.name));
  const filteredPayments = recentPayments.filter((p: any) => matchesClient(p.client?.name));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Finanzas, vencimientos y límites</h1>
          <p className="page-subtitle">
            Control de vencimientos de pago, cupos de deuda y autorizaciones para el equipo de
            ventas.
          </p>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Cartera total por cobrar</div>
          <div className="kpi-value num">{formatMoney(kpis.totalReceivable)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total vencido</div>
          <div className={`kpi-value num ${kpis.totalOverdue > 0 ? 'red' : 'green'}`}>
            {formatMoney(kpis.totalOverdue)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Vence en los próximos 7 días</div>
          <div className={`kpi-value num ${kpis.totalUpcoming7d > 0 ? 'amber' : ''}`}>
            {formatMoney(kpis.totalUpcoming7d)}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Excepciones pendientes</div>
          <div className={`kpi-value num ${kpis.pendingApprovals > 0 ? 'amber' : 'green'}`}>
            {kpis.pendingApprovals}
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 300 }}>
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
              placeholder="Buscar por nombre del cliente..."
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
            />
          </div>

          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${tab === 'vencimientos' ? 'active' : ''}`}
              onClick={() => setTab('vencimientos')}
            >
              Vencimientos ({filteredDue.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${tab === 'aprobaciones' ? 'active' : ''}`}
              onClick={() => setTab('aprobaciones')}
            >
              Aprobaciones ({filteredPending.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${tab === 'limites' ? 'active' : ''}`}
              onClick={() => setTab('limites')}
            >
              Límites de deuda ({filteredClients.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${tab === 'pagos' ? 'active' : ''}`}
              onClick={() => setTab('pagos')}
            >
              Últimos cobros ({filteredPayments.length})
            </button>
            {canManageFinance && (
              <button
                type="button"
                className={`filter-pill ${tab === 'personal' ? 'active' : ''}`}
                onClick={() => setTab('personal')}
              >
                Personal y sueldos
              </button>
            )}
          </div>
        </div>

        {tab === 'vencimientos' && (
          <div className="filter-pills">
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'vencido', label: 'Vencidos' },
              { id: 'por_vencer', label: 'Próximos 7 días' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`filter-pill ${dueFilter === f.id ? 'active' : ''}`}
                onClick={() => setDueFilter(f.id as any)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'personal' && canManageFinance ? (
        <StaffPayrollPanel />
      ) : (
      <div className="card">
        <div className="table-wrap">
          {tab === 'vencimientos' && (
            filteredDue.length === 0 ? (
              <div className="empty-state">No hay comprobantes en esta categoría.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Comprobante</th>
                    <th>Cliente</th>
                    <th>Vencimiento</th>
                    <th>Estado</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Saldo pendiente</th>
                    {canManageFinance && <th className="text-right">Cobranza</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredDue.map((item: any) => (
                    <tr key={item._id}>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {item.number}
                      </td>
                      <td>
                        <Link
                          to={`/clientes/${item.client?._id}`}
                          style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}
                        >
                          {item.client?.name}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          {item.client?.contactName || ''} {item.client?.phone ? `· ${item.client.phone}` : ''}
                        </div>
                      </td>
                      <td className="num">{formatDate(item.dueDate)}</td>
                      <td>
                        {item.dueStatus === 'vencido' && (
                          <span className="badge badge-red">
                            Vencido hace {Math.abs(item.daysDiff)} días
                          </span>
                        )}
                        {item.dueStatus === 'por_vencer' && (
                          <span className="badge badge-amber">
                            Vence en {item.daysDiff} día(s)
                          </span>
                        )}
                        {item.dueStatus === 'vigente' && (
                          <span className="badge badge-green">Vigente ({item.daysDiff}d)</span>
                        )}
                      </td>
                      <td className="text-right num">{formatMoney(item.total)}</td>
                      <td className="text-right num" style={{ fontWeight: 700 }}>
                        {formatMoney(item.remaining)}
                      </td>
                      {canManageFinance && (
                        <td className="text-right">
                          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => openQuickPay(item)}
                            >
                              <DollarSign size={13} /> Cobrar
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => openRescheduleDue(item)}
                              title="Elegir nueva fecha exacta de vencimiento"
                            >
                              <CalendarClock size={13} /> Fecha
                            </button>
                            {item.client?._id && (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() =>
                                  setHistoryClient({ _id: item.client._id, name: item.client.name })
                                }
                                title="Historial de cobros y dudas de facturas"
                              >
                                <History size={13} /> Historial
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tab === 'aprobaciones' && (
            filteredPending.length === 0 ? (
              <div className="empty-state">No hay solicitudes de venta pendientes de aprobación.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Comp.</th>
                    <th>Cliente</th>
                    <th>Vendedor</th>
                    <th>Motivo del bloqueo</th>
                    <th className="text-right">Monto</th>
                    {canManageFinance && <th className="text-right">Decisión</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredPending.map((s: any) => (
                    <tr key={s._id}>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {s.number}
                      </td>
                      <td>
                        <Link
                          to={`/clientes/${s.client?._id}`}
                          style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}
                        >
                          {s.client?.name}
                        </Link>
                      </td>
                      <td>{s.seller?.name}</td>
                      <td style={{ color: 'var(--red)', fontSize: 12.5 }}>{s.creditCheckNote}</td>
                      <td className="text-right num" style={{ fontWeight: 700 }}>
                        {formatMoney(s.total)}
                      </td>
                      {canManageFinance && (
                        <td className="text-right">
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => handleDecision(s._id, 'approve')}
                            >
                              <Check size={13} /> Aprobar
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDecision(s._id, 'reject')}
                            >
                              <X size={13} /> Rechazar
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}

          {tab === 'limites' && (
            filteredClients.length === 0 ? (
              <div className="empty-state">No se encontraron clientes con ese nombre.</div>
            ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th className="text-right">Plazo de cobro</th>
                  <th className="text-right">Límite de deuda</th>
                  <th className="text-right">Deuda actual</th>
                  <th className="text-right">Disponible</th>
                  <th>Uso</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((c) => (
                  <tr key={c._id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td>
                      <CreditBadge status={c.credit.status} />
                    </td>
                    <td className="text-right num" style={{ fontWeight: 600 }}>
                      {c.paymentTermsDays ?? 30} días
                    </td>
                    <td className="text-right num">{formatMoney(c.credit.creditLimit)}</td>
                    <td className="text-right num" style={{ fontWeight: 600 }}>
                      {formatMoney(c.credit.totalDebt)}
                    </td>
                    <td className="text-right num" style={{ color: 'var(--green)', fontWeight: 600 }}>
                      {formatMoney(c.credit.availableCredit)}
                    </td>
                    <td style={{ width: 140 }}>
                      <div className="num" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {c.credit.utilizationPct}%
                      </div>
                      <CreditBar pct={c.credit.utilizationPct} status={c.credit.status} />
                    </td>
                    <td className="text-right">
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setHistoryClient({ _id: c._id, name: c.name })}
                        >
                          <History size={13} /> Historial
                        </button>
                        {canManageFinance ? (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => openCreditEdit(c)}
                          >
                            Cupo y plazo
                          </button>
                        ) : (
                          <Link to={`/clientes/${c._id}`} className="btn btn-secondary btn-sm">
                            Ver ficha
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            )
          )}

          {tab === 'pagos' && (
            filteredPayments.length === 0 ? (
              <div className="empty-state">No hay pagos registrados para esa búsqueda.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Comprobante</th>
                    <th>Medio</th>
                    <th>Referencia</th>
                    <th>Registró</th>
                    <th className="text-right">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.map((p: any) => (
                    <tr key={p._id}>
                      <td className="num">{formatDate(p.date)}</td>
                      <td style={{ fontWeight: 600 }}>{p.client?.name}</td>
                      <td className="num">{p.sale?.number || 'Cuenta corriente'}</td>
                      <td style={{ textTransform: 'capitalize' }}>{p.method}</td>
                      <td>{p.reference || '—'}</td>
                      <td>{p.recordedBy?.name || '—'}</td>
                      <td className="text-right num" style={{ fontWeight: 700, color: 'var(--green)' }}>
                        {formatMoney(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
        </div>
      </div>
      )}

      {payTarget && (
        <div className="modal-backdrop" onClick={() => setPayTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                Registrar cobro — {payTarget.number} ({payTarget.client?.name})
              </h3>
              <button className="btn-icon" onClick={() => setPayTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handlePaySubmit}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Monto cobrado ($) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      className="input num"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Medio de pago</label>
                    <select
                      className="select"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                    >
                      <option value="transferencia">Transferencia</option>
                      <option value="efectivo">Efectivo</option>
                      <option value="cheque">Cheque</option>
                      <option value="tarjeta">Tarjeta</option>
                    </select>
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Referencia / Nº de operación</label>
                    <input
                      className="input"
                      placeholder="Ej: TRF-004512"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setPayTarget(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPay}>
                  {savingPay ? 'Guardando...' : 'Confirmar cobro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {dueTarget && (
        <div className="modal-backdrop" onClick={() => setDueTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                Reprogramar vencimiento — {dueTarget.number} ({dueTarget.client?.name})
              </h3>
              <button className="btn-icon" onClick={() => setDueTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleRescheduleSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                  Vencimiento actual: <strong className="num">{formatDate(dueTarget.dueDate)}</strong> · Saldo:{' '}
                  <strong className="num">{formatMoney(dueTarget.remaining)}</strong>
                </div>
                <div className="form-field">
                  <label className="form-label">Nueva fecha exacta de cobro *</label>
                  <input
                    type="date"
                    required
                    className="input num"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Motivo / acuerdo con el cliente</label>
                  <input
                    className="input"
                    placeholder="Ej: Promesa de transferencia confirmada con tesorería..."
                    value={dueReason}
                    onChange={(e) => setDueReason(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setDueTarget(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingDue}>
                  {savingDue ? 'Guardando...' : 'Guardar nueva fecha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {creditTarget && (
        <div className="modal-backdrop" onClick={() => setCreditTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                Cupo y plazo de cobro — {creditTarget.name}
              </h3>
              <button className="btn-icon" onClick={() => setCreditTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreditEditSubmit}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Límite de deuda ($) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      className="input num"
                      value={creditEditForm.creditLimit}
                      onChange={(e) =>
                        setCreditEditForm({ ...creditEditForm, creditLimit: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Plazo de cobro (días) *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      className="input num"
                      value={creditEditForm.paymentTermsDays}
                      onChange={(e) =>
                        setCreditEditForm({ ...creditEditForm, paymentTermsDays: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Regla de habilitación</label>
                    <select
                      className="select"
                      value={creditEditForm.creditStatusOverride}
                      onChange={(e) =>
                        setCreditEditForm({
                          ...creditEditForm,
                          creditStatusOverride: e.target.value,
                        })
                      }
                    >
                      <option value="auto">Automática (según límite y vencimientos)</option>
                      <option value="habilitado">Habilitar con excepción manual</option>
                      <option value="bloqueado">Bloquear ventas manualmente</option>
                    </select>
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Observación de Finanzas</label>
                    <input
                      className="input"
                      placeholder="Ej: Plazo reducido a 15 días por acuerdo..."
                      value={creditEditForm.creditNotes}
                      onChange={(e) =>
                        setCreditEditForm({ ...creditEditForm, creditNotes: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCreditTarget(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingCredit}>
                  {savingCredit ? 'Guardando...' : 'Guardar cupo y plazo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyClient && (
        <div className="modal-backdrop" onClick={() => setHistoryClient(null)}>
          <div className="modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                Historial de cobranzas y consultas — {historyClient.name}
              </h3>
              <button className="btn-icon" onClick={() => setHistoryClient(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: 14 }}>
              <ClientTimeline
                clientId={historyClient._id}
                initialDepartment="finanzas"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldAlert, ShieldCheck, AlertTriangle, DollarSign } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreditBar } from '../components/CreditBadge';
import { ClientTimeline } from '../components/ClientTimeline';

export function ClientDetailPage() {
  const { id } = useParams();
  const { canManageFinance } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ventas' | 'pagos' | 'conciliacion'>('ventas');
  const [recStatus, setRecStatus] = useState('conciliado');
  const [recBalance, setRecBalance] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [savingRec, setSavingRec] = useState(false);

  // Política de crédito (Finanzas)
  const [creditForm, setCreditForm] = useState({
    creditLimit: '0',
    paymentTermsDays: '30',
    creditStatusOverride: 'auto',
    creditNotes: '',
  });
  const [savingCredit, setSavingCredit] = useState(false);
  const [creditSavedMsg, setCreditSavedMsg] = useState('');

  // Modal pago rápido
  const [showPay, setShowPay] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    method: 'transferencia',
    reference: '',
    saleId: '',
    notes: '',
  });
  const [savingPay, setSavingPay] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/clients/${id}`);
      setData(res);
      setCreditForm({
        creditLimit: String(res.client.creditLimit || 0),
        paymentTermsDays: String(res.client.paymentTermsDays || 30),
        creditStatusOverride: res.client.creditStatusOverride || 'auto',
        creditNotes: res.client.creditNotes || '',
      });
      setRecStatus(res.client.reconciliationStatus || 'conciliado');
      setRecBalance(
        String(
          res.client.reconciledBalance !== null && res.client.reconciledBalance !== undefined
            ? res.client.reconciledBalance
            : res.client.credit?.totalDebt || 0
        )
      );
      setRecNotes(res.client.reconciliationNotes || '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleSaveCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCredit(true);
    setCreditSavedMsg('');
    try {
      await apiRequest(`/api/clients/${id}/credit`, {
        method: 'PATCH',
        body: JSON.stringify({
          creditLimit: Number(creditForm.creditLimit || 0),
          paymentTermsDays: Number(creditForm.paymentTermsDays || 30),
          creditStatusOverride: creditForm.creditStatusOverride,
          creditNotes: creditForm.creditNotes,
        }),
      });
      setCreditSavedMsg('Política de crédito actualizada.');
      await load();
    } finally {
      setSavingCredit(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPay(true);
    try {
      await apiRequest('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          clientId: id,
          saleId: payForm.saleId || undefined,
          amount: Number(payForm.amount),
          method: payForm.method,
          reference: payForm.reference,
          notes: payForm.notes,
        }),
      });
      setShowPay(false);
      setPayForm({ amount: '', method: 'transferencia', reference: '', saleId: '', notes: '' });
      await load();
    } finally {
      setSavingPay(false);
    }
  };

  const handleSaveReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRec(true);
    try {
      await apiRequest(`/api/finance/reconciliation/client/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          reconciliationStatus: recStatus,
          reconciledBalance: Number(recBalance || 0),
          reconciliationNotes: recNotes,
        }),
      });
      await load();
    } finally {
      setSavingRec(false);
    }
  };

  if (loading || !data) {
    return <div className="empty-state">Cargando ficha del cliente...</div>;
  }

  const { client, sales, payments } = data;
  const { credit } = client;

  const bannerClass =
    credit.status === 'bloqueado'
      ? 'banner-red'
      : credit.status === 'alerta'
      ? 'banner-amber'
      : 'banner-green';

  const openSales = sales.filter((s: any) => s.status === 'aprobada' && s.total > s.paidAmount);

  return (
    <div>
      <div className="breadcrumb">
        <span>Finanzas</span>
        <span>/</span>
        <Link
          to="/clientes"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            color: 'var(--green)',
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          <ArrowLeft size={14} /> Clientes
        </Link>
        <span>/</span>
        <span>Ficha de cliente</span>
      </div>

      <div className="page-header">
        <div>
          <h1 className="page-title">{client.name}</h1>
          <p className="page-subtitle">
            {client.category} {client.taxId ? `· CUIT/ID ${client.taxId}` : ''}{' '}
            {client.city ? `· ${client.city}` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {canManageFinance && (
            <button className="btn btn-secondary" onClick={() => setShowPay(true)}>
              <DollarSign size={15} /> Registrar cobro
            </button>
          )}
          <Link to={`/ventas?cliente=${client._id}`} className="btn btn-primary">
            Cargar venta
          </Link>
        </div>
      </div>

      {/* Semáforo de crédito prominente para Ventas */}
      <div className={`banner ${bannerClass}`}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ marginTop: 2 }}>
            {credit.status === 'bloqueado' ? (
              <ShieldAlert size={22} />
            ) : credit.status === 'alerta' ? (
              <AlertTriangle size={22} />
            ) : (
              <ShieldCheck size={22} />
            )}
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              {credit.status === 'bloqueado'
                ? 'VENTA BLOQUEADA — No habilitado para vender en cuenta corriente'
                : credit.status === 'alerta'
                ? 'HABILITADO CON PRECAUCIÓN — Revisar cupo o vencimientos'
                : 'HABILITADO PARA VENDER'}
            </div>
            <div style={{ fontSize: 13, marginTop: 3 }}>
              {credit.reasons.length > 0
                ? credit.reasons.join(' · ')
                : 'Cuenta al día y dentro del límite de crédito.'}
            </div>
          </div>
        </div>
        <div className="num" style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 11.5, opacity: 0.8 }}>Crédito disponible</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{formatMoney(credit.availableCredit)}</div>
        </div>
      </div>

      <div className="split-grid">
        {/* Columna izquierda: Datos + Finanzas + Notas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Datos comerciales</h2>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <div>
                <span style={{ color: 'var(--ink-muted)' }}>Contacto: </span>
                <strong>{client.contactName || '—'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--ink-muted)' }}>Teléfono: </span>
                {client.phone || '—'}
              </div>
              <div>
                <span style={{ color: 'var(--ink-muted)' }}>Correo: </span>
                {client.email || '—'}
              </div>
              <div>
                <span style={{ color: 'var(--ink-muted)' }}>Dirección: </span>
                {client.address || '—'} {client.city ? `(${client.city})` : ''}
              </div>
              <div>
                <span style={{ color: 'var(--ink-muted)' }}>Vendedor asignado: </span>
                {client.assignedSeller?.name || 'Sin asignar'}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Límite de deuda y control financiero</h2>
            </div>
            <div className="card-body">
              <div className="num" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>
                  Deuda actual: <strong>{formatMoney(credit.totalDebt)}</strong>
                </span>
                <span>
                  Límite: <strong>{formatMoney(credit.creditLimit)}</strong>
                </span>
              </div>
              <CreditBar pct={credit.utilizationPct} status={credit.status} />
              <div
                className="num"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  marginTop: 6,
                  marginBottom: 14,
                }}
              >
                <span>Uso: {credit.utilizationPct}%</span>
                <span>Plazo habitual: {client.paymentTermsDays} días</span>
              </div>

              {canManageFinance ? (
                <form
                  onSubmit={handleSaveCredit}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    paddingTop: 12,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  <div className="form-grid">
                    <div className="form-field">
                      <label className="form-label">Límite de deuda ($)</label>
                      <input
                        type="number"
                        min="0"
                        className="input num"
                        value={creditForm.creditLimit}
                        onChange={(e) =>
                          setCreditForm({ ...creditForm, creditLimit: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label">Plazo (días)</label>
                      <input
                        type="number"
                        min="0"
                        className="input num"
                        value={creditForm.paymentTermsDays}
                        onChange={(e) =>
                          setCreditForm({ ...creditForm, paymentTermsDays: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Regla de habilitación</label>
                    <select
                      className="select"
                      value={creditForm.creditStatusOverride}
                      onChange={(e) =>
                        setCreditForm({ ...creditForm, creditStatusOverride: e.target.value })
                      }
                    >
                      <option value="auto">Automática (según límite y vencimientos)</option>
                      <option value="habilitado">Habilitar con excepción manual</option>
                      <option value="bloqueado">Bloquear ventas manualmente</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Observación de Finanzas</label>
                    <input
                      className="input"
                      placeholder="Ej: Bloqueado hasta acreditar cheque..."
                      value={creditForm.creditNotes}
                      onChange={(e) =>
                        setCreditForm({ ...creditForm, creditNotes: e.target.value })
                      }
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={savingCredit}>
                    {savingCredit ? 'Guardando...' : 'Guardar política de crédito'}
                  </button>
                  {creditSavedMsg && (
                    <div style={{ fontSize: 12, color: 'var(--green)', fontWeight: 600 }}>
                      {creditSavedMsg}
                    </div>
                  )}
                </form>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                  Solo Finanzas o Gerencia pueden modificar el límite de deuda o desbloquear un
                  cliente.
                </div>
              )}
            </div>
          </div>

          <ClientTimeline clientId={client._id} onFinanceChanged={load} />
        </div>

        {/* Columna derecha: Ventas y Pagos */}
        <div className="card">
          <div className="card-header">
            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${tab === 'ventas' ? 'active' : ''}`}
                onClick={() => setTab('ventas')}
              >
                Ventas y comprobantes ({sales.length})
              </button>
              <button
                type="button"
                className={`filter-pill ${tab === 'pagos' ? 'active' : ''}`}
                onClick={() => setTab('pagos')}
              >
                Pagos registrados ({payments.length})
              </button>
              {canManageFinance && (
                <button
                  type="button"
                  className={`filter-pill ${tab === 'conciliacion' ? 'active' : ''}`}
                  onClick={() => setTab('conciliacion')}
                >
                  Conciliación
                </button>
              )}
            </div>
          </div>

          <div className="table-wrap">
            {tab === 'conciliacion' && canManageFinance ? (
              <div className="card-body">
                <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                  <div className="kpi-card">
                    <div className="kpi-label">Saldo en sistema</div>
                    <div className="kpi-value num">{formatMoney(credit.totalDebt)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Último saldo conciliado</div>
                    <div className="kpi-value num green">
                      {client.reconciledBalance !== null && client.reconciledBalance !== undefined
                        ? formatMoney(client.reconciledBalance)
                        : 'Sin conciliar'}
                    </div>
                    <div className="kpi-meta">
                      Última fecha: {formatDate(client.lastReconciledAt)}
                    </div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Diferencia</div>
                    <div
                      className={`kpi-value num ${
                        client.reconciledBalance !== null &&
                        client.reconciledBalance !== undefined &&
                        credit.totalDebt - client.reconciledBalance !== 0
                          ? 'red'
                          : 'green'
                      }`}
                    >
                      {client.reconciledBalance !== null && client.reconciledBalance !== undefined
                        ? formatMoney(credit.totalDebt - client.reconciledBalance)
                        : '—'}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveReconciliation} className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Estado de conciliación</label>
                    <select
                      className="select"
                      value={recStatus}
                      onChange={(e) => setRecStatus(e.target.value)}
                    >
                      <option value="conciliado">Conciliado</option>
                      <option value="pendiente">Pendiente</option>
                      <option value="con_diferencia">Con diferencia</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Saldo conciliado ($)</label>
                    <input
                      type="number"
                      className="input num"
                      value={recBalance}
                      onChange={(e) => setRecBalance(e.target.value)}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Observaciones contra extracto / papeles</label>
                    <input
                      className="input"
                      placeholder="Ej: Validado contra extracto bancario..."
                      value={recNotes}
                      onChange={(e) => setRecNotes(e.target.value)}
                    />
                  </div>
                  <div className="form-field full">
                    <button type="submit" className="btn btn-primary" disabled={savingRec}>
                      {savingRec ? 'Guardando...' : 'Registrar conciliación'}
                    </button>
                  </div>
                </form>
              </div>
            ) : tab === 'ventas' ? (
              sales.length === 0 ? (
                <div className="empty-state">Este cliente todavía no tiene ventas cargadas.</div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Comp.</th>
                      <th>Emisión</th>
                      <th>Vencimiento</th>
                      <th>Estado</th>
                      <th className="text-right">Total</th>
                      <th className="text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((s: any) => {
                      const remaining = Math.max(0, s.total - (s.paidAmount || 0));
                      return (
                        <tr key={s._id}>
                          <td className="num" style={{ fontWeight: 600 }}>
                            {s.number}
                          </td>
                          <td className="num">{formatDate(s.issueDate)}</td>
                          <td className="num">{formatDate(s.dueDate)}</td>
                          <td>
                            {s.status === 'pagada' && (
                              <span className="badge badge-green">Pagada</span>
                            )}
                            {s.status === 'aprobada' && (
                              <span className="badge badge-neutral">Pendiente de cobro</span>
                            )}
                            {s.status === 'pendiente_aprobacion' && (
                              <span className="badge badge-amber">Esperando Finanzas</span>
                            )}
                            {s.status === 'rechazada' && (
                              <span className="badge badge-red">Rechazada</span>
                            )}
                          </td>
                          <td className="text-right num">{formatMoney(s.total)}</td>
                          <td className="text-right num" style={{ fontWeight: 600 }}>
                            {s.status === 'rechazada' ? '—' : formatMoney(remaining)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )
            ) : payments.length === 0 ? (
              <div className="empty-state">Sin pagos registrados para este cliente.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Medio</th>
                    <th>Referencia</th>
                    <th>Imputado a</th>
                    <th>Registró</th>
                    <th className="text-right">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p: any) => (
                    <tr key={p._id}>
                      <td className="num">{formatDate(p.date)}</td>
                      <td style={{ textTransform: 'capitalize' }}>{p.method}</td>
                      <td>{p.reference || '—'}</td>
                      <td className="num">{p.sale?.number || 'Cuenta corriente'}</td>
                      <td>{p.recordedBy?.name || '—'}</td>
                      <td className="text-right num" style={{ fontWeight: 700, color: 'var(--green)' }}>
                        {formatMoney(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {showPay && (
        <div className="modal-backdrop" onClick={() => setShowPay(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Registrar cobro — {client.name}</h3>
            </div>
            <form onSubmit={handleRecordPayment}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Monto recibido ($) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      className="input num"
                      value={payForm.amount}
                      onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Medio de pago</label>
                    <select
                      className="select"
                      value={payForm.method}
                      onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
                    >
                      <option value="transferencia">Transferencia</option>
                      <option value="efectivo">Efectivo</option>
                      <option value="cheque">Cheque</option>
                      <option value="tarjeta">Tarjeta</option>
                    </select>
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Imputar a comprobante (opcional)</label>
                    <select
                      className="select"
                      value={payForm.saleId}
                      onChange={(e) => setPayForm({ ...payForm, saleId: e.target.value })}
                    >
                      <option value="">Automático (comprobantes más antiguos primero)</option>
                      {openSales.map((s: any) => (
                        <option key={s._id} value={s._id}>
                          {s.number} — Saldo {formatMoney(s.total - (s.paidAmount || 0))} (vence{' '}
                          {formatDate(s.dueDate)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Nº de referencia / comprobante</label>
                    <input
                      className="input"
                      value={payForm.reference}
                      onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Notas</label>
                    <input
                      className="input"
                      value={payForm.notes}
                      onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowPay(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPay}>
                  {savingPay ? 'Registrando...' : 'Confirmar cobro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  DollarSign,
  FilePlus2,
  Pencil,
  UserX,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreditBar } from '../components/CreditBadge';
import { ClientTimeline } from '../components/ClientTimeline';

export function ClientDetailPage() {
  const { id } = useParams();
  const { user, canManageFinance } = useAuth();
  const isFinanceRole = user?.role === 'finanzas';
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'incidencias' | 'ventas' | 'pagos' | 'conciliacion'>(
    isFinanceRole ? 'incidencias' : 'ventas'
  );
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

  // Modal editar datos comerciales (solo Admin / Finanzas)
  const [showEditClient, setShowEditClient] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    taxId: '',
    category: '',
    contactName: '',
    phone: '',
    email: '',
    city: '',
    address: '',
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal inactivar / reactivar cliente (solo Admin / Finanzas)
  const [showToggleActive, setShowToggleActive] = useState(false);
  const [toggleReason, setToggleReason] = useState('');
  const [savingActive, setSavingActive] = useState(false);

  // Modal cargar factura manual (Finanzas)
  const [showManualInvoice, setShowManualInvoice] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    number: '',
    amount: '',
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    notes: '',
  });
  const [invoiceError, setInvoiceError] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);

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

  const handleCreateManualInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvoiceError('');
    setSavingInvoice(true);
    try {
      await apiRequest('/api/sales/manual-invoice', {
        method: 'POST',
        body: JSON.stringify({
          clientId: id,
          number: invoiceForm.number.trim(),
          amount: Number(invoiceForm.amount),
          issueDate: invoiceForm.issueDate || undefined,
          dueDate: invoiceForm.dueDate || undefined,
          notes: invoiceForm.notes.trim(),
        }),
      });
      setShowManualInvoice(false);
      setInvoiceForm({
        number: '',
        amount: '',
        issueDate: new Date().toISOString().slice(0, 10),
        dueDate: '',
        notes: '',
      });
      await load();
    } catch (err: any) {
      setInvoiceError(err?.message || 'No se pudo cargar la factura');
    } finally {
      setSavingInvoice(false);
    }
  };

  const openEditModal = () => {
    if (!data?.client) return;
    const c = data.client;
    setEditError('');
    setEditForm({
      name: c.name || '',
      taxId: c.taxId || '',
      category: c.category || '',
      contactName: c.contactName || '',
      phone: c.phone || '',
      email: c.email || '',
      city: c.city || '',
      address: c.address || '',
    });
    setShowEditClient(true);
  };

  const handleSaveEditClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    setSavingEdit(true);
    try {
      await apiRequest(`/api/clients/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      setShowEditClient(false);
      await load();
    } catch (err: any) {
      setEditError(err?.message || 'No se pudo actualizar el cliente');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.client) return;
    setSavingActive(true);
    try {
      const nextActive = data.client.active === false;
      await apiRequest(`/api/clients/${id}/active`, {
        method: 'PATCH',
        body: JSON.stringify({ active: nextActive, reason: toggleReason.trim() }),
      });
      setShowToggleActive(false);
      setToggleReason('');
      await load();
    } finally {
      setSavingActive(false);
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
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canManageFinance && isFinanceRole && (
            <button
              className="btn btn-secondary"
              onClick={() => {
                const terms = Number(client.paymentTermsDays || 30);
                const d = new Date();
                d.setDate(d.getDate() + terms);
                setInvoiceError('');
                setInvoiceForm({
                  number: '',
                  amount: '',
                  issueDate: new Date().toISOString().slice(0, 10),
                  dueDate: d.toISOString().slice(0, 10),
                  notes: '',
                });
                setShowManualInvoice(true);
              }}
            >
              <FilePlus2 size={15} /> Cargar factura manual
            </button>
          )}
          {canManageFinance && (
            <button className="btn btn-secondary" onClick={openEditModal}>
              <Pencil size={15} /> Editar ficha
            </button>
          )}
          {canManageFinance && (
            <button
              className={`btn ${client.active === false ? 'btn-primary' : 'btn-danger'}`}
              onClick={() => {
                setToggleReason('');
                setShowToggleActive(true);
              }}
            >
              {client.active === false ? (
                <>
                  <UserCheck size={15} /> Reactivar cliente
                </>
              ) : (
                <>
                  <UserX size={15} /> Inactivar cliente
                </>
              )}
            </button>
          )}
          {canManageFinance && (
            <button
              className={`btn ${isFinanceRole ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowPay(true)}
            >
              <DollarSign size={15} /> Registrar cobro
            </button>
          )}
          {!isFinanceRole && client.active !== false && (
            <Link to={`/ventas?cliente=${client._id}`} className="btn btn-primary">
              Cargar venta
            </Link>
          )}
        </div>
      </div>

      {client.active === false && (
        <div className="banner banner-red" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <UserX size={18} />
            <div>
              <strong>CLIENTE INACTIVO</strong> — No aparece en el listado de Ventas ni admite
              nuevas ventas. Su historial, facturas y pagos se conservan intactos.
            </div>
          </div>
        </div>
      )}

      {/* Semáforo de crédito */}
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
              {isFinanceRole
                ? credit.status === 'bloqueado'
                  ? 'CUENTA BLOQUEADA — Deuda vencida o límite superado'
                  : credit.status === 'alerta'
                  ? 'CUENTA EN ALERTA — Revisar cupo o vencimientos'
                  : 'CUENTA HABILITADA'
                : credit.status === 'bloqueado'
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

          {!isFinanceRole && <ClientTimeline clientId={client._id} onFinanceChanged={load} />}
        </div>

        {/* Columna derecha: Incidencias / Ventas y Cobros */}
        <div className="card">
          <div className="card-header">
            <div className="filter-pills">
              {isFinanceRole && (
                <button
                  type="button"
                  className={`filter-pill ${tab === 'incidencias' ? 'active' : ''}`}
                  onClick={() => setTab('incidencias')}
                >
                  Incidencias y llamadas
                </button>
              )}
              <button
                type="button"
                className={`filter-pill ${tab === 'ventas' ? 'active' : ''}`}
                onClick={() => setTab('ventas')}
              >
                {isFinanceRole ? `Facturas (${sales.length})` : `Ventas y comprobantes (${sales.length})`}
              </button>
              <button
                type="button"
                className={`filter-pill ${tab === 'pagos' ? 'active' : ''}`}
                onClick={() => setTab('pagos')}
              >
                {isFinanceRole ? `Cobros registrados (${payments.length})` : `Pagos registrados (${payments.length})`}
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
            {tab === 'incidencias' && isFinanceRole ? (
              <div style={{ padding: 12 }}>
                <ClientTimeline
                  clientId={client._id}
                  initialDepartment="finanzas"
                  onFinanceChanged={load}
                />
              </div>
            ) : tab === 'conciliacion' && canManageFinance ? (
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
                      <th>Entrega / Pago</th>
                      <th>Estado</th>
                      <th className="text-right">Total</th>
                      <th className="text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sales.map((s: any) => {
                      const remaining = Math.max(0, s.total - (s.paidAmount || 0));
                      const condMap: Record<string, string> = {
                        cuenta_corriente: 'Cta. corriente',
                        contado: 'Contado',
                      };
                      const delMap: Record<string, string> = {
                        anticipada: 'Anticipada',
                        contra_entrega: 'Contra entrega',
                      };
                      const metMap: Record<string, string> = {
                        transferencia: 'Transferencia',
                        efectivo: 'Efectivo',
                        cheque: 'Cheque',
                        tarjeta: 'Tarjeta',
                        cuenta_corriente: 'Cta. cte.',
                      };
                      return (
                        <tr key={s._id}>
                          <td className="num" style={{ fontWeight: 600 }}>
                            {s.number}
                          </td>
                          <td className="num">{formatDate(s.issueDate)}</td>
                          <td className="num">{formatDate(s.dueDate)}</td>
                          <td style={{ fontSize: 12 }}>
                            <div style={{ fontWeight: 600 }}>
                              {delMap[s.deliveryType] || 'Contra entrega'}
                              {s.deliverySchedule ? ` · ${s.deliverySchedule}` : ''}
                            </div>
                            <div style={{ color: 'var(--ink-muted)' }}>
                              {condMap[s.paymentCondition] || 'Cta. corriente'} ·{' '}
                              {metMap[s.paymentMethod || 'transferencia'] || s.paymentMethod}
                            </div>
                          </td>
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
                    <label className="form-label">
                      Factura del cliente ({openSales.length} pendiente
                      {openSales.length === 1 ? '' : 's'})
                    </label>
                    <select
                      className="select"
                      required={openSales.length > 0}
                      value={payForm.saleId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        const inv = openSales.find((x: any) => x._id === sid);
                        const rem = inv ? Math.max(0, inv.total - (inv.paidAmount || 0)) : 0;
                        setPayForm((prev) => ({
                          ...prev,
                          saleId: sid,
                          amount: inv && !prev.amount ? String(rem) : prev.amount,
                        }));
                      }}
                    >
                      {openSales.length === 0 ? (
                        <option value="">Sin facturas pendientes (pago a cuenta)</option>
                      ) : (
                        <>
                          <option value="">Seleccionar factura del cliente...</option>
                          {openSales.map((s: any) => (
                            <option key={s._id} value={s._id}>
                              Factura {s.number} — Saldo {formatMoney(s.total - (s.paidAmount || 0))}{' '}
                              (emisión {formatDate(s.issueDate)} · vence {formatDate(s.dueDate)})
                            </option>
                          ))}
                        </>
                      )}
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

      {showManualInvoice && (
        <div className="modal-backdrop" onClick={() => setShowManualInvoice(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Cargar factura manual — {client.name}</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowManualInvoice(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateManualInvoice}>
              <div className="modal-body">
                {invoiceError && (
                  <div className="banner banner-red" style={{ marginBottom: 12, padding: '8px 12px' }}>
                    {invoiceError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Nº de factura *</label>
                    <input
                      className="input num"
                      required
                      placeholder="Ej: A-001234"
                      value={invoiceForm.number}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, number: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Monto total ($) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      className="input num"
                      placeholder="Ej: 45000"
                      value={invoiceForm.amount}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, amount: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Fecha de emisión</label>
                    <input
                      type="date"
                      className="input num"
                      value={invoiceForm.issueDate}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, issueDate: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Fecha de vencimiento</label>
                    <input
                      type="date"
                      className="input num"
                      value={invoiceForm.dueDate}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, dueDate: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Observaciones (opcional)</label>
                    <input
                      className="input"
                      placeholder="Ej: Saldo pendiente cuenta corriente"
                      value={invoiceForm.notes}
                      onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowManualInvoice(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingInvoice}>
                  {savingInvoice ? 'Guardando...' : 'Guardar factura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showEditClient && (
        <div className="modal-backdrop" onClick={() => setShowEditClient(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Editar ficha del cliente</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowEditClient(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEditClient}>
              <div className="modal-body">
                {editError && (
                  <div className="banner banner-red" style={{ marginBottom: 12, padding: '8px 12px' }}>
                    {editError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Razón social o nombre *</label>
                    <input
                      className="input"
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">CUIT / RUT / ID</label>
                    <input
                      className="input"
                      value={editForm.taxId}
                      onChange={(e) => setEditForm({ ...editForm, taxId: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Rubro / Categoría</label>
                    <input
                      className="input"
                      value={editForm.category}
                      onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Contacto principal</label>
                    <input
                      className="input"
                      value={editForm.contactName}
                      onChange={(e) => setEditForm({ ...editForm, contactName: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Teléfono</label>
                    <input
                      className="input"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Correo electrónico</label>
                    <input
                      type="email"
                      className="input"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Ciudad</label>
                    <input
                      className="input"
                      value={editForm.city}
                      onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Dirección</label>
                    <input
                      className="input"
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowEditClient(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showToggleActive && (
        <div className="modal-backdrop" onClick={() => setShowToggleActive(false)}>
          <div className="modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {client.active === false ? 'Reactivar cliente' : 'Inactivar cliente'}
              </h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowToggleActive(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleToggleActive}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                  {client.active === false
                    ? `¿Querés volver a activar a "${client.name}" para que aparezca en el listado general y pueda operar nuevamente?`
                    : `Al inactivar a "${client.name}" dejará de aparecer en Ventas y no se podrán cargar nuevas ventas. Todas sus facturas, cobros e historial se conservan intactos.`}
                </p>
                <div className="form-field">
                  <label className="form-label">Motivo (opcional, queda en historial de Finanzas)</label>
                  <input
                    className="input"
                    placeholder={
                      client.active === false
                        ? 'Ej: Regularizó cuenta corriente'
                        : 'Ej: Cierre comercial / baja de cuenta'
                    }
                    value={toggleReason}
                    onChange={(e) => setToggleReason(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowToggleActive(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`btn ${client.active === false ? 'btn-primary' : 'btn-danger'}`}
                  disabled={savingActive}
                >
                  {savingActive
                    ? 'Guardando...'
                    : client.active === false
                    ? 'Confirmar reactivación'
                    : 'Confirmar inactivación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

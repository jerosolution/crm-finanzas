import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PhoneCall,
  DollarSign,
  FilePlus2,
  Plus,
  Search,
  ArrowRight,
  Pencil,
  X,
  Landmark,
} from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import {
  InvoiceAllocationDrawer,
  computeAllocations,
} from '../components/InvoiceAllocationDrawer';

const TYPE_META: Record<string, { label: string; badge: string }> = {
  llamada: { label: 'Llamada', badge: 'badge-green' },
  cobranza: { label: 'Gestión de cobro', badge: 'badge-amber' },
  promesa_pago: { label: 'Promesa de pago', badge: 'badge-amber' },
  pago_banco: { label: 'Pago informado · Banco', badge: 'badge-amber' },
  consulta_factura: { label: 'Duda de factura', badge: 'badge-amber' },
  whatsapp: { label: 'WhatsApp', badge: 'badge-green' },
  email: { label: 'Email', badge: 'badge-neutral' },
  pago: { label: 'Cobro registrado', badge: 'badge-green' },
  conciliacion: { label: 'Conciliación', badge: 'badge-green' },
  nota: { label: 'Nota', badge: 'badge-neutral' },
};

function offsetDateOnly(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatDateTime(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })} ${d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function IncidentsPage() {
  const [activities, setActivities] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');
  const [search, setSearch] = useState('');

  // Modal nueva incidencia / llamada
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [savingIncident, setSavingIncident] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    clientId: '',
    type: 'llamada',
    summary: '',
    outcome: '',
    promisedAmount: '',
    promisedDate: offsetDateOnly(2),
    reportedAmount: '',
    estimatedDate: offsetDateOnly(0),
    paymentMethod: 'Transferencia',
    askReceipt: true,
    addReminder: false,
    reminderTitle: '',
    reminderDueAt: `${offsetDateOnly(1)}T10:00`,
  });

  // Modal cobro manual
  const [showPayModal, setShowPayModal] = useState(false);
  const [showInvoiceDrawer, setShowInvoiceDrawer] = useState(false);
  const [savingPay, setSavingPay] = useState(false);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [clientOpenInvoices, setClientOpenInvoices] = useState<any[]>([]);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [payForm, setPayForm] = useState({
    clientId: '',
    amount: '',
    method: 'transferencia',
    reference: '',
    notes: '',
  });

  // Modal cargar factura manual
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Modal editar incidencia / nota
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [editSummary, setEditSummary] = useState('');
  const [editOutcome, setEditOutcome] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [invoiceError, setInvoiceError] = useState('');
  const [invoiceForm, setInvoiceForm] = useState({
    clientId: '',
    number: '',
    amount: '',
    issueDate: offsetDateOnly(0),
    dueDate: offsetDateOnly(30),
    notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [feedRes, cliRes] = await Promise.all([
        apiRequest<{ activities: any[] }>('/api/activities/feed?department=finanzas'),
        apiRequest<{ clients: any[] }>('/api/clients'),
      ]);
      setActivities(feedRes.activities || []);
      setClients(cliRes.clients || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentForm.clientId || !incidentForm.summary.trim()) return;
    setSavingIncident(true);
    try {
      const payload: any = {
        department: 'finanzas',
        type: incidentForm.type,
        summary: incidentForm.summary.trim(),
        outcome: incidentForm.outcome.trim(),
      };
      if (incidentForm.type === 'promesa_pago') {
        payload.promisedAmount = Number(incidentForm.promisedAmount || 0);
        payload.promisedDate = incidentForm.promisedDate;
      }
      if (incidentForm.type === 'pago_banco') {
        payload.reportedAmount = Number(incidentForm.reportedAmount || 0);
        payload.estimatedDate = incidentForm.estimatedDate;
        payload.paymentMethod = incidentForm.paymentMethod;
        payload.askReceipt = incidentForm.askReceipt;
      }
      if (incidentForm.addReminder && incidentForm.reminderDueAt) {
        payload.reminder = {
          title: incidentForm.reminderTitle.trim() || incidentForm.summary.trim(),
          dueAt: incidentForm.reminderDueAt,
          priority: 'normal',
        };
      }

      await apiRequest(`/api/activities/client/${incidentForm.clientId}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setShowIncidentModal(false);
      setIncidentForm({
        clientId: '',
        type: 'llamada',
        summary: '',
        outcome: '',
        promisedAmount: '',
        promisedDate: offsetDateOnly(2),
        reportedAmount: '',
        estimatedDate: offsetDateOnly(0),
        paymentMethod: 'Transferencia',
        askReceipt: true,
        addReminder: false,
        reminderTitle: '',
        reminderDueAt: `${offsetDateOnly(1)}T10:00`,
      });
      await load();
    } finally {
      setSavingIncident(false);
    }
  };

  const loadClientInvoices = async (clientId: string) => {
    if (!clientId) {
      setClientOpenInvoices([]);
      return;
    }
    setLoadingInvoices(true);
    try {
      const res = await apiRequest<{ sales: any[] }>(`/api/sales?clientId=${clientId}`);
      const open = (res.sales || [])
        .filter((s) => s.status !== 'rechazada' && s.status !== 'pagada' && s.total > (s.paidAmount || 0))
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
      setClientOpenInvoices(open);
    } catch {
      setClientOpenInvoices([]);
    } finally {
      setLoadingInvoices(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(payForm.amount || 0);
    if (!payForm.clientId || !numAmount || numAmount <= 0) return;
    setSavingPay(true);
    try {
      const { allocations } = computeAllocations(clientOpenInvoices, selectedInvoiceIds, numAmount);
      await apiRequest('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          clientId: payForm.clientId,
          allocations:
            allocations.length > 0
              ? allocations.map((a) => ({ saleId: a.saleId, amount: a.applied }))
              : undefined,
          amount: numAmount,
          method: payForm.method,
          reference: payForm.reference.trim(),
          notes: payForm.notes.trim(),
        }),
      });
      setShowPayModal(false);
      setShowInvoiceDrawer(false);
      setClientOpenInvoices([]);
      setSelectedInvoiceIds([]);
      setPayForm({
        clientId: '',
        amount: '',
        method: 'transferencia',
        reference: '',
        notes: '',
      });
      await load();
    } finally {
      setSavingPay(false);
    }
  };

  const handleSaveManualInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceForm.clientId || !invoiceForm.number.trim() || !Number(invoiceForm.amount)) return;
    setInvoiceError('');
    setSavingInvoice(true);
    try {
      await apiRequest('/api/sales/manual-invoice', {
        method: 'POST',
        body: JSON.stringify({
          clientId: invoiceForm.clientId,
          number: invoiceForm.number.trim(),
          amount: Number(invoiceForm.amount),
          issueDate: invoiceForm.issueDate || undefined,
          dueDate: invoiceForm.dueDate || undefined,
          notes: invoiceForm.notes.trim(),
        }),
      });
      setShowInvoiceModal(false);
      setInvoiceForm({
        clientId: '',
        number: '',
        amount: '',
        issueDate: offsetDateOnly(0),
        dueDate: offsetDateOnly(30),
        notes: '',
      });
      await load();
    } catch (err: any) {
      setInvoiceError(err?.message || 'No se pudo cargar la factura');
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !editSummary.trim()) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/activities/${editTarget._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          summary: editSummary.trim(),
          outcome: editOutcome.trim(),
        }),
      });
      setEditTarget(null);
      setEditSummary('');
      setEditOutcome('');
      await load();
    } finally {
      setSavingEdit(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = activities.filter((a) => {
    if (filterType !== 'all' && a.type !== filterType) return false;
    if (!q) return true;
    return (
      String(a.client?.name || '').toLowerCase().includes(q) ||
      String(a.summary || '').toLowerCase().includes(q) ||
      String(a.outcome || '').toLowerCase().includes(q) ||
      String(a.authorName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Incidencias, llamadas y cobros</h1>
          <p className="page-subtitle">
            Registro centralizado de llamadas, gestiones de cobranza, promesas de pago y cobros
            manuales.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setInvoiceError('');
              setShowInvoiceModal(true);
            }}
          >
            <FilePlus2 size={15} /> Cargar factura manual
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPayModal(true)}
          >
            <DollarSign size={15} /> Registrar cobro
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowIncidentModal(true)}
          >
            <Plus size={15} /> Nueva incidencia / llamada
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="filter-pills">
          {[
            { id: 'all', label: `Todas (${activities.length})` },
            { id: 'llamada', label: 'Llamadas' },
            { id: 'cobranza', label: 'Gestión de cobro' },
            { id: 'promesa_pago', label: 'Promesas de pago' },
            { id: 'pago_banco', label: 'Pagos en banco' },
            { id: 'pago', label: 'Cobros registrados' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-pill ${filterType === f.id ? 'active' : ''}`}
              onClick={() => setFilterType(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', minWidth: 240, flex: '0 1 300px' }}>
          <Search
            size={14}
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
            style={{ paddingLeft: 30 }}
            placeholder="Buscar cliente, llamada o detalle..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Cargando incidencias y llamadas...</div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <PhoneCall
                size={24}
                style={{ opacity: 0.4, marginBottom: 8, display: 'block', marginInline: 'auto' }}
              />
              No hay incidencias ni llamadas registradas todavía.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha / Hora</th>
                  <th>Cliente</th>
                  <th>Tipo</th>
                  <th>Detalle / Resultado</th>
                  <th>Registró</th>
                  <th className="text-right">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const meta = TYPE_META[a.type] || { label: a.type, badge: 'badge-neutral' };
                  return (
                    <tr key={a._id}>
                      <td className="num" style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>
                        {formatDateTime(a.createdAt)}
                      </td>
                      <td>
                        {a.client?._id ? (
                          <Link
                            to={`/clientes/${a.client._id}`}
                            style={{
                              fontWeight: 700,
                              color: 'var(--ink)',
                              textDecoration: 'none',
                            }}
                          >
                            {a.client.name}
                          </Link>
                        ) : (
                          <span>Cliente</span>
                        )}
                        {a.client?.phone && (
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                            {a.client.phone}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${meta.badge}`}>
                          {a.type === 'pago_banco' && <Landmark size={11} />}
                          {meta.label}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{a.summary}</div>
                        {a.outcome && (
                          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                            {a.outcome}
                          </div>
                        )}
                        {a.type === 'promesa_pago' && a.promisedAmount > 0 && (
                          <div className="num" style={{ fontSize: 12, color: 'var(--amber)', marginTop: 3 }}>
                            Prometido: <strong>{formatMoney(a.promisedAmount)}</strong> · Fecha:{' '}
                            {formatDate(a.promisedDate)}
                          </div>
                        )}
                        {a.type === 'pago_banco' && a.reportedAmount > 0 && (
                          <div className="num" style={{ fontSize: 12, color: 'var(--amber)', marginTop: 3 }}>
                            Informado: <strong>{formatMoney(a.reportedAmount)}</strong> ·{' '}
                            {a.paymentMethod || 'Transferencia'}
                          </div>
                        )}
                      </td>
                      <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                        {a.authorName || '—'}
                      </td>
                      <td className="text-right">
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                          {a.type !== 'pago' &&
                            a.type !== 'venta' &&
                            a.type !== 'credito' &&
                            a.type !== 'conciliacion' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setEditTarget(a);
                                  setEditSummary(a.summary || '');
                                  setEditOutcome(a.outcome || '');
                                }}
                              >
                                <Pencil size={12} /> Editar
                              </button>
                            )}
                          {a.client?._id && (
                            <Link
                              to={`/clientes/${a.client._id}`}
                              className="btn btn-secondary btn-sm"
                            >
                              Ver ficha <ArrowRight size={13} />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal: Nueva incidencia / llamada */}
      {showIncidentModal && (
        <div className="modal-backdrop" onClick={() => setShowIncidentModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Registrar incidencia o llamada</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowIncidentModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveIncident}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Cliente *</label>
                    <select
                      className="select"
                      required
                      value={incidentForm.clientId}
                      onChange={(e) =>
                        setIncidentForm({ ...incidentForm, clientId: e.target.value })
                      }
                    >
                      <option value="">Seleccionar cliente...</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} {c.taxId ? `(${c.taxId})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field full">
                    <label className="form-label">Tipo de incidencia *</label>
                    <select
                      className="select"
                      value={incidentForm.type}
                      onChange={(e) => setIncidentForm({ ...incidentForm, type: e.target.value })}
                    >
                      <option value="llamada">Llamada telefónica</option>
                      <option value="cobranza">Gestión de cobro</option>
                      <option value="promesa_pago">Promesa de pago</option>
                      <option value="pago_banco">Pago informado · Verificar en banco</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="consulta_factura">Duda / Reclamo de comprobante</option>
                      <option value="email">Email</option>
                      <option value="nota">Nota interna</option>
                    </select>
                  </div>

                  <div className="form-field full">
                    <label className="form-label">Resumen de la llamada / incidencia *</label>
                    <input
                      className="input"
                      required
                      placeholder="Ej: Se llamó para coordinar cobro de saldo pendiente..."
                      value={incidentForm.summary}
                      onChange={(e) =>
                        setIncidentForm({ ...incidentForm, summary: e.target.value })
                      }
                    />
                  </div>

                  {incidentForm.type === 'promesa_pago' && (
                    <>
                      <div className="form-field">
                        <label className="form-label">Monto prometido ($) *</label>
                        <input
                          type="number"
                          min="1"
                          required
                          className="input num"
                          value={incidentForm.promisedAmount}
                          onChange={(e) =>
                            setIncidentForm({ ...incidentForm, promisedAmount: e.target.value })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Fecha prometida *</label>
                        <input
                          type="date"
                          required
                          className="input num"
                          value={incidentForm.promisedDate}
                          onChange={(e) =>
                            setIncidentForm({ ...incidentForm, promisedDate: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}

                  {incidentForm.type === 'pago_banco' && (
                    <>
                      <div className="form-field">
                        <label className="form-label">Monto informado ($) *</label>
                        <input
                          type="number"
                          min="1"
                          required
                          className="input num"
                          value={incidentForm.reportedAmount}
                          onChange={(e) =>
                            setIncidentForm({ ...incidentForm, reportedAmount: e.target.value })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Fecha estimada *</label>
                        <input
                          type="date"
                          required
                          className="input num"
                          value={incidentForm.estimatedDate}
                          onChange={(e) =>
                            setIncidentForm({ ...incidentForm, estimatedDate: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}

                  <div className="form-field full">
                    <label className="form-label">Resultado / Observaciones</label>
                    <textarea
                      className="textarea"
                      rows={2}
                      placeholder="Con quién se habló, acuerdos, próximos pasos..."
                      value={incidentForm.outcome}
                      onChange={(e) =>
                        setIncidentForm({ ...incidentForm, outcome: e.target.value })
                      }
                    />
                  </div>

                  <div className="form-field full">
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={incidentForm.addReminder}
                        onChange={(e) =>
                          setIncidentForm({ ...incidentForm, addReminder: e.target.checked })
                        }
                      />
                      Programar aviso / volver a llamar
                    </label>
                  </div>

                  {incidentForm.addReminder && (
                    <>
                      <div className="form-field">
                        <label className="form-label">Fecha y hora del aviso</label>
                        <input
                          type="datetime-local"
                          className="input num"
                          value={incidentForm.reminderDueAt}
                          onChange={(e) =>
                            setIncidentForm({ ...incidentForm, reminderDueAt: e.target.value })
                          }
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Título del recordatorio</label>
                        <input
                          className="input"
                          placeholder="Ej: Volver a llamar por transferencia"
                          value={incidentForm.reminderTitle}
                          onChange={(e) =>
                            setIncidentForm({ ...incidentForm, reminderTitle: e.target.value })
                          }
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowIncidentModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingIncident}>
                  {savingIncident ? 'Guardando...' : 'Guardar incidencia'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar cobro manual */}
      {showPayModal && (
        <div className="modal-backdrop" onClick={() => setShowPayModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Registrar cobro manual</h3>
              <button type="button" className="btn-icon" onClick={() => setShowPayModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSavePayment}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Cliente *</label>
                    <select
                      className="select"
                      required
                      value={payForm.clientId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setPayForm({ ...payForm, clientId: cid });
                        setSelectedInvoiceIds([]);
                        loadClientInvoices(cid);
                      }}
                    >
                      <option value="">Seleccionar cliente...</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field full">
                    <label className="form-label">
                      Facturas a imputar{' '}
                      {payForm.clientId && !loadingInvoices
                        ? `(${clientOpenInvoices.length} pendiente${
                            clientOpenInvoices.length === 1 ? '' : 's'
                          })`
                        : ''}
                    </label>
                    {(() => {
                      const numAmt = Number(payForm.amount || 0);
                      const { allocations, totalAssigned, remainingAmount } = computeAllocations(
                        clientOpenInvoices,
                        selectedInvoiceIds,
                        numAmt
                      );
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={!payForm.clientId || loadingInvoices || clientOpenInvoices.length === 0}
                              onClick={() => setShowInvoiceDrawer(true)}
                            >
                              {!payForm.clientId
                                ? 'Primero seleccioná un cliente...'
                                : loadingInvoices
                                ? 'Cargando facturas...'
                                : clientOpenInvoices.length === 0
                                ? 'Sin facturas pendientes (pago a cuenta)'
                                : allocations.length > 0
                                ? `Editar facturas (${allocations.length} seleccionada${
                                    allocations.length === 1 ? '' : 's'
                                  })`
                                : 'Seleccionar facturas...'}
                            </button>
                            {allocations.length > 0 && (
                              <span
                                className="num"
                                style={{ fontSize: 12.5, color: 'var(--green)', fontWeight: 600 }}
                              >
                                Asignado: {formatMoney(totalAssigned)}
                                {numAmt > 0 && remainingAmount > 0
                                  ? ` · Sin asignar: ${formatMoney(remainingAmount)}`
                                  : ''}
                              </span>
                            )}
                          </div>
                          {allocations.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {allocations.map((a) => (
                                <span
                                  key={a.saleId}
                                  className={`badge ${a.partial ? 'badge-amber' : 'badge-green'} num`}
                                >
                                  {a.number}: {formatMoney(a.applied)}
                                  {a.partial ? ' (parcial)' : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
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
                  <div className="form-field">
                    <label className="form-label">Nº de referencia / recibo</label>
                    <input
                      className="input"
                      placeholder="Ej: Transferencia Brou #1234"
                      value={payForm.reference}
                      onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Notas / Concepto</label>
                    <input
                      className="input"
                      placeholder="Ej: Cobro manual a cuenta..."
                      value={payForm.notes}
                      onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPayModal(false)}
                >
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

      {/* Modal: Cargar factura manual */}
      {showInvoiceModal && (
        <div className="modal-backdrop" onClick={() => setShowInvoiceModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Cargar factura manual</h3>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowInvoiceModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveManualInvoice}>
              <div className="modal-body">
                {invoiceError && (
                  <div className="banner banner-red" style={{ marginBottom: 12, padding: '8px 12px' }}>
                    {invoiceError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Cliente *</label>
                    <select
                      className="select"
                      required
                      value={invoiceForm.clientId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        const cli = clients.find((c) => c._id === cid);
                        setInvoiceForm({
                          ...invoiceForm,
                          clientId: cid,
                          dueDate: offsetDateOnly(Number(cli?.paymentTermsDays || 30)),
                        });
                      }}
                    >
                      <option value="">Seleccionar cliente...</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} {c.taxId ? `(${c.taxId})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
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
                      onChange={(e) =>
                        setInvoiceForm({ ...invoiceForm, issueDate: e.target.value })
                      }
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
                      placeholder="Ej: Factura pendiente en cuenta corriente"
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
                  onClick={() => setShowInvoiceModal(false)}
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
      {editTarget && (
        <div className="modal-backdrop" onClick={() => setEditTarget(null)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Editar nota / incidencia</h3>
              <button type="button" className="btn-icon" onClick={() => setEditTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="form-field">
                  <label className="form-label">Resumen *</label>
                  <input
                    className="input"
                    required
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Observaciones / resultado</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={editOutcome}
                    onChange={(e) => setEditOutcome(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditTarget(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingEdit || !editSummary.trim()}
                >
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <InvoiceAllocationDrawer
        open={showInvoiceDrawer}
        clientName={clients.find((c) => c._id === payForm.clientId)?.name}
        invoices={clientOpenInvoices}
        paymentAmount={Number(payForm.amount || 0)}
        selectedIds={selectedInvoiceIds}
        onApply={(ids, suggestedAmount) => {
          setSelectedInvoiceIds(ids);
          if (suggestedAmount && !payForm.amount) {
            setPayForm((prev) => ({ ...prev, amount: String(suggestedAmount) }));
          }
        }}
        onClose={() => setShowInvoiceDrawer(false)}
      />
    </div>
  );
}

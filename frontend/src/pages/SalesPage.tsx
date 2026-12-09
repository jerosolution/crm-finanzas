import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, X, ShieldAlert, ShieldCheck, Check, Bell, Search } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SalesAgendaPanel } from '../components/SalesAgendaPanel';

const DELIVERY_LABELS: Record<string, string> = {
  anticipada: 'Anticipada',
  contra_entrega: 'Contra entrega',
};

const CONDITION_LABELS: Record<string, string> = {
  cuenta_corriente: 'Cuenta corriente',
  contado: 'Contado',
};

const METHOD_LABELS: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  cheque: 'Cheque',
  tarjeta: 'Tarjeta',
  cuenta_corriente: 'Cuenta corriente',
};

export function SalesPage() {
  const { canManageFinance } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedClient = searchParams.get('cliente') || '';

  const [sales, setSales] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [mainTab, setMainTab] = useState<'ventas' | 'agenda'>('ventas');
  const [urgentReminders, setUrgentReminders] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(Boolean(preselectedClient));

  const [clientId, setClientId] = useState(preselectedClient);
  const [items, setItems] = useState([{ description: '', quantity: 1, unitPrice: 0 }]);
  const [deliveryType, setDeliveryType] = useState('contra_entrega');
  const [deliverySchedule, setDeliverySchedule] = useState('');
  const [paymentCondition, setPaymentCondition] = useState('cuenta_corriente');
  const [paymentMethod, setPaymentMethod] = useState('transferencia');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [salesRes, clientsRes, remRes] = await Promise.all([
        apiRequest(`/api/sales${qs}`),
        apiRequest('/api/clients'),
        apiRequest('/api/activities/reminders?status=pendiente&department=ventas'),
      ]);
      setSales(salesRes.sales || []);
      setClients(clientsRes.clients || []);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      const urgent = (remRes.reminders || []).filter(
        (r: any) => new Date(r.dueAt) <= endOfToday
      ).length;
      setUrgentReminders(urgent);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const selectedClient = clients.find((c) => c._id === clientId);
  const saleTotal = items.reduce(
    (acc, it) => acc + Math.max(1, Number(it.quantity || 1)) * Math.max(0, Number(it.unitPrice || 0)),
    0
  );

  // Validación en vivo mientras el vendedor arma el pedido
  const projectedDebt = selectedClient ? selectedClient.credit.totalDebt + saleTotal : 0;
  const exceedsLimit =
    selectedClient &&
    selectedClient.credit.override !== 'habilitado' &&
    (selectedClient.credit.creditLimit <= 0 || projectedDebt > selectedClient.credit.creditLimit);
  const isBlocked = Boolean(selectedClient && (!selectedClient.credit.canSell || exceedsLimit));

  const updateItem = (index: number, field: string, value: any) => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)));
  };

  const handleSubmit = async (e: React.FormEvent, requestApproval = false) => {
    e.preventDefault();
    setErrorMsg('');
    if (!clientId) {
      setErrorMsg('Selecciona un cliente');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          clientId,
          items: items.map((it) => ({
            description: it.description || 'Producto / Servicio',
            quantity: Number(it.quantity || 1),
            unitPrice: Number(it.unitPrice || 0),
          })),
          deliveryType,
          deliverySchedule,
          paymentCondition,
          paymentMethod,
          notes,
          requestApproval,
        }),
      });
      setShowModal(false);
      setClientId('');
      setItems([{ description: '', quantity: 1, unitPrice: 0 }]);
      setDeliveryType('contra_entrega');
      setDeliverySchedule('');
      setPaymentCondition('cuenta_corriente');
      setPaymentMethod('transferencia');
      setNotes('');
      await load();
    } catch (err: any) {
      setErrorMsg(err.message || 'No se pudo registrar la venta');
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (saleId: string, action: 'approve' | 'reject') => {
    await apiRequest(`/api/sales/${saleId}/${action}`, {
      method: 'PATCH',
      body: JSON.stringify(action === 'reject' ? { reason: 'Rechazada por Finanzas' } : {}),
    });
    await load();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Ventas y seguimiento</h1>
          <p className="page-subtitle">
            Pedidos con control automático de límite de deuda y agenda de recordatorios por cliente.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${mainTab === 'ventas' ? 'active' : ''}`}
              onClick={() => setMainTab('ventas')}
            >
              Pedidos y ventas
            </button>
            <button
              type="button"
              className={`filter-pill ${mainTab === 'agenda' ? 'active' : ''}`}
              onClick={() => setMainTab('agenda')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Bell size={13} />
              Agenda y recordatorios
              {urgentReminders > 0 && (
                <span
                  className="num"
                  style={{
                    background: mainTab === 'agenda' ? 'rgba(255,255,255,0.22)' : 'var(--red-soft)',
                    color: mainTab === 'agenda' ? '#fff' : 'var(--red)',
                    padding: '1px 6px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  {urgentReminders}
                </span>
              )}
            </button>
          </div>
          {mainTab === 'ventas' && (
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              <Plus size={15} /> Nueva venta
            </button>
          )}
        </div>
      </div>

      {mainTab === 'agenda' ? (
        <SalesAgendaPanel clients={clients} onCountChange={setUrgentReminders} />
      ) : (
        <>
          <div className="toolbar">
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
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
          {[
            { value: '', label: 'Todas' },
            { value: 'aprobada', label: 'Aprobadas' },
            { value: 'pendiente_aprobacion', label: 'Esperando Finanzas' },
            { value: 'pagada', label: 'Pagadas' },
            { value: 'rechazada', label: 'Rechazadas' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`filter-pill ${statusFilter === opt.value ? 'active' : ''}`}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Cargando ventas...</div>
          ) : sales.length === 0 ? (
            <div className="empty-state">No hay ventas en esta vista.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Comprobante</th>
                  <th>Cliente</th>
                  <th>Entrega / Pago</th>
                  <th>Vendedor</th>
                  <th>Vencimiento</th>
                  <th>Estado</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Saldo</th>
                  {canManageFinance && <th className="text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {sales
                  .filter((s) => {
                    if (!clientSearch.trim()) return true;
                    const q = clientSearch.trim().toLowerCase();
                    return (
                      String(s.client?.name || '').toLowerCase().includes(q) ||
                      String(s.number || '').toLowerCase().includes(q)
                    );
                  })
                  .map((s) => {
                  const remaining = Math.max(0, s.total - (s.paidAmount || 0));
                  return (
                    <tr key={s._id}>
                      <td className="num" style={{ fontWeight: 600 }}>
                        {s.number}
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)', fontWeight: 400 }}>
                          {formatDate(s.issueDate)}
                        </div>
                      </td>
                      <td>
                        <Link
                          to={`/clientes/${s.client?._id}`}
                          style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}
                        >
                          {s.client?.name}
                        </Link>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <div style={{ fontWeight: 600 }}>
                          {DELIVERY_LABELS[s.deliveryType] || 'Contra entrega'}
                          {s.deliverySchedule ? ` · ${s.deliverySchedule}` : ''}
                        </div>
                        <div style={{ color: 'var(--ink-muted)' }}>
                          {CONDITION_LABELS[s.paymentCondition] || 'Cuenta corriente'} ·{' '}
                          {METHOD_LABELS[s.paymentMethod] || 'Transferencia'}
                        </div>
                      </td>
                      <td>{s.seller?.name || '—'}</td>
                      <td className="num">{formatDate(s.dueDate)}</td>
                      <td>
                        {s.status === 'aprobada' && (
                          <span className="badge badge-neutral">Aprobada</span>
                        )}
                        {s.status === 'pagada' && <span className="badge badge-green">Pagada</span>}
                        {s.status === 'pendiente_aprobacion' && (
                          <span className="badge badge-amber">Esperando Finanzas</span>
                        )}
                        {s.status === 'rechazada' && (
                          <span className="badge badge-red">Rechazada</span>
                        )}
                      </td>
                      <td className="text-right num" style={{ fontWeight: 600 }}>
                        {formatMoney(s.total)}
                      </td>
                      <td className="text-right num">
                        {s.status === 'rechazada' ? '—' : formatMoney(remaining)}
                      </td>
                      {canManageFinance && (
                        <td className="text-right">
                          {s.status === 'pendiente_aprobacion' ? (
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
                          ) : (
                            <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
        </>
      )}

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal" style={{ maxWidth: 660 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Cargar nueva venta</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => handleSubmit(e, isBlocked)}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {errorMsg && (
                  <div className="banner banner-red" style={{ marginBottom: 0 }}>
                    {errorMsg}
                  </div>
                )}

                <div className="form-field">
                  <label className="form-label">Cliente *</label>
                  <select
                    className="select"
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                  >
                    <option value="">Seleccionar cliente...</option>
                    {clients.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} —{' '}
                        {c.credit.status === 'bloqueado'
                          ? 'BLOQUEADO'
                          : `Disponible: ${formatMoney(c.credit.availableCredit)}`}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Panel en vivo de verificación de límite de deuda */}
                {selectedClient && (
                  <div
                    className={`banner ${isBlocked ? 'banner-red' : 'banner-green'}`}
                    style={{ marginBottom: 0, flexDirection: 'column', gap: 6 }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                      {isBlocked ? <ShieldAlert size={18} /> : <ShieldCheck size={18} />}
                      {isBlocked
                        ? 'Cliente bloqueado o supera su límite de deuda'
                        : 'Cliente habilitado para esta venta'}
                    </div>
                    <div
                      className="num"
                      style={{ display: 'flex', gap: 16, fontSize: 12.5, flexWrap: 'wrap' }}
                    >
                      <span>Deuda actual: {formatMoney(selectedClient.credit.totalDebt)}</span>
                      <span>Límite: {formatMoney(selectedClient.credit.creditLimit)}</span>
                      <span>
                        Deuda con esta venta: <strong>{formatMoney(projectedDebt)}</strong>
                      </span>
                      <span>
                        {paymentCondition === 'cuenta_corriente' ? (
                          <>
                            Plazo de Finanzas:{' '}
                            <strong>{selectedClient.paymentTermsDays ?? 30} días</strong> (vence el{' '}
                            {formatDate(
                              new Date(
                                Date.now() +
                                  Number(selectedClient.paymentTermsDays ?? 30) * 24 * 60 * 60 * 1000
                              )
                            )}
                            )
                          </>
                        ) : (
                          <>
                            Condición:{' '}
                            <strong>{CONDITION_LABELS[paymentCondition] || paymentCondition}</strong>{' '}
                            (vence hoy)
                          </>
                        )}
                      </span>
                    </div>
                    {selectedClient.credit.reasons.length > 0 && (
                      <div style={{ fontSize: 12 }}>
                        {selectedClient.credit.reasons.join(' · ')}
                      </div>
                    )}
                    {isBlocked && (
                      <div style={{ fontSize: 12, fontWeight: 600 }}>
                        No se puede aprobar directo. Puedes enviarla como solicitud pendiente para
                        que Finanzas decida si otorga excepción.
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <span className="form-label">Detalle de ítems</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setItems([...items, { description: '', quantity: 1, unitPrice: 0 }])
                      }
                    >
                      + Agregar fila
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {items.map((it, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 80px 130px 34px',
                          gap: 8,
                          alignItems: 'center',
                        }}
                      >
                        <input
                          className="input"
                          placeholder="Descripción del producto o servicio"
                          required
                          value={it.description}
                          onChange={(e) => updateItem(idx, 'description', e.target.value)}
                        />
                        <input
                          type="number"
                          min="1"
                          className="input num"
                          placeholder="Cant."
                          value={it.quantity}
                          onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                        />
                        <input
                          type="number"
                          min="0"
                          className="input num"
                          placeholder="Precio unit."
                          value={it.unitPrice}
                          onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn-icon"
                          disabled={items.length === 1}
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div
                    className="num"
                    style={{
                      textAlign: 'right',
                      marginTop: 10,
                      fontSize: 16,
                      fontWeight: 700,
                    }}
                  >
                    Total de la venta: {formatMoney(saleTotal)}
                  </div>
                </div>

                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                  <div className="form-field">
                    <label className="form-label">Tipo de entrega *</label>
                    <select
                      className="select"
                      value={deliveryType}
                      onChange={(e) => setDeliveryType(e.target.value)}
                    >
                      <option value="anticipada">Anticipada</option>
                      <option value="contra_entrega">Contra entrega</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Horario de entrega</label>
                    <input
                      className="input"
                      placeholder="Ej: 09:00 a 13:00 / Mañana 10:30"
                      value={deliverySchedule}
                      onChange={(e) => setDeliverySchedule(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Condición de pago *</label>
                    <select
                      className="select"
                      value={paymentCondition}
                      onChange={(e) => setPaymentCondition(e.target.value)}
                    >
                      <option value="cuenta_corriente">Cuenta corriente (plazo)</option>
                      <option value="contado">Contado</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Forma de pago *</label>
                    <select
                      className="select"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="transferencia">Transferencia</option>
                      <option value="efectivo">Efectivo</option>
                      <option value="cheque">Cheque</option>
                      <option value="tarjeta">Tarjeta</option>
                      <option value="cuenta_corriente">Cuenta corriente</option>
                    </select>
                  </div>
                </div>

                <div className="form-field">
                  <label className="form-label">Observaciones / nota para Finanzas</label>
                  <input
                    className="input"
                    placeholder="Ej: Acuerdo de entrega o compromiso de pago..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                {isBlocked ? (
                  <button type="submit" className="btn btn-amber" disabled={saving || saleTotal <= 0}>
                    {saving ? 'Enviando...' : 'Solicitar excepción a Finanzas'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving || saleTotal <= 0}
                  >
                    {saving ? 'Guardando...' : 'Confirmar venta'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

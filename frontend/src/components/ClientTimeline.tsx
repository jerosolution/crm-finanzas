import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Phone,
  MessageSquare,
  MapPin,
  Mail,
  FileText,
  Landmark,
  CalendarPlus,
  Pencil,
} from 'lucide-react';
import { apiRequest, formatDate, formatMoney, roleLabel } from '../api/client';
import { useAuth } from '../context/AuthContext';

const TYPE_META: Record<string, { label: string; tone: string }> = {
  llamada: { label: 'Llamada', tone: 'badge-green' },
  whatsapp: { label: 'WhatsApp', tone: 'badge-green' },
  visita: { label: 'Visita', tone: 'badge-green' },
  reunion: { label: 'Reunión', tone: 'badge-neutral' },
  email: { label: 'Email', tone: 'badge-neutral' },
  nota: { label: 'Nota', tone: 'badge-neutral' },
  cobranza: { label: 'Gestión de cobro', tone: 'badge-amber' },
  consulta_factura: { label: 'Duda de factura', tone: 'badge-amber' },
  promesa_pago: { label: 'Promesa de pago', tone: 'badge-amber' },
  pago_banco: { label: 'Pago informado · Banco', tone: 'badge-amber' },
  conciliacion: { label: 'Conciliación', tone: 'badge-green' },
  venta: { label: 'Venta', tone: 'badge-amber' },
  pago: { label: 'Cobro', tone: 'badge-green' },
  credito: { label: 'Crédito', tone: 'badge-amber' },
};

const MANUAL_EDITABLE_TYPES = new Set([
  'llamada',
  'whatsapp',
  'visita',
  'reunion',
  'email',
  'nota',
  'cobranza',
  'consulta_factura',
  'promesa_pago',
  'pago_banco',
]);

function offsetDateLocal(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T10:00`;
}

function offsetDateOnly(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateTime(value: string | Date) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;
}

function TypeIcon({ type }: { type: string }) {
  if (type === 'llamada') return <Phone size={12} />;
  if (type === 'whatsapp') return <MessageSquare size={12} />;
  if (type === 'visita') return <MapPin size={12} />;
  if (type === 'email') return <Mail size={12} />;
  if (
    type === 'pago' ||
    type === 'credito' ||
    type === 'cobranza' ||
    type === 'consulta_factura' ||
    type === 'promesa_pago' ||
    type === 'pago_banco' ||
    type === 'conciliacion'
  ) {
    return <Landmark size={12} />;
  }
  return <FileText size={12} />;
}

export function ClientTimeline({
  clientId,
  initialDepartment = 'ventas',
  onFinanceChanged,
}: {
  clientId: string;
  initialDepartment?: 'ventas' | 'finanzas';
  onFinanceChanged?: () => void;
}) {
  const { user, isAdmin, canManageFinance } = useAuth();
  const lockedDept: 'ventas' | 'finanzas' | null =
    user?.role === 'vendedor' ? 'ventas' : user?.role === 'finanzas' ? 'finanzas' : null;

  const [activeDept, setActiveDept] = useState<'ventas' | 'finanzas'>(
    lockedDept || initialDepartment
  );

  const [activities, setActivities] = useState<any[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [type, setType] = useState(activeDept === 'finanzas' ? 'cobranza' : 'llamada');
  const [summary, setSummary] = useState('');
  const [outcome, setOutcome] = useState('');

  // Promesa de pago
  const [promisedAmount, setPromisedAmount] = useState('');
  const [promisedDate, setPromisedDate] = useState(offsetDateOnly(2));

  // Pago informado · Verificar en banco
  const [reportedAmount, setReportedAmount] = useState('');
  const [estimatedDate, setEstimatedDate] = useState(offsetDateOnly(0));
  const [paymentMethod, setPaymentMethod] = useState('Transferencia');
  const [askReceipt, setAskReceipt] = useState(true);

  // Recordatorio / Aviso
  const [addReminder, setAddReminder] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remDueAt, setRemDueAt] = useState(offsetDateLocal(1));
  const [remPriority, setRemPriority] = useState<'normal' | 'alta'>('normal');
  const [saving, setSaving] = useState(false);

  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');

  // Edición de nota/gestión existente
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState('');
  const [editOutcome, setEditOutcome] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const canEditActivity = (a: any) => {
    if (!MANUAL_EDITABLE_TYPES.has(a.type)) return false;
    if (user?.role === 'admin') return true;
    if (user?.role === 'vendedor') return a.department === 'ventas';
    if (user?.role === 'finanzas') return a.department === 'finanzas';
    return false;
  };

  const handleSaveEdit = async (actId: string) => {
    if (!editSummary.trim()) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/activities/${actId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          summary: editSummary.trim(),
          outcome: editOutcome.trim(),
        }),
      });
      setEditingId(null);
      setEditSummary('');
      setEditOutcome('');
      await load();
    } finally {
      setSavingEdit(false);
    }
  };

  useEffect(() => {
    setType(activeDept === 'finanzas' ? 'cobranza' : 'llamada');
  }, [activeDept]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(
        `/api/activities/client/${clientId}?department=${activeDept}`
      );
      setActivities(res.activities || []);
      setReminders(res.reminders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [clientId, activeDept]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    setSaving(true);
    try {
      await apiRequest(`/api/activities/client/${clientId}`, {
        method: 'POST',
        body: JSON.stringify({
          type,
          summary,
          outcome,
          department: activeDept,
          promisedAmount: type === 'promesa_pago' ? Number(promisedAmount || 0) : undefined,
          promisedDate: type === 'promesa_pago' ? promisedDate : undefined,
          reportedAmount: type === 'pago_banco' ? Number(reportedAmount || 0) : undefined,
          estimatedDate: type === 'pago_banco' ? estimatedDate : undefined,
          paymentMethod: type === 'pago_banco' ? paymentMethod : undefined,
          askReceipt: type === 'pago_banco' ? askReceipt : undefined,
          reminder:
            addReminder && remTitle.trim() && remDueAt
              ? { title: remTitle.trim(), dueAt: remDueAt, priority: remPriority }
              : undefined,
        }),
      });
      setSummary('');
      setOutcome('');
      setPromisedAmount('');
      setReportedAmount('');
      setAddReminder(false);
      setRemTitle('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const completeReminder = async (remId: string) => {
    await apiRequest(`/api/activities/reminders/${remId}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({
        completionNote: 'Completado desde el historial',
        activityType: activeDept === 'finanzas' ? 'cobranza' : 'llamada',
      }),
    });
    await load();
  };

  const saveReschedule = async (remId: string) => {
    if (!rescheduleDate) return;
    await apiRequest(`/api/activities/reminders/${remId}/snooze`, {
      method: 'PATCH',
      body: JSON.stringify({ dueAt: rescheduleDate }),
    });
    setRescheduleId(null);
    setRescheduleDate('');
    await load();
  };

  const resolveBank = async (
    actId: string,
    resolution: 'confirmado' | 'con_diferencia' | 'no_encontrado',
    note?: string
  ) => {
    await apiRequest(`/api/activities/${actId}/resolve-bank`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution, note }),
    });
    await load();
    if (onFinanceChanged) onFinanceChanged();
  };

  const completePromise = async (actId: string) => {
    await apiRequest(`/api/activities/${actId}/complete-promise`, { method: 'PATCH' });
    await load();
  };

  const postponePromise = async (actId: string, days: number) => {
    await apiRequest(`/api/activities/${actId}/postpone-promise`, {
      method: 'PATCH',
      body: JSON.stringify({ days }),
    });
    await load();
  };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap' }}>
        <h2 className="card-title">
          {activeDept === 'finanzas'
            ? 'Gestión de Cobranzas y Acuerdos (Finanzas)'
            : 'Historial comercial (Ventas)'}
        </h2>
        {isAdmin && (
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${activeDept === 'ventas' ? 'active' : ''}`}
              onClick={() => setActiveDept('ventas')}
            >
              Ventas
            </button>
            <button
              type="button"
              className={`filter-pill ${activeDept === 'finanzas' ? 'active' : ''}`}
              onClick={() => setActiveDept('finanzas')}
            >
              Finanzas
            </button>
          </div>
        )}
      </div>

      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#fafbf9',
            border: '1px solid var(--border)',
            borderRadius: 7,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 195 }}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {activeDept === 'finanzas' ? (
                <>
                  <option value="cobranza">Gestión de cobro</option>
                  <option value="promesa_pago">Promesa de pago</option>
                  <option value="pago_banco">Pago informado · Banco</option>
                  <option value="consulta_factura">Duda de factura</option>
                  <option value="llamada">Llamada</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                </>
              ) : (
                <>
                  <option value="llamada">Llamada</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="visita">Visita</option>
                  <option value="reunion">Reunión</option>
                  <option value="email">Email</option>
                  <option value="nota">Nota interna</option>
                </>
              )}
            </select>
            <input
              className="input"
              style={{ flex: 1, minWidth: 180 }}
              placeholder={
                type === 'pago_banco'
                  ? 'Ej: Cliente dice que transfirió ayer sin enviar ticket...'
                  : type === 'promesa_pago'
                  ? 'Ej: Promete transferir saldo de factura vencida...'
                  : activeDept === 'finanzas'
                  ? 'Registrar contacto de cobro o consulta sobre factura...'
                  : '¿Qué hiciste o hablaste con este cliente?'
              }
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              required
            />
          </div>

          {type === 'promesa_pago' && (
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Monto prometido ($) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  className="input num"
                  value={promisedAmount}
                  onChange={(e) => setPromisedAmount(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Fecha de pago prometida *</label>
                <input
                  type="date"
                  required
                  className="input num"
                  value={promisedDate}
                  onChange={(e) => setPromisedDate(e.target.value)}
                />
              </div>
            </div>
          )}

          {type === 'pago_banco' && (
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Monto informado ($) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  className="input num"
                  value={reportedAmount}
                  onChange={(e) => setReportedAmount(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Fecha estimada *</label>
                <input
                  type="date"
                  required
                  className="input num"
                  value={estimatedDate}
                  onChange={(e) => setEstimatedDate(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Medio</label>
                <select
                  className="select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="Transferencia">Transferencia</option>
                  <option value="Depósito">Depósito</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--ink-secondary)',
                    cursor: 'pointer',
                    paddingBottom: 6,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={askReceipt}
                    onChange={(e) => setAskReceipt(e.target.checked)}
                  />
                  Pedir comprobante al cliente
                </label>
              </div>
            </div>
          )}

          <input
            className="input"
            placeholder="Observaciones o resultado (opcional)..."
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
          />

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--ink-secondary)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={addReminder}
                onChange={(e) => setAddReminder(e.target.checked)}
              />
              <Bell size={13} /> Avisar / Volver a llamar
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar en historial'}
            </button>
          </div>

          {addReminder && (
            <div className="form-grid" style={{ paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <div className="form-field full">
                <label className="form-label">¿Qué recordar? *</label>
                <input
                  className="input"
                  placeholder="Ej: Volver a llamar por confirmación de pago"
                  required={addReminder}
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                />
              </div>
              <div className="form-field full">
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setRemDueAt(offsetDateLocal(0))}
                  >
                    Hoy
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setRemDueAt(offsetDateLocal(1))}
                  >
                    Mañana
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setRemDueAt(offsetDateLocal(7))}
                  >
                    +7 días (Semana próxima)
                  </button>
                </div>
              </div>
              <div className="form-field">
                <label className="form-label">Fecha y hora *</label>
                <input
                  type="datetime-local"
                  className="input num"
                  required={addReminder}
                  value={remDueAt}
                  onChange={(e) => setRemDueAt(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Prioridad</label>
                <select
                  className="select"
                  value={remPriority}
                  onChange={(e) => setRemPriority(e.target.value as any)}
                >
                  <option value="normal">Normal</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
            </div>
          )}
        </form>

        {reminders.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: 'var(--green)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Avisos agendados ({reminders.length})
            </div>
            {reminders.map((r) => {
              const isLate = new Date(r.dueAt).getTime() < Date.now();
              return (
                <div
                  key={r._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 11px',
                    borderRadius: 6,
                    border: `1px solid ${isLate ? 'var(--red-border)' : 'var(--green-border)'}`,
                    background: isLate ? 'var(--red-soft)' : 'var(--green-soft)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{r.title}</div>
                    <div className="num" style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                      {isLate ? 'Atrasado · ' : ''}
                      {formatDateTime(r.dueAt)} · {r.assignedTo?.name || 'Equipo'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                    <div style={{ display: 'inline-flex', gap: 5 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => completeReminder(r._id)}
                        title="Marcar completado"
                      >
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setRescheduleId(rescheduleId === r._id ? null : r._id);
                          setRescheduleDate(new Date(r.dueAt).toISOString().slice(0, 16));
                        }}
                      >
                        <Clock size={12} /> Fecha
                      </button>
                    </div>
                    {rescheduleId === r._id && (
                      <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                        <input
                          type="datetime-local"
                          className="input num"
                          style={{ padding: '4px 6px', fontSize: 11.5, width: 165 }}
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => saveReschedule(r._id)}
                        >
                          OK
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {loading ? (
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Cargando historial...</div>
          ) : activities.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              Todavía no hay anotaciones de {activeDept === 'finanzas' ? 'Finanzas' : 'Ventas'} para
              este cliente.
            </div>
          ) : (
            activities.map((a) => {
              const meta = TYPE_META[a.type] || TYPE_META.nota;
              const isBrokenPromise =
                a.type === 'promesa_pago' &&
                a.promiseStatus !== 'cumplida' &&
                Boolean(a.promisedDate && new Date(a.promisedDate) < startOfToday);
              const isPendingBank = a.type === 'pago_banco' && a.bankStatus === 'pendiente_banco';

              return (
                <div
                  key={a._id}
                  className={isBrokenPromise ? 'glow-red' : isPendingBank ? 'glow-amber' : ''}
                  style={{
                    padding: '10px 12px',
                    border: `1px solid ${
                      isBrokenPromise
                        ? 'var(--red-border)'
                        : isPendingBank
                        ? 'var(--amber-border)'
                        : 'var(--border)'
                    }`,
                    borderRadius: 6,
                    background: isBrokenPromise
                      ? '#fff8f8'
                      : isPendingBank
                      ? '#fffdf6'
                      : '#ffffff',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginBottom: 4,
                    }}
                  >
                    <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                      <span className={`badge ${meta.tone}`}>
                        <TypeIcon type={a.type} /> {meta.label}
                      </span>
                      {isBrokenPromise && <span className="badge badge-red">Incumplida</span>}
                      {a.type === 'promesa_pago' && a.promiseStatus === 'cumplida' && (
                        <span className="badge badge-green">Cumplida</span>
                      )}
                      {isPendingBank && <span className="badge badge-amber">Pendiente de banco</span>}
                      {a.type === 'pago_banco' && a.bankStatus === 'confirmado' && (
                        <span className="badge badge-green">Encontrado y aplicado</span>
                      )}
                      {a.type === 'pago_banco' && a.bankStatus === 'con_diferencia' && (
                        <span className="badge badge-red">Con diferencia</span>
                      )}
                      {a.type === 'pago_banco' && a.bankStatus === 'no_encontrado' && (
                        <span className="badge badge-red">No encontrado</span>
                      )}
                    </div>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      {canEditActivity(a) && editingId !== a._id && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 7px', fontSize: 11 }}
                          onClick={() => {
                            setEditingId(a._id);
                            setEditSummary(a.summary || '');
                            setEditOutcome(a.outcome || '');
                          }}
                        >
                          <Pencil size={11} /> Editar
                        </button>
                      )}
                      <span className="num" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                        {formatDate(a.createdAt)}
                      </span>
                    </div>
                  </div>

                  {editingId === a._id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                      <input
                        className="input"
                        value={editSummary}
                        onChange={(e) => setEditSummary(e.target.value)}
                        placeholder="Resumen de la nota o gestión..."
                      />
                      <input
                        className="input"
                        value={editOutcome}
                        onChange={(e) => setEditOutcome(e.target.value)}
                        placeholder="Observaciones (opcional)..."
                      />
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingId(null);
                            setEditSummary('');
                            setEditOutcome('');
                          }}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={savingEdit || !editSummary.trim()}
                          onClick={() => handleSaveEdit(a._id)}
                        >
                          {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: 13, color: 'var(--ink)', fontWeight: 500 }}>
                        {a.summary}
                      </div>

                      {a.type === 'promesa_pago' && a.promisedAmount > 0 && (
                        <div className="num" style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>
                          Monto prometido: <strong>{formatMoney(a.promisedAmount)}</strong> · Fecha:{' '}
                          <strong>{formatDate(a.promisedDate)}</strong>
                        </div>
                      )}

                      {a.type === 'pago_banco' && a.reportedAmount > 0 && (
                        <div className="num" style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>
                          Informado: <strong>{formatMoney(a.reportedAmount)}</strong> · {a.paymentMethod}{' '}
                          · Est.: {formatDate(a.estimatedDate)}
                          {a.askReceipt ? ' · Pedir comprobante' : ''}
                        </div>
                      )}

                      {a.outcome && (
                        <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>
                          Obs.: <strong>{a.outcome}</strong>
                        </div>
                      )}
                    </>
                  )}

                  {canManageFinance && isPendingBank && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => resolveBank(a._id, 'confirmado')}
                      >
                        <Check size={12} /> Confirmar en banco
                      </button>
                      <button
                        type="button"
                        className="btn btn-amber btn-sm"
                        onClick={() =>
                          resolveBank(a._id, 'con_diferencia', 'Diferencia contra extracto')
                        }
                      >
                        Con diferencia
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() =>
                          resolveBank(a._id, 'no_encontrado', 'No encontrado · Pedir comprobante')
                        }
                      >
                        No encontrado
                      </button>
                    </div>
                  )}

                  {canManageFinance &&
                    a.type === 'promesa_pago' &&
                    a.promiseStatus !== 'cumplida' && (
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => completePromise(a._id)}
                        >
                          <Check size={12} /> Cumplida
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => postponePromise(a._id, 1)}
                        >
                          <Clock size={12} /> +1d
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => postponePromise(a._id, 7)}
                        >
                          <CalendarPlus size={12} /> +7d
                        </button>
                      </div>
                    )}

                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 5 }}>
                    {a.authorName} ({roleLabel(a.authorRole)})
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

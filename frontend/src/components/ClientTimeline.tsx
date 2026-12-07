import React, { useEffect, useState } from 'react';
import { Bell, Check, Clock, Phone, MessageSquare, MapPin, Mail, FileText, Landmark } from 'lucide-react';
import { apiRequest, formatDate, roleLabel } from '../api/client';

const TYPE_META: Record<string, { label: string; tone: string }> = {
  llamada: { label: 'Llamada', tone: 'badge-green' },
  whatsapp: { label: 'WhatsApp', tone: 'badge-green' },
  visita: { label: 'Visita', tone: 'badge-green' },
  reunion: { label: 'Reunión', tone: 'badge-neutral' },
  email: { label: 'Email', tone: 'badge-neutral' },
  nota: { label: 'Nota', tone: 'badge-neutral' },
  cobranza: { label: 'Gestión de cobro', tone: 'badge-amber' },
  consulta_factura: { label: 'Duda de factura', tone: 'badge-amber' },
  promesa_pago: { label: 'Promesa de pago', tone: 'badge-green' },
  venta: { label: 'Venta', tone: 'badge-amber' },
  pago: { label: 'Cobro', tone: 'badge-green' },
  credito: { label: 'Crédito', tone: 'badge-amber' },
};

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
  if (type === 'pago' || type === 'credito') return <Landmark size={12} />;
  return <FileText size={12} />;
}

export function ClientTimeline({
  clientId,
  defaultType = 'llamada',
  defaultCategory = 'todo',
}: {
  clientId: string;
  defaultType?: string;
  defaultCategory?: 'todo' | 'comercial' | 'financiero';
}) {
  const [activities, setActivities] = useState<any[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [category, setCategory] = useState<'todo' | 'comercial' | 'financiero'>(defaultCategory);
  const [loading, setLoading] = useState(true);

  const [type, setType] = useState(defaultType);
  const [summary, setSummary] = useState('');
  const [outcome, setOutcome] = useState('');
  const [addReminder, setAddReminder] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remDueAt, setRemDueAt] = useState('');
  const [remPriority, setRemPriority] = useState<'normal' | 'alta'>('normal');
  const [saving, setSaving] = useState(false);

  // Reprogramar recordatorio con fecha exacta
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const qs = category === 'todo' ? '' : `?category=${category}`;
      const res = await apiRequest(`/api/activities/client/${clientId}${qs}`);
      setActivities(res.activities || []);
      setReminders(res.reminders || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [clientId, category]);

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
          reminder:
            addReminder && remTitle.trim() && remDueAt
              ? { title: remTitle.trim(), dueAt: remDueAt, priority: remPriority }
              : undefined,
        }),
      });
      setSummary('');
      setOutcome('');
      setAddReminder(false);
      setRemTitle('');
      setRemDueAt('');
      setRemPriority('normal');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const completeReminder = async (remId: string) => {
    await apiRequest(`/api/activities/reminders/${remId}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ completionNote: 'Completado desde la ficha del cliente' }),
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

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap' }}>
        <h2 className="card-title">Historial de gestiones y recordatorios</h2>
        <div className="filter-pills">
          {[
            { id: 'todo', label: 'Todo' },
            { id: 'comercial', label: 'Comercial' },
            { id: 'financiero', label: 'Finanzas' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-pill ${category === f.id ? 'active' : ''}`}
              onClick={() => setCategory(f.id as any)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Formulario rápido de gestión + recordatorio opcional */}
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
              style={{ width: 165 }}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="llamada">Llamada</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="visita">Visita</option>
              <option value="reunion">Reunión</option>
              <option value="email">Email</option>
              <option value="cobranza">Gestión de cobro</option>
              <option value="consulta_factura">Duda de factura</option>
              <option value="promesa_pago">Promesa de pago</option>
              <option value="nota">Nota interna</option>
            </select>
            <input
              className="input"
              style={{ flex: 1, minWidth: 180 }}
              placeholder="¿Qué hiciste o hablaste con este cliente?"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              required
            />
          </div>

          <input
            className="input"
            placeholder="Resultado breve (opcional — ej: Pide cotización, Promesa de pago...)"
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
              <Bell size={13} /> Agendar próximo recordatorio
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Guardando...' : 'Guardar en historial'}
            </button>
          </div>

          {addReminder && (
            <div
              className="form-grid"
              style={{
                paddingTop: 10,
                borderTop: '1px solid var(--border)',
              }}
            >
              <div className="form-field full">
                <label className="form-label">¿Qué recordar? *</label>
                <input
                  className="input"
                  placeholder="Ej: Llamar para confirmar orden semanal"
                  required={addReminder}
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                />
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

        {/* Recordatorios pendientes de este cliente */}
        {reminders.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Recordatorios agendados ({reminders.length})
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
                        title="Elegir nueva fecha"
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

        {/* Línea de tiempo */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {loading ? (
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>Cargando historial...</div>
          ) : activities.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              Todavía no hay movimientos en este filtro.
            </div>
          ) : (
            activities.map((a) => {
              const meta = TYPE_META[a.type] || TYPE_META.nota;
              return (
                <div
                  key={a._id}
                  style={{
                    padding: '10px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    background: '#ffffff',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    <span className={`badge ${meta.tone}`}>
                      <TypeIcon type={a.type} /> {meta.label}
                    </span>
                    <span className="num" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                      {formatDate(a.createdAt)}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink)' }}>{a.summary}</div>
                  {a.outcome && (
                    <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>
                      Resultado: <strong>{a.outcome}</strong>
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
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

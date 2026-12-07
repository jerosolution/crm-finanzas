import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Check, Clock, Trash2, X, Search } from 'lucide-react';
import { apiRequest, formatMoney } from '../api/client';
import { CreditBadge } from './CreditBadge';

function formatDateTime(value: string | Date) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;
}

export function SalesAgendaPanel({
  clients,
  onCountChange,
}: {
  clients: any[];
  onCountChange?: (urgentCount: number) => void;
}) {
  const [reminders, setReminders] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pendiente' | 'completado'>('pendiente');
  const [clientSearch, setClientSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal nuevo recordatorio
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({
    clientId: '',
    title: '',
    dueAt: '',
    priority: 'normal',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  // Modal completar (guarda resultado en el historial del cliente)
  const [completeTarget, setCompleteTarget] = useState<any>(null);
  const [completionNote, setCompletionNote] = useState('');
  const [activityType, setActivityType] = useState('llamada');

  // Modal reprogramar fecha exacta
  const [snoozeTarget, setSnoozeTarget] = useState<any>(null);
  const [snoozeDate, setSnoozeDate] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(
        `/api/activities/reminders?status=${statusFilter}&department=ventas`
      );
      const list = res.reminders || [];
      setReminders(list);
      if (statusFilter === 'pendiente' && onCountChange) {
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);
        const urgent = list.filter((r: any) => new Date(r.dueAt) <= endOfToday).length;
        onCountChange(urgent);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/activities/reminders', {
        method: 'POST',
        body: JSON.stringify({ ...form, department: 'ventas' }),
      });
      setShowNew(false);
      setForm({ clientId: '', title: '', dueAt: '', priority: 'normal', notes: '' });
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    await apiRequest(`/api/activities/reminders/${completeTarget._id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ completionNote, activityType }),
    });
    setCompleteTarget(null);
    setCompletionNote('');
    await load();
  };

  const handleSnoozeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snoozeTarget || !snoozeDate) return;
    await apiRequest(`/api/activities/reminders/${snoozeTarget._id}/snooze`, {
      method: 'PATCH',
      body: JSON.stringify({ dueAt: snoozeDate }),
    });
    setSnoozeTarget(null);
    setSnoozeDate('');
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/activities/reminders/${id}`, { method: 'DELETE' });
    await load();
  };

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const filteredReminders = reminders.filter((r) => {
    if (!clientSearch.trim()) return true;
    const q = clientSearch.trim().toLowerCase();
    return (
      String(r.client?.name || '').toLowerCase().includes(q) ||
      String(r.title || '').toLowerCase().includes(q)
    );
  });

  const overdue = filteredReminders.filter((r) => new Date(r.dueAt) < startOfToday);
  const today = filteredReminders.filter(
    (r) => new Date(r.dueAt) >= startOfToday && new Date(r.dueAt) <= endOfToday
  );
  const upcoming = filteredReminders.filter((r) => new Date(r.dueAt) > endOfToday);

  const renderGroup = (title: string, items: any[], tone: 'red' | 'green' | 'neutral') => {
    if (items.length === 0) return null;
    const headerColor =
      tone === 'red' ? 'var(--red)' : tone === 'green' ? 'var(--green)' : 'var(--ink-secondary)';
    return (
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-header">
          <h3 className="card-title" style={{ color: headerColor }}>
            {title} ({items.length})
          </h3>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Recordatorio</th>
                <th>Cliente</th>
                <th>Estado de crédito</th>
                <th>Fecha / hora</th>
                <th className="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r._id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>
                      {r.title}{' '}
                      {r.priority === 'alta' && (
                        <span className="badge badge-red" style={{ marginLeft: 4 }}>
                          Alta
                        </span>
                      )}
                    </div>
                    {r.notes && (
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{r.notes}</div>
                    )}
                    {r.completionNote && (
                      <div style={{ fontSize: 12, color: 'var(--green)', marginTop: 2 }}>
                        Resultado: {r.completionNote}
                      </div>
                    )}
                  </td>
                  <td>
                    {r.client ? (
                      <>
                        <Link
                          to={`/clientes/${r.client._id}`}
                          style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}
                        >
                          {r.client.name}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          {r.client.contactName || ''} {r.client.phone ? `· ${r.client.phone}` : ''}
                        </div>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {r.client?.credit ? (
                      <div>
                        <CreditBadge status={r.client.credit.status} />
                        <div className="num" style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                          Disp.: {formatMoney(r.client.credit.availableCredit)}
                        </div>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="num">{formatDateTime(r.dueAt)}</td>
                  <td className="text-right">
                    {statusFilter === 'pendiente' ? (
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setCompleteTarget(r);
                            setCompletionNote('');
                            setActivityType('llamada');
                          }}
                        >
                          <Check size={13} /> Completar
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSnoozeTarget(r);
                            setSnoozeDate(new Date(r.dueAt).toISOString().slice(0, 16));
                          }}
                          title="Elegir nueva fecha y hora"
                        >
                          <Clock size={13} /> Reprogramar
                        </button>
                        <button
                          className="btn-icon"
                          onClick={() => handleDelete(r._id)}
                          title="Eliminar"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ) : (
                      <span className="badge badge-green">Completado</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="toolbar">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 320 }}>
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
              className={`filter-pill ${statusFilter === 'pendiente' ? 'active' : ''}`}
              onClick={() => setStatusFilter('pendiente')}
            >
              Pendientes
            </button>
            <button
              type="button"
              className={`filter-pill ${statusFilter === 'completado' ? 'active' : ''}`}
              onClick={() => setStatusFilter('completado')}
            >
              Completados
            </button>
          </div>
        </div>

        <button className="btn btn-primary" onClick={() => setShowNew(true)}>
          <Plus size={15} /> Nuevo recordatorio
        </button>
      </div>

      {loading ? (
        <div className="card">
          <div className="empty-state">Cargando agenda...</div>
        </div>
      ) : filteredReminders.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            No se encontraron recordatorios {statusFilter === 'pendiente' ? 'pendientes' : 'completados'}.
          </div>
        </div>
      ) : statusFilter === 'pendiente' ? (
        <>
          {renderGroup('Atrasados', overdue, 'red')}
          {renderGroup('Para hoy', today, 'green')}
          {renderGroup('Próximos días', upcoming, 'neutral')}
        </>
      ) : (
        renderGroup('Historial de recordatorios completados', filteredReminders, 'green')
      )}

      {showNew && (
        <div className="modal-backdrop" onClick={() => setShowNew(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Agendar recordatorio</h3>
              <button className="btn-icon" onClick={() => setShowNew(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Cliente *</label>
                    <select
                      className="select"
                      required
                      value={form.clientId}
                      onChange={(e) => setForm({ ...form, clientId: e.target.value })}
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
                    <label className="form-label">¿Qué tienes que recordar? *</label>
                    <input
                      className="input"
                      required
                      placeholder="Ej: Llamar para confirmar pedido de la semana"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Fecha y hora *</label>
                    <input
                      type="datetime-local"
                      className="input num"
                      required
                      value={form.dueAt}
                      onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Prioridad</label>
                    <select
                      className="select"
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    >
                      <option value="normal">Normal</option>
                      <option value="alta">Alta</option>
                    </select>
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Notas adicionales</label>
                    <input
                      className="input"
                      placeholder="Ej: Preguntar por saldo vencido antes de cotizar"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowNew(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Agendando...' : 'Agendar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {completeTarget && (
        <div className="modal-backdrop" onClick={() => setCompleteTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Completar recordatorio</h3>
              <button className="btn-icon" onClick={() => setCompleteTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCompleteSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13 }}>
                  <strong>{completeTarget.title}</strong> — {completeTarget.client?.name}
                </div>
                <div className="form-field">
                  <label className="form-label">Tipo de gestión realizada</label>
                  <select
                    className="select"
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                  >
                    <option value="llamada">Llamada</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="visita">Visita</option>
                    <option value="reunion">Reunión</option>
                    <option value="email">Email</option>
                    <option value="nota">Nota</option>
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Resultado (se guardará en el historial del cliente)</label>
                  <input
                    className="input"
                    placeholder="Ej: Hablamos y confirmó pedido para el viernes"
                    value={completionNote}
                    onChange={(e) => setCompletionNote(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCompleteTarget(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Marcar completado
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {snoozeTarget && (
        <div className="modal-backdrop" onClick={() => setSnoozeTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Reprogramar recordatorio</h3>
              <button className="btn-icon" onClick={() => setSnoozeTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSnoozeSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13 }}>
                  <strong>{snoozeTarget.title}</strong> — {snoozeTarget.client?.name}
                </div>
                <div className="form-field">
                  <label className="form-label">Nueva fecha y hora *</label>
                  <input
                    type="datetime-local"
                    required
                    className="input num"
                    value={snoozeDate}
                    onChange={(e) => setSnoozeDate(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSnoozeTarget(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Guardar nueva fecha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

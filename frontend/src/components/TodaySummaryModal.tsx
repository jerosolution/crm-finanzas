import { useNavigate } from 'react-router-dom';
import { X, Check, Clock, CalendarPlus, Landmark, ArrowRight, AlertTriangle } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { playConfirmTone } from '../utils/sound';

export interface TodaySummaryData {
  todayReminders: any[];
  brokenPromises: any[];
  pendingBankPayments: any[];
  nearLimitClients: any[];
  totalCount: number;
  hasCritical: boolean;
}

export function TodaySummaryModal({
  open,
  data,
  soundEnabled,
  onClose,
  onRefresh,
}: {
  open: boolean;
  data: TodaySummaryData | null;
  soundEnabled: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  const navigate = useNavigate();

  if (!open || !data) return null;

  const afterAction = async () => {
    if (soundEnabled) playConfirmTone();
    await onRefresh();
  };

  const completeReminder = async (id: string) => {
    await apiRequest(`/api/activities/reminders/${id}/complete`, {
      method: 'PATCH',
      body: JSON.stringify({ completionNote: 'Completado desde Resumen de Hoy' }),
    });
    await afterAction();
  };

  const postponeReminder = async (id: string, days: number) => {
    await apiRequest(`/api/activities/reminders/${id}/snooze`, {
      method: 'PATCH',
      body: JSON.stringify({ days }),
    });
    await afterAction();
  };

  const completePromise = async (id: string) => {
    await apiRequest(`/api/activities/${id}/complete-promise`, { method: 'PATCH' });
    await afterAction();
  };

  const postponePromise = async (id: string, days: number) => {
    await apiRequest(`/api/activities/${id}/postpone-promise`, {
      method: 'PATCH',
      body: JSON.stringify({ days }),
    });
    await afterAction();
  };

  const confirmBank = async (id: string) => {
    await apiRequest(`/api/activities/${id}/resolve-bank`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution: 'confirmado' }),
    });
    await afterAction();
  };

  const goClient = (clientId?: string) => {
    if (!clientId) return;
    onClose();
    navigate(`/clientes/${clientId}`);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="modal-title">Resumen de Hoy — Telsoft Agenda</h3>
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
              {data.totalCount > 0
                ? `Tienes ${data.totalCount} punto(s) prioritario(s) para gestionar hoy.`
                : 'Todo al día. Sin alertas críticas ni tareas vencidas.'}
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {data.totalCount === 0 && (
            <div className="banner banner-green" style={{ marginBottom: 0 }}>
              No hay promesas incumplidas, pagos por verificar en banco ni avisos atrasados.
            </div>
          )}

          {data.brokenPromises.length > 0 && (
            <div className="card glow-red">
              <div className="card-header" style={{ background: 'var(--red-soft)' }}>
                <span className="card-title" style={{ color: 'var(--red)' }}>
                  Promesas de pago incumplidas ({data.brokenPromises.length})
                </span>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.brokenPromises.map((ev: any) => (
                  <div
                    key={ev._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      border: '1px solid var(--red-border)',
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {ev.client?.name || 'Cliente'}{' '}
                        <span className="badge badge-red">Incumplida</span>
                      </div>
                      <div style={{ fontSize: 13 }}>{ev.summary}</div>
                      <div className="num" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        Prometido: <strong>{formatMoney(ev.promisedAmount)}</strong> · Fecha:{' '}
                        {formatDate(ev.promisedDate)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-primary btn-sm" onClick={() => completePromise(ev._id)}>
                        <Check size={12} /> Marcar cumplido
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => postponePromise(ev._id, 1)}>
                        <Clock size={12} /> +1 día
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => postponePromise(ev._id, 7)}>
                        <CalendarPlus size={12} /> +7 días
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => goClient(ev.client?._id)}>
                        Ficha <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.pendingBankPayments.length > 0 && (
            <div className="card glow-amber">
              <div className="card-header" style={{ background: 'var(--amber-soft)' }}>
                <span className="card-title" style={{ color: 'var(--amber)' }}>
                  Pagos informados · Pendientes de banco ({data.pendingBankPayments.length})
                </span>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.pendingBankPayments.map((ev: any) => (
                  <div
                    key={ev._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      border: '1px solid var(--amber-border)',
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {ev.client?.name || 'Cliente'}{' '}
                        <span className="badge badge-amber">Pendiente de banco</span>
                      </div>
                      <div style={{ fontSize: 13 }}>{ev.summary}</div>
                      <div className="num" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        Informado: <strong>{formatMoney(ev.reportedAmount)}</strong> ·{' '}
                        {ev.paymentMethod || 'Transferencia'} · Est.: {formatDate(ev.estimatedDate)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-primary btn-sm" onClick={() => confirmBank(ev._id)}>
                        <Landmark size={12} /> Confirmar pago en banco
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => goClient(ev.client?._id)}>
                        Ficha <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.todayReminders.length > 0 && (
            <div className="card glow-green">
              <div className="card-header" style={{ background: 'var(--green-soft)' }}>
                <span className="card-title" style={{ color: 'var(--green)' }}>
                  Avisos y recordatorios para hoy / atrasados ({data.todayReminders.length})
                </span>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.todayReminders.map((r: any) => (
                  <div
                    key={r._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: '10px 12px',
                      border: '1px solid var(--green-border)',
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{r.client?.name || 'Cliente'}</div>
                      <div style={{ fontSize: 13 }}>{r.title}</div>
                      <div className="num" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        Programado: {formatDate(r.dueAt)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-primary btn-sm" onClick={() => completeReminder(r._id)}>
                        <Check size={12} /> Marcar cumplido
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => postponeReminder(r._id, 1)}>
                        <Clock size={12} /> +1 día
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => postponeReminder(r._id, 7)}>
                        <CalendarPlus size={12} /> +7 días
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => goClient(r.client?._id)}>
                        Ficha <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.nearLimitClients.length > 0 && (
            <div className="card">
              <div className="card-header">
                <span className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={15} style={{ color: 'var(--amber)' }} />
                  Clientes al 90% o más de su límite ({data.nearLimitClients.length})
                </span>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.nearLimitClients.map((c: any) => (
                  <div
                    key={c._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '9px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{c.name}</div>
                      <div className="num" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                        Deuda: <strong>{formatMoney(c.credit.totalDebt)}</strong> / Límite:{' '}
                        {formatMoney(c.creditLimit)} ({c.credit.utilizationPct}%)
                      </div>
                    </div>
                    <button className="btn btn-secondary btn-sm" onClick={() => goClient(c._id)}>
                      Ir a la ficha <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

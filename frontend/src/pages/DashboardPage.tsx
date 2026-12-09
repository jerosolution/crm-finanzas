import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, X } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreditBadge, CreditBar } from '../components/CreditBadge';

export function DashboardPage() {
  const { user, canManageFinance } = useAuth();
  const isFinanceRole = user?.role === 'finanzas';
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/finance/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDecision = async (saleId: string, action: 'approve' | 'reject') => {
    setBusyId(saleId);
    try {
      await apiRequest(`/api/sales/${saleId}/${action}`, {
        method: 'PATCH',
        body: JSON.stringify(action === 'reject' ? { reason: 'Rechazada desde resumen' } : {}),
      });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !data) {
    return <div className="empty-state">Cargando información...</div>;
  }

  const { kpis, dueSchedule, pendingSales, riskClients } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Resumen operativo</h1>
          <p className="page-subtitle">
            Estado de cartera, vencimientos próximos y situación crediticia de clientes.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to="/clientes" className="btn btn-secondary">
            Ver clientes
          </Link>
          {isFinanceRole ? (
            <Link to="/incidencias" className="btn btn-primary">
              Incidencias y cobros
            </Link>
          ) : (
            <Link to="/ventas" className="btn btn-primary">
              Nueva venta
            </Link>
          )}
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Total por cobrar</div>
          <div className="kpi-value num">{formatMoney(kpis.totalReceivable)}</div>
          <div className="kpi-meta">{kpis.totalClientsCount} clientes activos</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Deuda vencida (en mora)</div>
          <div className={`kpi-value num ${kpis.totalOverdue > 0 ? 'red' : 'green'}`}>
            {formatMoney(kpis.totalOverdue)}
          </div>
          <div className="kpi-meta">{kpis.blockedClientsCount} cliente(s) bloqueado(s)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Vence en próximos 7 días</div>
          <div className={`kpi-value num ${kpis.totalUpcoming7d > 0 ? 'amber' : ''}`}>
            {formatMoney(kpis.totalUpcoming7d)}
          </div>
          <div className="kpi-meta">{kpis.alertClientsCount} cliente(s) en alerta</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Solicitudes de excepción</div>
          <div className={`kpi-value num ${kpis.pendingApprovals > 0 ? 'amber' : 'green'}`}>
            {kpis.pendingApprovals}
          </div>
          <div className="kpi-meta">{kpis.okClientsCount} cliente(s) habilitado(s)</div>
        </div>
      </div>

      {pendingSales.length > 0 && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="card-header">
            <h2 className="card-title">
              Ventas esperando aprobación de Finanzas ({pendingSales.length})
            </h2>
            <Link to="/finanzas" className="btn btn-secondary btn-sm">
              Ir a Finanzas <ArrowRight size={13} />
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Comprobante</th>
                  <th>Cliente</th>
                  <th>Vendedor</th>
                  <th>Motivo del bloqueo</th>
                  <th className="text-right">Monto</th>
                  {canManageFinance && <th className="text-right">Decisión</th>}
                </tr>
              </thead>
              <tbody>
                {pendingSales.map((s: any) => (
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
                            disabled={busyId === s._id}
                            onClick={() => handleDecision(s._id, 'approve')}
                          >
                            <Check size={13} /> Aprobar
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            disabled={busyId === s._id}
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
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 18 }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Próximos vencimientos y mora</h2>
            <Link to="/finanzas" className="btn btn-secondary btn-sm">
              Ver todos
            </Link>
          </div>
          <div className="table-wrap">
            {dueSchedule.length === 0 ? (
              <div className="empty-state">No hay saldos pendientes de cobro.</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Comp.</th>
                    <th>Vencimiento</th>
                    <th>Estado</th>
                    <th className="text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {dueSchedule.slice(0, 6).map((item: any) => (
                    <tr key={item._id}>
                      <td>
                        <Link
                          to={`/clientes/${item.client?._id}`}
                          style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}
                        >
                          {item.client?.name}
                        </Link>
                      </td>
                      <td className="num">{item.number}</td>
                      <td className="num">{formatDate(item.dueDate)}</td>
                      <td>
                        {item.dueStatus === 'vencido' && (
                          <span className="badge badge-red">
                            Vencido ({Math.abs(item.daysDiff)}d)
                          </span>
                        )}
                        {item.dueStatus === 'por_vencer' && (
                          <span className="badge badge-amber">
                            Vence en {item.daysDiff}d
                          </span>
                        )}
                        {item.dueStatus === 'vigente' && (
                          <span className="badge badge-green">Vigente</span>
                        )}
                      </td>
                      <td className="text-right num" style={{ fontWeight: 600 }}>
                        {formatMoney(item.remaining)}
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
            <h2 className="card-title">Clientes bloqueados o en alerta</h2>
            <Link to="/clientes" className="btn btn-secondary btn-sm">
              Cartera
            </Link>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {riskClients.length === 0 ? (
              <div className="empty-state">Todos los clientes están al día.</div>
            ) : (
              riskClients.map((c: any) => (
                <Link
                  key={c._id}
                  to={`/clientes/${c._id}`}
                  style={{
                    display: 'block',
                    padding: '11px 13px',
                    border: '1px solid var(--border)',
                    borderRadius: 7,
                    textDecoration: 'none',
                    color: 'inherit',
                    background: '#fafbf9',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{c.name}</span>
                    <CreditBadge status={c.credit.status} />
                  </div>
                  <div
                    className="num"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      color: 'var(--ink-secondary)',
                      marginTop: 6,
                    }}
                  >
                    <span>Deuda: {formatMoney(c.credit.totalDebt)}</span>
                    <span>Límite: {formatMoney(c.credit.creditLimit)}</span>
                  </div>
                  <CreditBar pct={c.credit.utilizationPct} status={c.credit.status} />
                  {c.credit.reasons?.[0] && (
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 6 }}>
                      {c.credit.reasons[0]}
                    </div>
                  )}
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

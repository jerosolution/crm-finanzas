import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Landmark, Search, ArrowRight } from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';

export function ReconciliationPage() {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'pendientes_banco' | 'pagos' | 'comprobantes' | 'cuentas'>(
    'pendientes_banco'
  );
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/finance/reconciliation');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resolveBank = async (
    id: string,
    resolution: 'confirmado' | 'con_diferencia' | 'no_encontrado',
    note?: string
  ) => {
    await apiRequest(`/api/activities/${id}/resolve-bank`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution, note }),
    });
    await load();
  };

  const updatePaymentRec = async (id: string, reconciled: string, reconcileNote?: string) => {
    await apiRequest(`/api/finance/reconciliation/payment/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ reconciled, reconcileNote }),
    });
    await load();
  };

  const updateSaleRec = async (id: string, reconciled: string, reconcileNote?: string) => {
    await apiRequest(`/api/finance/reconciliation/sale/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ reconciled, reconcileNote }),
    });
    await load();
  };

  if (loading || !data) {
    return <div className="empty-state">Cargando conciliación bancaria...</div>;
  }

  const q = search.trim().toLowerCase();
  const match = (s?: string) => !q || String(s || '').toLowerCase().includes(q);

  const bankEvents = (data.bankEvents || []).filter(
    (e: any) => match(e.client?.name) || match(e.summary)
  );
  const pendingBankCount = bankEvents.filter((e: any) => e.bankStatus === 'pendiente_banco').length;
  const payments = (data.payments || []).filter(
    (p: any) => match(p.client?.name) || match(p.reference)
  );
  const sales = (data.sales || []).filter(
    (s: any) => match(s.client?.name) || match(s.number)
  );
  const clients = (data.clients || []).filter((c: any) => match(c.name));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Conciliación bancaria y de cuentas</h1>
          <p className="page-subtitle">
            Control de pagos informados sin comprobante, extractos bancarios y saldos conciliados
            por cliente.
          </p>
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${tab === 'pendientes_banco' ? 'active' : ''}`}
              onClick={() => setTab('pendientes_banco')}
            >
              Verificar en banco ({pendingBankCount} pend.)
            </button>
            <button
              type="button"
              className={`filter-pill ${tab === 'pagos' ? 'active' : ''}`}
              onClick={() => setTab('pagos')}
            >
              Pagos ({payments.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${tab === 'comprobantes' ? 'active' : ''}`}
              onClick={() => setTab('comprobantes')}
            >
              Comprobantes ({sales.length})
            </button>
            <button
              type="button"
              className={`filter-pill ${tab === 'cuentas' ? 'active' : ''}`}
              onClick={() => setTab('cuentas')}
            >
              Saldos por cliente ({clients.length})
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          {tab === 'pendientes_banco' &&
            (bankEvents.length === 0 ? (
              <div className="empty-state">
                No hay pagos informados para verificar en banco. Puedes cargarlos desde la ficha de
                cualquier cliente usando "Pago informado · Verificar en banco".
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Detalle</th>
                    <th>Medio / Fecha est.</th>
                    <th>Estado</th>
                    <th className="text-right">Monto informado</th>
                    <th className="text-right">Resolución</th>
                  </tr>
                </thead>
                <tbody>
                  {bankEvents.map((ev: any) => {
                    const isPending = ev.bankStatus === 'pendiente_banco';
                    return (
                      <tr key={ev._id} className={isPending ? 'row-alert-amber' : ''}>
                        <td>
                          <Link
                            to={`/clientes/${ev.client?._id}`}
                            style={{ color: 'var(--ink)', fontWeight: 700, textDecoration: 'none' }}
                          >
                            {ev.client?.name}
                          </Link>
                        </td>
                        <td>
                          <div>{ev.summary}</div>
                          {ev.outcome && (
                            <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                              {ev.outcome}
                            </div>
                          )}
                        </td>
                        <td className="num">
                          <div>{ev.paymentMethod || 'Transferencia'}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                            {formatDate(ev.estimatedDate)}
                          </div>
                        </td>
                        <td>
                          {ev.bankStatus === 'pendiente_banco' && (
                            <span className="badge badge-amber">
                              <Landmark size={11} /> Pendiente de banco
                            </span>
                          )}
                          {ev.bankStatus === 'confirmado' && (
                            <span className="badge badge-green">Encontrado y aplicado</span>
                          )}
                          {ev.bankStatus === 'con_diferencia' && (
                            <span className="badge badge-red">Con diferencia</span>
                          )}
                          {ev.bankStatus === 'no_encontrado' && (
                            <span className="badge badge-red">No encontrado</span>
                          )}
                        </td>
                        <td className="text-right num" style={{ fontWeight: 700 }}>
                          {formatMoney(ev.reportedAmount)}
                        </td>
                        <td className="text-right">
                          {isPending ? (
                            <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => resolveBank(ev._id, 'confirmado')}
                              >
                                <Check size={12} /> Confirmar
                              </button>
                              <button
                                className="btn btn-amber btn-sm"
                                onClick={() =>
                                  resolveBank(
                                    ev._id,
                                    'con_diferencia',
                                    'Diferencia detectada contra extracto'
                                  )
                                }
                              >
                                Diferencia
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() =>
                                  resolveBank(
                                    ev._id,
                                    'no_encontrado',
                                    'No encontrado en banco · Pedir ticket'
                                  )
                                }
                              >
                                No encontrado
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Resuelto</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}

          {tab === 'pagos' && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th>Medio / Referencia</th>
                  <th className="text-right">Monto</th>
                  <th>Estado</th>
                  <th>Observación</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p: any) => (
                  <tr key={p._id}>
                    <td className="num">{formatDate(p.date)}</td>
                    <td style={{ fontWeight: 600 }}>{p.client?.name}</td>
                    <td>
                      {p.method} {p.reference ? `· ${p.reference}` : ''}
                    </td>
                    <td className="text-right num" style={{ fontWeight: 700, color: 'var(--green)' }}>
                      {formatMoney(p.amount)}
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
                        value={p.reconciled || 'pendiente'}
                        onChange={(e) => updatePaymentRec(p._id, e.target.value)}
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="conciliado">Conciliado</option>
                        <option value="con_diferencia">Con diferencia</option>
                      </select>
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                      {p.reconcileNote || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'comprobantes' && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Comp.</th>
                  <th>Cliente</th>
                  <th>Emisión</th>
                  <th className="text-right">Total</th>
                  <th>Estado</th>
                  <th>Observación</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s: any) => (
                  <tr key={s._id}>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {s.number}
                    </td>
                    <td style={{ fontWeight: 600 }}>{s.client?.name}</td>
                    <td className="num">{formatDate(s.issueDate)}</td>
                    <td className="text-right num">{formatMoney(s.total)}</td>
                    <td>
                      <select
                        className="select"
                        style={{ width: 145, padding: '4px 8px', fontSize: 12 }}
                        value={s.reconciled || 'pendiente'}
                        onChange={(e) => updateSaleRec(s._id, e.target.value)}
                      >
                        <option value="pendiente">Pendiente</option>
                        <option value="conciliado">Conciliado</option>
                        <option value="con_diferencia">Con diferencia</option>
                      </select>
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                      {s.reconcileNote || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tab === 'cuentas' && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th>Última conciliación</th>
                  <th className="text-right">Saldo en sistema</th>
                  <th className="text-right">Saldo conciliado</th>
                  <th className="text-right">Diferencia</th>
                  <th className="text-right">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c: any) => {
                  const diff =
                    c.reconciledBalance !== null && c.reconciledBalance !== undefined
                      ? c.credit.totalDebt - c.reconciledBalance
                      : null;
                  return (
                    <tr
                      key={c._id}
                      className={c.reconciliationStatus === 'con_diferencia' ? 'row-alert-red' : ''}
                    >
                      <td style={{ fontWeight: 600 }}>{c.name}</td>
                      <td>
                        {c.reconciliationStatus === 'conciliado' && (
                          <span className="badge badge-green">Conciliado</span>
                        )}
                        {(!c.reconciliationStatus || c.reconciliationStatus === 'pendiente') && (
                          <span className="badge badge-neutral">Pendiente</span>
                        )}
                        {c.reconciliationStatus === 'con_diferencia' && (
                          <span className="badge badge-red">Con diferencia</span>
                        )}
                      </td>
                      <td className="num">{formatDate(c.lastReconciledAt)}</td>
                      <td className="text-right num">{formatMoney(c.credit.totalDebt)}</td>
                      <td className="text-right num">
                        {c.reconciledBalance !== null && c.reconciledBalance !== undefined
                          ? formatMoney(c.reconciledBalance)
                          : '—'}
                      </td>
                      <td
                        className="text-right num"
                        style={{
                          fontWeight: diff && diff !== 0 ? 700 : 400,
                          color: diff && diff !== 0 ? 'var(--red)' : 'var(--green)',
                        }}
                      >
                        {diff !== null ? formatMoney(diff) : '—'}
                      </td>
                      <td className="text-right">
                        <Link to={`/clientes/${c._id}`} className="btn btn-secondary btn-sm">
                          Conciliar <ArrowRight size={13} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

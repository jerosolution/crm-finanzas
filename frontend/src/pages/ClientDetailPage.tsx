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
  Download,
  Printer,
  X,
} from 'lucide-react';
import { apiRequest, formatDate, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreditBar } from '../components/CreditBadge';
import { ClientTimeline } from '../components/ClientTimeline';
import {
  InvoiceAllocationDrawer,
  computeAllocations,
} from '../components/InvoiceAllocationDrawer';

export function ClientDetailPage() {
  const { id } = useParams();
  const { user, canManageFinance } = useAuth();
  const isFinanceRole = user?.role === 'finanzas';
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'incidencias' | 'ventas' | 'estado_cuenta' | 'pagos' | 'conciliacion'>(
    isFinanceRole ? 'incidencias' : 'ventas'
  );
  // Filtros de Estado de cuenta
  const [stmtDateField, setStmtDateField] = useState<'issueDate' | 'dueDate'>('issueDate');
  const [stmtFrom, setStmtFrom] = useState('');
  const [stmtTo, setStmtTo] = useState('');
  const [stmtStatus, setStmtStatus] = useState<
    'todas' | 'pendientes' | 'vencidas' | 'pagadas' | 'pendiente_aprobacion' | 'rechazadas'
  >('todas');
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
  const [showInvoiceDrawer, setShowInvoiceDrawer] = useState(false);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [payForm, setPayForm] = useState({
    amount: '',
    method: 'transferencia',
    reference: '',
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
    const numAmount = Number(payForm.amount || 0);
    if (!numAmount || numAmount <= 0) return;
    setSavingPay(true);
    try {
      const currentOpenSales = (data?.sales || []).filter(
        (s: any) => s.status === 'aprobada' && s.total > (s.paidAmount || 0)
      );
      const { allocations } = computeAllocations(currentOpenSales, selectedInvoiceIds, numAmount);
      await apiRequest('/api/finance/payments', {
        method: 'POST',
        body: JSON.stringify({
          clientId: id,
          allocations:
            allocations.length > 0
              ? allocations.map((a) => ({ saleId: a.saleId, amount: a.applied }))
              : undefined,
          amount: numAmount,
          method: payForm.method,
          reference: payForm.reference,
          notes: payForm.notes,
        }),
      });
      setShowPay(false);
      setShowInvoiceDrawer(false);
      setSelectedInvoiceIds([]);
      setPayForm({ amount: '', method: 'transferencia', reference: '', notes: '' });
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

  // Estado de cuenta filtrado por fecha y estado de factura
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const toDateKey = (val: any) => {
    if (!val) return '';
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };

  const statementRowsBase = [...sales]
    .sort((a: any, b: any) => {
      const da = new Date(a[stmtDateField] || a.issueDate).getTime();
      const db = new Date(b[stmtDateField] || b.issueDate).getTime();
      return da - db;
    })
    .filter((s: any) => {
      const dateKey = toDateKey(s[stmtDateField] || s.issueDate);
      if (stmtFrom && dateKey < stmtFrom) return false;
      if (stmtTo && dateKey > stmtTo) return false;
      const rem = s.status === 'rechazada' ? 0 : Math.max(0, s.total - (s.paidAmount || 0));
      const overdue = s.status === 'aprobada' && rem > 0 && new Date(s.dueDate) < todayStart;
      if (stmtStatus === 'pendientes') return s.status === 'aprobada' && rem > 0;
      if (stmtStatus === 'vencidas') return overdue;
      if (stmtStatus === 'pagadas') return s.status === 'pagada' || (s.status === 'aprobada' && rem === 0);
      if (stmtStatus === 'pendiente_aprobacion') return s.status === 'pendiente_aprobacion';
      if (stmtStatus === 'rechazadas') return s.status === 'rechazada';
      return true;
    });

  let runningAcc = 0;
  const statementRows = statementRowsBase.map((s: any) => {
    const paid = s.status === 'rechazada' ? 0 : Number(s.paidAmount || 0);
    const total = s.status === 'rechazada' ? 0 : Number(s.total || 0);
    const remaining = Math.max(0, total - paid);
    const isOverdue = s.status === 'aprobada' && remaining > 0 && new Date(s.dueDate) < todayStart;
    if (s.status !== 'rechazada') {
      runningAcc += remaining;
    }
    const statusLabel =
      s.status === 'pagada'
        ? 'Pagada'
        : isOverdue
        ? 'Vencida'
        : s.status === 'aprobada'
        ? 'Pendiente'
        : s.status === 'pendiente_aprobacion'
        ? 'Esperando Finanzas'
        : 'Rechazada';
    return { ...s, paid, remaining, isOverdue, statusLabel, runningBalance: runningAcc };
  });

  const stmtTotals = statementRows.reduce(
    (acc, r) => {
      if (r.status === 'rechazada') return acc;
      acc.billed += Number(r.total || 0);
      acc.paid += r.paid;
      acc.pending += r.remaining;
      if (r.isOverdue) acc.overdue += r.remaining;
      return acc;
    },
    { billed: 0, paid: 0, pending: 0, overdue: 0 }
  );

  const handleExportStatementCsv = () => {
    const header = ['Comprobante', 'Emision', 'Vencimiento', 'Estado', 'Total', 'Pagado', 'Saldo', 'Saldo Acumulado'];
    const lines = [
      header.join(';'),
      ...statementRows.map((r) =>
        [
          r.number,
          formatDate(r.issueDate),
          formatDate(r.dueDate),
          r.statusLabel,
          r.status === 'rechazada' ? 0 : r.total,
          r.paid,
          r.remaining,
          r.runningBalance,
        ].join(';')
      ),
      ['TOTALES', '', '', '', stmtTotals.billed, stmtTotals.paid, stmtTotals.pending, stmtTotals.pending].join(';'),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `estado-cuenta-${String(client.name || 'cliente').replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintStatement = () => {
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) return;
    const esc = (v: any) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const periodLabel =
      stmtFrom || stmtTo
        ? `${stmtDateField === 'dueDate' ? 'Vencimiento' : 'Emisión'}: ${stmtFrom || 'Inicio'} a ${stmtTo || 'Hoy'}`
        : 'Período completo';
    const rowsHtml = statementRows
      .map(
        (r) => `<tr>
          <td>${esc(r.number)}</td>
          <td>${esc(formatDate(r.issueDate))}</td>
          <td>${esc(formatDate(r.dueDate))}</td>
          <td>${esc(r.statusLabel)}</td>
          <td style="text-align:right">${esc(formatMoney(r.total))}</td>
          <td style="text-align:right">${esc(formatMoney(r.paid))}</td>
          <td style="text-align:right;font-weight:600">${esc(formatMoney(r.remaining))}</td>
          <td style="text-align:right">${esc(formatMoney(r.runningBalance))}</td>
        </tr>`
      )
      .join('');
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Estado de cuenta - ${esc(
      client.name
    )}</title><style>
      body{font-family:Arial,sans-serif;color:#1e293b;padding:24px;font-size:13px;}
      h1{font-size:20px;margin:0 0 4px;color:#1b5e20;}
      .meta{color:#475569;margin-bottom:16px;font-size:12px;}
      .kpis{display:flex;gap:12px;margin-bottom:16px;}
      .kpi{border:1px solid #cbd5e1;border-radius:6px;padding:8px 12px;flex:1;}
      .kpi .l{font-size:11px;color:#64748b;}
      .kpi .v{font-size:16px;font-weight:700;margin-top:2px;}
      table{width:100%;border-collapse:collapse;margin-top:8px;}
      th,td{border-bottom:1px solid #e2e8f0;padding:7px 8px;text-align:left;}
      th{background:#f1f5f9;font-size:11px;text-transform:uppercase;}
      tfoot td{font-weight:700;border-top:2px solid #94a3b8;background:#f8fafc;}
    </style></head><body>
      <h1>Estado de cuenta — ${esc(client.name)}</h1>
      <div class="meta">${client.taxId ? `ID/CUIT: ${esc(client.taxId)} · ` : ''}${esc(periodLabel)} · Estado: ${esc(
      stmtStatus
    )} · Emitido: ${esc(formatDate(new Date()))}</div>
      <div class="kpis">
        <div class="kpi"><div class="l">Facturado</div><div class="v">${esc(formatMoney(stmtTotals.billed))}</div></div>
        <div class="kpi"><div class="l">Cobrado</div><div class="v">${esc(formatMoney(stmtTotals.paid))}</div></div>
        <div class="kpi"><div class="l">Saldo pendiente</div><div class="v">${esc(formatMoney(stmtTotals.pending))}</div></div>
        <div class="kpi"><div class="l">Vencido</div><div class="v" style="color:${
          stmtTotals.overdue > 0 ? '#b91c1c' : '#1b5e20'
        }">${esc(formatMoney(stmtTotals.overdue))}</div></div>
      </div>
      <table>
        <thead><tr><th>Comp.</th><th>Emisión</th><th>Vencimiento</th><th>Estado</th><th style="text-align:right">Total</th><th style="text-align:right">Pagado</th><th style="text-align:right">Saldo</th><th style="text-align:right">Saldo acum.</th></tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center;color:#64748b">Sin comprobantes en este filtro</td></tr>'}</tbody>
        <tfoot><tr><td colspan="4">TOTALES</td><td style="text-align:right">${esc(
          formatMoney(stmtTotals.billed)
        )}</td><td style="text-align:right">${esc(formatMoney(stmtTotals.paid))}</td><td style="text-align:right">${esc(
      formatMoney(stmtTotals.pending)
    )}</td><td style="text-align:right">${esc(formatMoney(stmtTotals.pending))}</td></tr></tfoot>
      </table>
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    w.document.close();
  };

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
                className={`filter-pill ${tab === 'estado_cuenta' ? 'active' : ''}`}
                onClick={() => setTab('estado_cuenta')}
              >
                Estado de cuenta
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
            ) : tab === 'estado_cuenta' ? (
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                    gap: 10,
                    alignItems: 'end',
                  }}
                >
                  <div className="form-field">
                    <label className="form-label">Filtrar fecha por</label>
                    <select
                      className="select"
                      value={stmtDateField}
                      onChange={(e) => setStmtDateField(e.target.value as 'issueDate' | 'dueDate')}
                    >
                      <option value="issueDate">Fecha de emisión</option>
                      <option value="dueDate">Fecha de vencimiento</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Desde</label>
                    <input
                      type="date"
                      className="input num"
                      value={stmtFrom}
                      onChange={(e) => setStmtFrom(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Hasta</label>
                    <input
                      type="date"
                      className="input num"
                      value={stmtTo}
                      onChange={(e) => setStmtTo(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Estado de factura</label>
                    <select
                      className="select"
                      value={stmtStatus}
                      onChange={(e) => setStmtStatus(e.target.value as any)}
                    >
                      <option value="todas">Todas</option>
                      <option value="pendientes">Pendientes de cobro</option>
                      <option value="vencidas">Vencidas</option>
                      <option value="pagadas">Pagadas</option>
                      <option value="pendiente_aprobacion">Esperando Finanzas</option>
                      <option value="rechazadas">Rechazadas</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setStmtFrom('');
                      setStmtTo('');
                      setStmtStatus('todas');
                      setStmtDateField('issueDate');
                    }}
                  >
                    Limpiar filtros
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleExportStatementCsv}
                    >
                      <Download size={14} /> Exportar CSV
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handlePrintStatement}
                    >
                      <Printer size={14} /> Imprimir / PDF
                    </button>
                  </div>
                </div>

                <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                  <div className="kpi-card">
                    <div className="kpi-label">Facturado</div>
                    <div className="kpi-value num">{formatMoney(stmtTotals.billed)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Cobrado</div>
                    <div className="kpi-value num green">{formatMoney(stmtTotals.paid)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Saldo pendiente</div>
                    <div className="kpi-value num">{formatMoney(stmtTotals.pending)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Vencido</div>
                    <div className={`kpi-value num ${stmtTotals.overdue > 0 ? 'red' : 'green'}`}>
                      {formatMoney(stmtTotals.overdue)}
                    </div>
                  </div>
                </div>

                {statementRows.length === 0 ? (
                  <div className="empty-state">
                    No hay facturas para los filtros de fecha y estado seleccionados.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Comp.</th>
                          <th>Emisión</th>
                          <th>Vencimiento</th>
                          <th>Estado</th>
                          <th className="text-right">Total</th>
                          <th className="text-right">Pagado</th>
                          <th className="text-right">Saldo</th>
                          <th className="text-right">Saldo acum.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statementRows.map((r: any) => (
                          <tr key={r._id}>
                            <td className="num" style={{ fontWeight: 600 }}>
                              {r.number}
                            </td>
                            <td className="num">{formatDate(r.issueDate)}</td>
                            <td className="num">{formatDate(r.dueDate)}</td>
                            <td>
                              {r.status === 'pagada' ? (
                                <span className="badge badge-green">Pagada</span>
                              ) : r.isOverdue ? (
                                <span className="badge badge-red">Vencida</span>
                              ) : r.status === 'aprobada' ? (
                                <span className="badge badge-neutral">Pendiente</span>
                              ) : r.status === 'pendiente_aprobacion' ? (
                                <span className="badge badge-amber">Esperando Finanzas</span>
                              ) : (
                                <span className="badge badge-red">Rechazada</span>
                              )}
                            </td>
                            <td className="text-right num">{formatMoney(r.total)}</td>
                            <td className="text-right num" style={{ color: 'var(--green)' }}>
                              {r.status === 'rechazada' ? '—' : formatMoney(r.paid)}
                            </td>
                            <td
                              className="text-right num"
                              style={{
                                fontWeight: 600,
                                color: r.isOverdue ? 'var(--red)' : 'var(--ink)',
                              }}
                            >
                              {r.status === 'rechazada' ? '—' : formatMoney(r.remaining)}
                            </td>
                            <td className="text-right num" style={{ fontWeight: 600 }}>
                              {formatMoney(r.runningBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: 'var(--surface-subtle)', fontWeight: 700 }}>
                          <td colSpan={4}>TOTALES ({statementRows.length} comprobantes)</td>
                          <td className="text-right num">{formatMoney(stmtTotals.billed)}</td>
                          <td className="text-right num" style={{ color: 'var(--green)' }}>
                            {formatMoney(stmtTotals.paid)}
                          </td>
                          <td className="text-right num">{formatMoney(stmtTotals.pending)}</td>
                          <td className="text-right num">{formatMoney(stmtTotals.pending)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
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
                      Facturas a imputar ({openSales.length} pendiente
                      {openSales.length === 1 ? '' : 's'})
                    </label>
                    {(() => {
                      const numAmt = Number(payForm.amount || 0);
                      const { allocations, totalAssigned, remainingAmount } = computeAllocations(
                        openSales,
                        selectedInvoiceIds,
                        numAmt
                      );
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={openSales.length === 0}
                              onClick={() => setShowInvoiceDrawer(true)}
                            >
                              {allocations.length > 0
                                ? `Editar facturas (${allocations.length} seleccionada${
                                    allocations.length === 1 ? '' : 's'
                                  })`
                                : openSales.length > 0
                                ? 'Seleccionar facturas...'
                                : 'Sin facturas pendientes (pago a cuenta)'}
                            </button>
                            {allocations.length > 0 && (
                              <span className="num" style={{ fontSize: 12.5, color: 'var(--green)', fontWeight: 600 }}>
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
      <InvoiceAllocationDrawer
        open={showInvoiceDrawer}
        clientName={client.name}
        invoices={openSales}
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

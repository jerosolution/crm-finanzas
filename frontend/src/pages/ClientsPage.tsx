import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import { apiRequest, formatMoney } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreditBadge, CreditBar } from '../components/CreditBadge';

export function ClientsPage() {
  const { canManageFinance } = useAuth();
  const [clients, setClients] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    name: '',
    taxId: '',
    contactName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    category: 'Mayorista',
    creditLimit: '500000',
    paymentTermsDays: '30',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadClients = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter === 'inactivos') {
        params.set('active', 'false');
      } else if (statusFilter) {
        params.set('status', statusFilter);
      }
      const res = await apiRequest(`/api/clients?${params.toString()}`);
      setClients(res.clients || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadClients();
    }, 180);
    return () => clearTimeout(timer);
  }, [statusFilter, search]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadClients();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await apiRequest('/api/clients', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          creditLimit: Number(form.creditLimit || 0),
          paymentTermsDays: Number(form.paymentTermsDays || 30),
        }),
      });
      setShowModal(false);
      setForm({
        name: '',
        taxId: '',
        contactName: '',
        email: '',
        phone: '',
        address: '',
        city: '',
        category: 'Mayorista',
        creditLimit: '500000',
        paymentTermsDays: '30',
      });
      await loadClients();
    } catch (err: any) {
      setFormError(err.message || 'No se pudo crear el cliente');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Clientes</h1>
          <p className="page-subtitle">
            Consulta rápida de ficha comercial, límite de deuda y habilitación para vender.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={15} /> Nuevo cliente
        </button>
      </div>

      <div className="toolbar">
        <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 8, flex: '1 1 280px', maxWidth: 420 }}>
          <div style={{ position: 'relative', flex: 1 }}>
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
              placeholder="Buscar por empresa, CUIT, contacto o ciudad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-secondary">
            Buscar
          </button>
        </form>

        <div className="filter-pills">
          {[
            { value: '', label: 'Todos' },
            { value: 'habilitado', label: 'Habilitados' },
            { value: 'alerta', label: 'En alerta' },
            { value: 'bloqueado', label: 'Bloqueados' },
            ...(canManageFinance ? [{ value: 'inactivos', label: 'Inactivos' }] : []),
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
            <div className="empty-state">Cargando clientes...</div>
          ) : clients.length === 0 ? (
            <div className="empty-state">No se encontraron clientes con esos filtros.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente / Rubro</th>
                  <th>Contacto</th>
                  <th>Estado de venta</th>
                  <th>Uso de límite de deuda</th>
                  <th className="text-right">Crédito disponible</th>
                  <th className="text-right">Vencido</th>
                  <th className="text-right">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <Link
                        to={`/clientes/${c._id}`}
                        style={{ color: 'var(--ink)', fontWeight: 600, textDecoration: 'none' }}
                      >
                        {c.name}
                      </Link>
                      {c.active === false && (
                        <span className="badge badge-red" style={{ marginLeft: 8 }}>
                          Inactivo
                        </span>
                      )}
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {c.category} {c.city ? `· ${c.city}` : ''} {c.taxId ? `· ${c.taxId}` : ''}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{c.contactName || '—'}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {c.phone || c.email || '—'}
                      </div>
                    </td>
                    <td>
                      <CreditBadge status={c.credit.status} />
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                        {c.credit.canSell ? 'Puede vender' : 'No puede vender'}
                      </div>
                    </td>
                    <td style={{ minWidth: 190 }}>
                      <div
                        className="num"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{formatMoney(c.credit.totalDebt)}</span>
                        <span style={{ color: 'var(--ink-muted)' }}>
                          / {formatMoney(c.credit.creditLimit)}
                        </span>
                      </div>
                      <CreditBar pct={c.credit.utilizationPct} status={c.credit.status} />
                    </td>
                    <td className="text-right num" style={{ fontWeight: 600, color: 'var(--green)' }}>
                      {formatMoney(c.credit.availableCredit)}
                    </td>
                    <td
                      className="text-right num"
                      style={{
                        fontWeight: c.credit.overdueAmount > 0 ? 700 : 500,
                        color: c.credit.overdueAmount > 0 ? 'var(--red)' : 'var(--ink-muted)',
                      }}
                    >
                      {c.credit.overdueAmount > 0 ? formatMoney(c.credit.overdueAmount) : '—'}
                    </td>
                    <td className="text-right">
                      <Link to={`/clientes/${c._id}`} className="btn btn-secondary btn-sm">
                        Abrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Registrar nuevo cliente</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                {formError && (
                  <div className="banner banner-red" style={{ padding: '10px 12px' }}>
                    {formError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Razón social o nombre *</label>
                    <input
                      className="input"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">CUIT / RFC / RUT</label>
                    <input
                      className="input"
                      value={form.taxId}
                      onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Rubro / Categoría</label>
                    <input
                      className="input"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Contacto principal</label>
                    <input
                      className="input"
                      value={form.contactName}
                      onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Teléfono</label>
                    <input
                      className="input"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Correo electrónico</label>
                    <input
                      type="email"
                      className="input"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Ciudad</label>
                    <input
                      className="input"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Dirección</label>
                    <input
                      className="input"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </div>

                  {canManageFinance ? (
                    <>
                      <div className="form-field">
                        <label className="form-label">Límite de deuda inicial ($)</label>
                        <input
                          type="number"
                          min="0"
                          className="input num"
                          value={form.creditLimit}
                          onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
                        />
                      </div>
                      <div className="form-field">
                        <label className="form-label">Plazo de pago (días)</label>
                        <input
                          type="number"
                          min="0"
                          className="input num"
                          value={form.paymentTermsDays}
                          onChange={(e) => setForm({ ...form, paymentTermsDays: e.target.value })}
                        />
                      </div>
                    </>
                  ) : (
                    <div
                      className="form-field full"
                      style={{
                        fontSize: 12,
                        color: 'var(--ink-secondary)',
                        background: 'var(--surface-subtle)',
                        padding: '10px 12px',
                        borderRadius: 6,
                      }}
                    >
                      Nota: Al crear el cliente desde Ventas, el límite de deuda iniciará en $0 hasta
                      que Finanzas le asigne cupo.
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

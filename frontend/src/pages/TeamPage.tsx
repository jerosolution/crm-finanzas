import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { apiRequest, roleLabel } from '../api/client';

export function TeamPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'vendedor' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/users');
      setUsers(res.users || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiRequest('/api/auth/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowModal(false);
      setForm({ name: '', email: '', password: '', role: 'vendedor' });
      await load();
    } catch (err: any) {
      setError(err.message || 'No se pudo crear el usuario');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: any) => {
    await apiRequest(`/api/auth/users/${u._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !u.active }),
    });
    await load();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Equipo y puestos</h1>
          <p className="page-subtitle">
            Administra los usuarios de Ventas, Finanzas y Gerencia con sus permisos.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={15} /> Nuevo integrante
        </button>
      </div>

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Cargando equipo...</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Puesto / Rol</th>
                  <th>Permisos</th>
                  <th>Estado</th>
                  <th className="text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id}>
                    <td style={{ fontWeight: 600 }}>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <span
                        className={`badge ${
                          u.role === 'admin'
                            ? 'badge-green'
                            : u.role === 'finanzas'
                            ? 'badge-amber'
                            : 'badge-neutral'
                        }`}
                      >
                        {roleLabel(u.role)}
                      </span>
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                      {u.role === 'admin' && 'Acceso total (Ventas, Finanzas y Equipo)'}
                      {u.role === 'finanzas' && 'Límites de deuda, vencimientos, cobros y aprobaciones'}
                      {u.role === 'vendedor' && 'Fichas de clientes, seguimiento y carga de ventas'}
                    </td>
                    <td>
                      <span className={`badge ${u.active ? 'badge-green' : 'badge-red'}`}>
                        {u.active ? 'Activo' : 'Desactivado'}
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => toggleActive(u)}
                      >
                        {u.active ? 'Desactivar' : 'Reactivar'}
                      </button>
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
              <h3 className="modal-title">Agregar integrante al equipo</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                {error && (
                  <div className="banner banner-red" style={{ padding: '10px 12px' }}>
                    {error}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Nombre completo *</label>
                    <input
                      className="input"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Correo *</label>
                    <input
                      type="email"
                      className="input"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Contraseña (mín. 6) *</label>
                    <input
                      type="password"
                      minLength={6}
                      className="input"
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Puesto *</label>
                    <select
                      className="select"
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                    >
                      <option value="vendedor">Vendedor (Clientes y Ventas)</option>
                      <option value="finanzas">Finanzas (Límites, Cobros y Aprobaciones)</option>
                      <option value="admin">Gerencia (Acceso total)</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Creando...' : 'Crear usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

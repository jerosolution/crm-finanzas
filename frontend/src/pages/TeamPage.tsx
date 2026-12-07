import React, { useEffect, useState } from 'react';
import { Plus, X, KeyRound } from 'lucide-react';
import { apiRequest, roleLabel } from '../api/client';

export function TeamPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'vendedor' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Editar puesto o contraseña
  const [editUser, setEditUser] = useState<any>(null);
  const [editForm, setEditForm] = useState({ name: '', role: 'vendedor', password: '' });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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

  const openEdit = (u: any) => {
    setEditUser(u);
    setEditForm({ name: u.name || '', role: u.role || 'vendedor', password: '' });
    setEditError('');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setEditError('');
    setSavingEdit(true);
    try {
      const payload: any = { name: editForm.name, role: editForm.role };
      if (editForm.password.trim()) {
        payload.password = editForm.password.trim();
      }
      await apiRequest(`/api/auth/users/${editUser._id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditUser(null);
      await load();
    } catch (err: any) {
      setEditError(err.message || 'No se pudo actualizar el usuario');
    } finally {
      setSavingEdit(false);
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
            Administra los usuarios de Ventas, Finanzas y Gerencia, sus permisos y contraseñas.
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
                  <th className="text-right">Acciones</th>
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
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => openEdit(u)}
                        >
                          <KeyRound size={12} /> Editar / Clave
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => toggleActive(u)}
                        >
                          {u.active ? 'Desactivar' : 'Reactivar'}
                        </button>
                      </div>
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
                    <label className="form-label">Contraseña (mín. 8) *</label>
                    <input
                      type="password"
                      minLength={8}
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

      {editUser && (
        <div className="modal-backdrop" onClick={() => setEditUser(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Editar usuario — {editUser.email}</h3>
              <button className="btn-icon" onClick={() => setEditUser(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleEditSubmit}>
              <div className="modal-body">
                {editError && (
                  <div className="banner banner-red" style={{ padding: '10px 12px' }}>
                    {editError}
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label className="form-label">Nombre completo</label>
                    <input
                      className="input"
                      required
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </div>
                  <div className="form-field full">
                    <label className="form-label">Puesto / Rol</label>
                    <select
                      className="select"
                      value={editForm.role}
                      onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    >
                      <option value="vendedor">Vendedor (Clientes y Ventas)</option>
                      <option value="finanzas">Finanzas (Límites, Cobros y Aprobaciones)</option>
                      <option value="admin">Gerencia (Acceso total)</option>
                    </select>
                  </div>
                  <div className="form-field full">
                    <label className="form-label">
                      Nueva contraseña (dejar vacío para no cambiar; mín. 8 caracteres)
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      className="input"
                      placeholder="••••••••"
                      value={editForm.password}
                      onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                    />
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                      Al cambiar la contraseña se cierran automáticamente todas las sesiones previas de este usuario.
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setEditUser(null)}>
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
    </div>
  );
}

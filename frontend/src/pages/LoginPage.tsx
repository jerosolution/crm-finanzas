import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'No se pudo iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-box">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <div className="brand-mark">CG</div>
          <div>
            <div className="brand-name" style={{ fontSize: 16 }}>
              CampoGestión
            </div>
            <div className="brand-sub">CRM Comercial y Control de Crédito</div>
          </div>
        </div>

        <h1 style={{ margin: '0 0 4px', fontSize: 19, fontWeight: 700 }}>Iniciar sesión</h1>
        <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--ink-secondary)' }}>
          Ingresa con tu correo y contraseña asignados por la empresa.
        </p>

        {error && (
          <div className="banner banner-red" style={{ padding: '10px 12px', marginBottom: 14 }}>
            <span style={{ fontSize: 13 }}>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-field">
            <label className="form-label">Correo electrónico</label>
            <input
              type="email"
              className="input"
              autoComplete="username"
              placeholder="usuario@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-field">
            <label className="form-label">Contraseña</label>
            <input
              type="password"
              className="input"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 4, padding: '10px 14px' }}
            disabled={loading}
          >
            {loading ? 'Ingresando...' : 'Entrar al sistema'}
          </button>
        </form>
      </div>
    </div>
  );
}

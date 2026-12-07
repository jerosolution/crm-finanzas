import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  Landmark,
  UserCog,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../api/client';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Resumen general',
  '/clientes': 'Clientes y estado de crédito',
  '/ventas': 'Ventas y pedidos',
  '/finanzas': 'Finanzas, vencimientos y límites',
  '/equipo': 'Equipo y puestos',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, isAdmin } = useAuth();
  const location = useLocation();

  const currentTitle = location.pathname.startsWith('/clientes/')
    ? 'Ficha del cliente'
    : PAGE_TITLES[location.pathname] || 'CampoGestión';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">CG</div>
          <div>
            <div className="brand-name">CampoGestión</div>
            <div className="brand-sub">Ventas &amp; Finanzas</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Operación</div>
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <LayoutDashboard size={17} />
            Resumen
          </NavLink>
          <NavLink
            to="/clientes"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Users size={17} />
            Clientes
          </NavLink>
          <NavLink
            to="/ventas"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <ShoppingBag size={17} />
            Ventas
          </NavLink>

          <div className="nav-section-label">Control financiero</div>
          <NavLink
            to="/finanzas"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Landmark size={17} />
            Finanzas y límites
          </NavLink>

          {isAdmin && (
            <>
              <div className="nav-section-label">Empresa</div>
              <NavLink
                to="/equipo"
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <UserCog size={17} />
                Equipo y puestos
              </NavLink>
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div>
              <div className="user-name">{user?.name}</div>
              <div className="user-role">{user ? roleLabel(user.role) : ''}</div>
            </div>
            <button
              className="btn-icon"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">{currentTitle}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="badge badge-green">
              Puesto: {user ? roleLabel(user.role) : ''}
            </span>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  PhoneCall,
  Landmark,
  Scale,
  UserCog,
  LogOut,
  Bell,
  Volume2,
  VolumeX,
  Sparkles,
  Sun,
  Download,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, roleLabel } from '../api/client';
import { TodaySummaryModal, type TodaySummaryData } from './TodaySummaryModal';
import {
  playAlertTone,
  playSoftChime,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from '../utils/sound';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Resumen general',
  '/clientes': 'Clientes y límites',
  '/ventas': 'Ventas y comprobantes',
  '/incidencias': 'Incidencias y llamadas',
  '/finanzas': 'Finanzas, vencimientos y personal',
  '/conciliacion': 'Conciliación bancaria y de cuentas',
  '/equipo': 'Equipo y puestos',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, isAdmin, canManageFinance } = useAuth();
  const location = useLocation();

  const [summary, setSummary] = useState<TodaySummaryData | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    () => localStorage.getItem('ta_sound') !== 'off'
  );
  const [testFlash, setTestFlash] = useState(false);
  const initializedRef = useRef(false);

  const loadSummary = async () => {
    try {
      const data = await apiRequest<TodaySummaryData>('/api/activities/today-summary');
      setSummary(data);
      if (!initializedRef.current) {
        initializedRef.current = true;
        if (data.totalCount > 0) {
          setSummaryOpen(true);
          if (localStorage.getItem('ta_sound') !== 'off') {
            try {
              if (data.hasCritical) playAlertTone();
              else playSoftChime();
            } catch {
              // autoplay bloqueado
            }
          }
        }
      }
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadSummary();
  }, [location.pathname]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    localStorage.setItem('ta_sound', next ? 'on' : 'off');
  };

  const handleTestSoundAndLight = async () => {
    setTestFlash(true);
    playAlertTone();
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted') {
      sendBrowserNotification(
        'Telsoft Agenda — Prueba de alerta',
        `Tienes ${summary?.totalCount || 0} alerta(s) activa(s) en tu agenda.`
      );
    }
    window.setTimeout(() => setTestFlash(false), 2600);
  };

  const handleExportJson = async () => {
    try {
      const data = await apiRequest('/api/finance/export-backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `telsoft-agenda-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert('No se pudo generar el respaldo JSON.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await apiRequest<{ clients: any[] }>('/api/clients');
      const headers = [
        'Razón Social',
        'CUIT/ID',
        'Contacto',
        'Teléfono',
        'Ciudad',
        'Límite de Deuda',
        'Deuda Actual',
        'Crédito Disponible',
        'Uso %',
        'Plazo (días)',
        'Estado Crédito',
        'Conciliación',
      ];
      const esc = (v: unknown) => {
        const s = String(v ?? '');
        return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const rows = (res.clients || []).map((c) =>
        [
          c.name,
          c.taxId,
          c.contactName,
          c.phone,
          c.city,
          c.creditLimit,
          c.credit?.totalDebt ?? 0,
          c.credit?.availableCredit ?? 0,
          `${c.credit?.utilizationPct ?? 0}%`,
          c.paymentTermsDays ?? 30,
          c.credit?.status ?? '',
          c.reconciliationStatus ?? 'pendiente',
        ]
          .map(esc)
          .join(',')
      );
      const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `telsoft-agenda-cartera-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert('No se pudo exportar el CSV.');
    }
  };

  const currentTitle = location.pathname.startsWith('/clientes/')
    ? 'Ficha del cliente'
    : PAGE_TITLES[location.pathname] || 'Telsoft Agenda';

  const totalAlerts = summary?.totalCount || 0;
  const glowClass = testFlash
    ? 'glow-amber'
    : summary?.hasCritical
    ? 'glow-red'
    : totalAlerts > 0
    ? 'glow-amber'
    : '';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">TA</div>
          <div>
            <div className="brand-name">Telsoft Agenda</div>
            <div className="brand-sub">
              {user?.role === 'finanzas' ? 'Cobranzas & Finanzas' : 'Ventas & Finanzas'}
            </div>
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
            Clientes y límites
          </NavLink>
          {user?.role !== 'finanzas' && (
            <NavLink
              to="/ventas"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <ShoppingBag size={17} />
              Ventas y comprobantes
            </NavLink>
          )}
          {canManageFinance && (
            <NavLink
              to="/incidencias"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <PhoneCall size={17} />
              Incidencias y llamadas
            </NavLink>
          )}

          <div className="nav-section-label">Control financiero</div>
          <NavLink
            to="/finanzas"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <Landmark size={17} />
            Finanzas y personal
          </NavLink>
          {canManageFinance && (
            <NavLink
              to="/conciliacion"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              <Scale size={17} />
              Conciliación bancaria
            </NavLink>
          )}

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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleSound}
              title={soundEnabled ? 'Silenciar alertas' : 'Activar alertas'}
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {soundEnabled ? 'Sonido' : 'Silenciado'}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleTestSoundAndLight}
            >
              <Sparkles size={14} /> Probar sonido y luz
            </button>

            <button
              type="button"
              className={`bell-btn ${glowClass}`}
              onClick={() => setSummaryOpen(true)}
              title="Alertas pendientes"
            >
              <Bell size={16} />
              {totalAlerts > 0 && <span className="bell-count num">{totalAlerts}</span>}
            </button>

            <button
              type="button"
              className={`btn btn-primary btn-sm ${glowClass}`}
              onClick={() => setSummaryOpen(true)}
            >
              <Sun size={14} /> Resumen de Hoy ({totalAlerts})
            </button>

            <span className="badge badge-green">
              {user ? roleLabel(user.role) : ''}
            </span>
          </div>
        </header>

        <main className="page-content">{children}</main>

        <footer className="bottom-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <CheckCircle2 size={14} style={{ color: 'var(--green)' }} />
            <span>Telsoft Agenda · Conectado a base de datos en tiempo real</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {canManageFinance && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJson}>
                <Download size={13} /> Respaldo JSON
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
              <FileSpreadsheet size={13} /> Exportar Excel (CSV)
            </button>
          </div>
        </footer>
      </div>

      <TodaySummaryModal
        open={summaryOpen}
        data={summary}
        soundEnabled={soundEnabled}
        onClose={() => setSummaryOpen(false)}
        onRefresh={loadSummary}
      />
    </div>
  );
}

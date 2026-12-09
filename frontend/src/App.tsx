import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsPage } from './pages/ClientsPage';
import { ClientDetailPage } from './pages/ClientDetailPage';
import { SalesPage } from './pages/SalesPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { FinancePage } from './pages/FinancePage';
import { ReconciliationPage } from './pages/ReconciliationPage';
import { TeamPage } from './pages/TeamPage';

function Protected({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

function AdminOnly({ children }: { children: React.ReactNode }) {
  const { user, isAdmin } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Layout>{children}</Layout>;
}

function FinanceOnly({ children }: { children: React.ReactNode }) {
  const { user, canManageFinance } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!canManageFinance) return <Navigate to="/" replace />;
  return <Layout>{children}</Layout>;
}

function SalesAllowed({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'finanzas') return <Navigate to="/incidencias" replace />;
  return <Layout>{children}</Layout>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <Protected>
                <DashboardPage />
              </Protected>
            }
          />
          <Route
            path="/clientes"
            element={
              <Protected>
                <ClientsPage />
              </Protected>
            }
          />
          <Route
            path="/clientes/:id"
            element={
              <Protected>
                <ClientDetailPage />
              </Protected>
            }
          />
          <Route
            path="/ventas"
            element={
              <SalesAllowed>
                <SalesPage />
              </SalesAllowed>
            }
          />
          <Route
            path="/incidencias"
            element={
              <FinanceOnly>
                <IncidentsPage />
              </FinanceOnly>
            }
          />
          <Route
            path="/finanzas"
            element={
              <Protected>
                <FinancePage />
              </Protected>
            }
          />
          <Route
            path="/conciliacion"
            element={
              <FinanceOnly>
                <ReconciliationPage />
              </FinanceOnly>
            }
          />
          <Route
            path="/equipo"
            element={
              <AdminOnly>
                <TeamPage />
              </AdminOnly>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

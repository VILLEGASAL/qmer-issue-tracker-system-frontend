import { Navigate, Route, Routes } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { Alert } from './components/ui/Alert.jsx';
import { EmptyState } from './components/ui/EmptyState.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ChangePasswordPage } from './pages/ChangePasswordPage.jsx';
import { AdminFacilitiesPage } from './pages/AdminFacilitiesPage.jsx';

function MilestonePlaceholder({ title, subtitle }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <Alert variant="info" title={title}>
        {subtitle}
      </Alert>
      <EmptyState
        title="Next milestone ready"
        description="Authentication and role guards are active. This view will be populated in the upcoming milestone."
      />
    </div>
  );
}

function HomeRedirect() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  if (user.must_change_password) {
    return <Navigate to="/change-password" replace />;
  }
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
}

export default function App() {
  return (
    <Routes>
      {/* Public Auth Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Forced or Voluntary Password Change */}
      <Route element={<ProtectedRoute allowMustChangePassword />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
      </Route>

      {/* Protected Application Routes */}
      <Route
        element={<ProtectedRoute allowedRoles={['facility', 'support', 'admin', 'super_admin']} />}
      >
        <Route element={<AppShell />}>
          <Route
            path="/submit"
            element={
              <MilestonePlaceholder
                title="Facility Issue Submission Portal"
                subtitle="Facility combobox, online support staff selector, and media uploader will be built in Features 3 and 4."
              />
            }
          />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['support', 'admin', 'super_admin']} />}>
        <Route element={<AppShell />}>
          <Route
            path="/dashboard"
            element={
              <MilestonePlaceholder
                title="Always-On Support Dashboard"
                subtitle="Live KPI counters, online staff presence, filters, and real-time issue feed will be built in Features 3, 5, 6, and 7."
              />
            }
          />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
        <Route element={<AppShell />}>
          <Route
            path="/admin"
            element={
              <MilestonePlaceholder
                title="Admin Account Management"
                subtitle="Account whitelisting, deactivation, temporary password resets, and staff creation will be built in Feature 8."
              />
            }
          />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['super_admin']} />}>
        <Route element={<AppShell />}>
          <Route path="/admin/facilities" element={<AdminFacilitiesPage />} />
        </Route>
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}

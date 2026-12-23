import { Navigate, Route, Routes } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from './context/AuthContext.jsx';
import { LiveStreamProvider } from './context/LiveStreamContext.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { OnlineStaffBar } from './components/live/OnlineStaffBar.jsx';
import { Alert } from './components/ui/Alert.jsx';
import { EmptyState } from './components/ui/EmptyState.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ChangePasswordPage } from './pages/ChangePasswordPage.jsx';
import { AdminFacilitiesPage } from './pages/AdminFacilitiesPage.jsx';
import { AdminUsersPage } from './pages/AdminUsersPage.jsx';
import { SubmitIssuePage } from './pages/SubmitIssuePage.jsx';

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
    <LiveStreamProvider>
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
          element={<ProtectedRoute allowedRoles={['focal_person', 'trainer', 'support', 'admin']} />}
        >
          <Route element={<AppShell />}>
            <Route path="/submit" element={<SubmitIssuePage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['support', 'admin', 'super_admin']} />}>
          <Route element={<AppShell />}>
            <Route
              path="/dashboard"
              element={
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <OnlineStaffBar />
                  <MilestonePlaceholder
                    title="Always-On Support Dashboard"
                    subtitle="Live KPI counters, filters, real-time issue feed, and alert banner will be built next."
                  />
                </div>
              }
            />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
          <Route element={<AppShell />}>
            <Route path="/admin" element={<AdminUsersPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute allowedRoles={['super_admin']} />}>
          <Route element={<AppShell />}>
            <Route path="/admin/facilities" element={<AdminFacilitiesPage />} />
          </Route>
        </Route>

        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </LiveStreamProvider>
  );
}

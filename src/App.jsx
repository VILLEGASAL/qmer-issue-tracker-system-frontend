import { Navigate, Route, Routes } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from './context/AuthContext.jsx';
import { LiveStreamProvider } from './context/LiveStreamContext.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ChangePasswordPage } from './pages/ChangePasswordPage.jsx';
import { AdminFacilitiesPage } from './pages/AdminFacilitiesPage.jsx';
import { AdminUsersPage } from './pages/AdminUsersPage.jsx';
import { SubmitIssuePage } from './pages/SubmitIssuePage.jsx';
import { MySubmissionsPage } from './pages/MySubmissionsPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ArchivedIssuesPage } from './pages/ArchivedIssuesPage.jsx';
import { AskDrQPage } from './pages/AskDrQPage.jsx';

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
          element={
            <ProtectedRoute
              allowedRoles={['focal_person', 'trainer', 'support', 'admin', 'super_admin']}
            />
          }
        >
          <Route element={<AppShell />}>
            <Route path="/ask-dr-q" element={<AskDrQPage />} />
          </Route>
        </Route>

        <Route
          element={<ProtectedRoute allowedRoles={['focal_person', 'trainer', 'support', 'admin']} />}
        >
          <Route element={<AppShell />}>
            <Route path="/submit" element={<SubmitIssuePage />} />
            <Route path="/my-issues" element={<MySubmissionsPage />} />
          </Route>
        </Route>

        <Route
          element={<ProtectedRoute allowedRoles={['trainer', 'support', 'admin', 'super_admin']} />}
        >
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/archived" element={<ArchivedIssuesPage />} />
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

import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getDefaultRouteForRole, useAuth } from '../../context/AuthContext.jsx';
import { LoadingSkeleton } from '../ui/LoadingSkeleton.jsx';

export function ProtectedRoute({ allowedRoles, allowMustChangePassword = false }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          backgroundColor: 'var(--color-bg-canvas)',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '360px',
            padding: '24px',
            backgroundColor: 'var(--color-bg-surface)',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <LoadingSkeleton rows={4} height={16} />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user.must_change_password && !allowMustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <Outlet />;
}

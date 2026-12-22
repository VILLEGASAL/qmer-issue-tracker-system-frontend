import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { ApiError } from '../api/client.js';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext.jsx';
import { AuthLayout } from '../components/layout/AuthLayout.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';

export function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState(null); // { variant: 'error' | 'warning', title, message }

  if (isAuthenticated && user) {
    const target = user.must_change_password
      ? '/change-password'
      : getDefaultRouteForRole(user.role);
    return <Navigate to={target} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorState(null);

    if (!username.trim() || !password) {
      setErrorState({
        variant: 'error',
        title: 'Missing credentials',
        message: 'Please enter both your username and password.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({ username, password });
      setPassword('');
      if (signedInUser.must_change_password) {
        navigate('/change-password', { replace: true });
        return;
      }

      const rawFrom = location.state?.from?.pathname;
      const isSafeInternalPath =
        typeof rawFrom === 'string' &&
        rawFrom.startsWith('/') &&
        !rawFrom.startsWith('//') &&
        !['/login', '/register', '/change-password'].includes(rawFrom);
      const fallback = getDefaultRouteForRole(signedInUser.role);
      navigate(isSafeInternalPath ? rawFrom : fallback, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setErrorState({
          variant: 'warning',
          title: 'Account Pending Approval',
          message:
            err.message || 'Your account is pending approval by the system administrator.',
        });
      } else {
        setErrorState({
          variant: 'error',
          title: 'Sign in failed',
          message: err.message || 'Invalid username or password.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      layout="split"
      title="Sign in"
      subtitle="Enter your account credentials to continue."
      footer={
        <>
          New health facility? <Link to="/register">Register an account</Link>
        </>
      }
    >
      {errorState && (
        <Alert
          variant={errorState.variant}
          title={errorState.title}
          onDismiss={() => setErrorState(null)}
        >
          {errorState.message}
        </Alert>
      )}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="login-username" className="form-label">
            Username <span className="form-label__required">*</span>
          </label>
          <input
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            required
            className="form-input"
            placeholder="Enter your username or email"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="form-field">
          <label htmlFor="login-password" className="form-label">
            Password <span className="form-label__required">*</span>
          </label>
          <div className="form-input-group">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              className="form-input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
            <button
              type="button"
              className="form-input-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="form-actions">
          <Button type="submit" variant="primary" loading={submitting}>
            Sign In
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}

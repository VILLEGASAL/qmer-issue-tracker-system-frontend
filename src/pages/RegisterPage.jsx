import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client.js';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext.jsx';
import { AuthLayout } from '../components/layout/AuthLayout.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';

const NEW_FACILITY_OPTION = '__new__';

export function RegisterPage() {
  const { register, isAuthenticated, user } = useAuth();

  const [facilities, setFacilities] = useState([]);
  const [facilitiesLoading, setFacilitiesLoading] = useState(true);
  const [facilitiesError, setFacilitiesError] = useState('');

  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedFacility, setSelectedFacility] = useState('');
  const [customFacilityName, setCustomFacilityName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredAccount, setRegisteredAccount] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setFacilitiesLoading(true);
    setFacilitiesError('');

    api
      .get('/api/v1/facilities', { auth: false, signal: controller.signal })
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.items || [];
        setFacilities(list);
        if (list.length === 0) {
          setSelectedFacility(NEW_FACILITY_OPTION);
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setFacilitiesError('Could not load facility list. You can enter your facility name below.');
          setSelectedFacility(NEW_FACILITY_OPTION);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setFacilitiesLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  if (isAuthenticated && user) {
    const target = user.must_change_password
      ? '/change-password'
      : getDefaultRouteForRole(user.role);
    return <Navigate to={target} replace />;
  }

  function validate() {
    const errors = {};
    const trimmedUser = username.trim();

    if (!firstName.trim()) {
      errors.firstName = 'First name is required.';
    }
    if (!lastName.trim()) {
      errors.lastName = 'Last name is required.';
    }

    if (!selectedFacility) {
      errors.facility = 'Please select your hospital or RHU.';
    } else if (selectedFacility === NEW_FACILITY_OPTION) {
      const trimmedFacility = customFacilityName.trim();
      if (!trimmedFacility) {
        errors.customFacilityName = 'Please enter your hospital or RHU name.';
      } else if (trimmedFacility.length < 2 || trimmedFacility.length > 255) {
        errors.customFacilityName = 'Facility name must be between 2 and 255 characters.';
      }
    }

    if (!trimmedUser) {
      errors.username = 'Username is required.';
    } else if (trimmedUser.length < 3 || trimmedUser.length > 100) {
      errors.username = 'Username must be between 3 and 100 characters.';
    } else if (/\s/.test(trimmedUser)) {
      errors.username = 'Username cannot contain spaces.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length < 8 || password.length > 128) {
      errors.password = 'Password must be at least 8 characters.';
    }

    if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        first_name: firstName,
        last_name: lastName,
        middle_name: middleName || null,
        username,
        password,
        facility_id: selectedFacility !== NEW_FACILITY_OPTION ? selectedFacility : null,
        facility_name: selectedFacility === NEW_FACILITY_OPTION ? customFacilityName : null,
      };

      const created = await register(payload);
      setPassword('');
      setConfirmPassword('');
      setRegisteredAccount({
        username: created?.username || username.trim().toLowerCase(),
        fullName: created?.full_name || `${firstName.trim()} ${lastName.trim()}`,
      });
    } catch (err) {
      setSubmitError(err.message || 'Registration failed. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (registeredAccount) {
    return (
      <AuthLayout
        title="Registration Submitted"
        subtitle="Your facility account is awaiting administrator whitelisting."
        footer={
          <>
            Already activated? <Link to="/login">Return to Sign In</Link>
          </>
        }
      >
        <Alert variant="success" title="Pending Admin Approval">
          Account <strong className="mono">{registeredAccount.username}</strong> has been created
          with inactive status. Once a QMER system administrator activates your account, you will
          be able to sign in and report EMR issues.
        </Alert>

        <div className="form-actions">
          <Link to="/login" style={{ textDecoration: 'none' }}>
            <Button variant="primary" style={{ width: '100%' }}>
              Back to Sign In
            </Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  const isCustomFacility = selectedFacility === NEW_FACILITY_OPTION;

  return (
    <AuthLayout
      title="Register Facility Account"
      subtitle="Create a health facility account to report and track EMR issues."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {submitError && (
        <Alert variant="error" title="Registration failed" onDismiss={() => setSubmitError('')}>
          {submitError}
        </Alert>
      )}

      {facilitiesError && <Alert variant="info">{facilitiesError}</Alert>}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="form-row-2">
          <div className="form-field">
            <label htmlFor="reg-first-name" className="form-label">
              First Name <span className="form-label__required">*</span>
            </label>
            <input
              id="reg-first-name"
              name="first_name"
              type="text"
              autoComplete="given-name"
              className={`form-input ${fieldErrors.firstName ? 'form-input--error' : ''}`}
              placeholder="e.g., Maria"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.firstName && <span className="form-error">{fieldErrors.firstName}</span>}
          </div>

          <div className="form-field">
            <label htmlFor="reg-last-name" className="form-label">
              Last Name <span className="form-label__required">*</span>
            </label>
            <input
              id="reg-last-name"
              name="last_name"
              type="text"
              autoComplete="family-name"
              className={`form-input ${fieldErrors.lastName ? 'form-input--error' : ''}`}
              placeholder="e.g., Santos"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.lastName && <span className="form-error">{fieldErrors.lastName}</span>}
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="reg-middle-name" className="form-label">
            Middle Name <span className="form-hint">(Optional)</span>
          </label>
          <input
            id="reg-middle-name"
            name="middle_name"
            type="text"
            autoComplete="additional-name"
            className="form-input"
            placeholder="Optional"
            value={middleName}
            onChange={(e) => setMiddleName(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="form-field">
          <label htmlFor="reg-facility" className="form-label">
            Hospital / RHU <span className="form-label__required">*</span>
          </label>
          <select
            id="reg-facility"
            name="facility_id"
            className={`form-select ${fieldErrors.facility ? 'form-select--error' : ''}`}
            value={selectedFacility}
            onChange={(e) => setSelectedFacility(e.target.value)}
            disabled={submitting || facilitiesLoading}
          >
            <option value="">
              {facilitiesLoading ? 'Loading known facilities...' : 'Select your hospital or RHU'}
            </option>
            {facilities.map((facility) => (
              <option key={facility.id} value={facility.id}>
                {facility.facility_name}
              </option>
            ))}
            <option value={NEW_FACILITY_OPTION}>+ My facility is not listed</option>
          </select>
          {fieldErrors.facility && <span className="form-error">{fieldErrors.facility}</span>}
        </div>

        {isCustomFacility && (
          <div className="form-field">
            <label htmlFor="reg-custom-facility" className="form-label">
              Facility Name <span className="form-label__required">*</span>
            </label>
            <input
              id="reg-custom-facility"
              name="facility_name"
              type="text"
              className={`form-input ${fieldErrors.customFacilityName ? 'form-input--error' : ''}`}
              placeholder="Enter official Hospital or RHU name"
              value={customFacilityName}
              onChange={(e) => setCustomFacilityName(e.target.value)}
              disabled={submitting}
            />
            {fieldErrors.customFacilityName && (
              <span className="form-error">{fieldErrors.customFacilityName}</span>
            )}
          </div>
        )}

        <div className="form-field">
          <label htmlFor="reg-username" className="form-label">
            Username <span className="form-label__required">*</span>
          </label>
          <input
            id="reg-username"
            name="username"
            type="text"
            autoComplete="username"
            className={`form-input ${fieldErrors.username ? 'form-input--error' : ''}`}
            placeholder="e.g., maria.santos (no spaces)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={submitting}
          />
          {fieldErrors.username && <span className="form-error">{fieldErrors.username}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="reg-password" className="form-label">
            Password <span className="form-label__required">*</span>
          </label>
          <div className="form-input-group">
            <input
              id="reg-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              className={`form-input ${fieldErrors.password ? 'form-input--error' : ''}`}
              placeholder="At least 8 characters"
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
          {fieldErrors.password && <span className="form-error">{fieldErrors.password}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="reg-confirm-password" className="form-label">
            Confirm Password <span className="form-label__required">*</span>
          </label>
          <input
            id="reg-confirm-password"
            name="confirm_password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            className={`form-input ${fieldErrors.confirmPassword ? 'form-input--error' : ''}`}
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
          />
          {fieldErrors.confirmPassword && (
            <span className="form-error">{fieldErrors.confirmPassword}</span>
          )}
        </div>

        <div className="form-actions">
          <Button type="submit" variant="primary" loading={submitting}>
            Request Facility Account
          </Button>
          <span className="form-hint" style={{ textAlign: 'center' }}>
            New accounts require administrator activation before signing in.
          </span>
        </div>
      </form>
    </AuthLayout>
  );
}

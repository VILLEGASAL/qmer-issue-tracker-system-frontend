import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff } from 'lucide-react';
import { api } from '../api/client.js';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext.jsx';
import { AuthLayout } from '../components/layout/AuthLayout.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import './RegisterPage.css';

const ROLE_CONFIG = {
  focal_person: {
    label: 'Focal Person',
    subtitle: 'Enter your details and select your assigned hospital or RHU.',
    mascots: ['/male_focal.png', '/female_focal.png'],
  },
  trainer: {
    label: 'Trainer',
    subtitle: 'Enter your details below — no facility selection is required for trainers.',
    mascots: ['/male_trainer.png', '/female_trainer.png'],
  },
};

export function RegisterPage() {
  const { register, isAuthenticated, user } = useAuth();

  // Onboarding step: 1 = Choose Role, 2 = Fill Details
  const [step, setStep] = useState(1);
  const [selectedRole, setSelectedRole] = useState(null); // 'focal_person' | 'trainer'

  const [facilities, setFacilities] = useState([]);
  const [facilitiesLoading, setFacilitiesLoading] = useState(true);
  const [facilitiesError, setFacilitiesError] = useState('');

  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedFacility, setSelectedFacility] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmRegisterOpen, setConfirmRegisterOpen] = useState(false);
  const [registeredAccount, setRegisteredAccount] = useState(null);

  const loadFacilities = useCallback((signal) => {
    setFacilitiesLoading(true);
    setFacilitiesError('');

    api
      .get('/api/v1/facilities', { auth: false, signal })
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.items || [];
        setFacilities(list);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setFacilitiesError('Could not load official facilities. Please retry.');
        }
      })
      .finally(() => {
        if (!signal?.aborted) {
          setFacilitiesLoading(false);
        }
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadFacilities(controller.signal);
    return () => controller.abort();
  }, [loadFacilities]);

  if (isAuthenticated && user) {
    const target = user.must_change_password
      ? '/change-password'
      : getDefaultRouteForRole(user.role);
    return <Navigate to={target} replace />;
  }

  function handleSelectRole(roleKey) {
    setSelectedRole(roleKey);
    setStep(2);
    setFieldErrors({});
    setSubmitError('');
    if (roleKey === 'trainer') {
      setSelectedFacility('');
    }
  }

  function handleBackToRoleStep() {
    setStep(1);
    setFieldErrors({});
    setSubmitError('');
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

    if (selectedRole === 'focal_person' && !selectedFacility) {
      errors.facility = 'Please select your hospital or RHU.';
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

  function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setConfirmRegisterOpen(true);
  }

  async function handleConfirmRegister() {
    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        role: selectedRole,
        first_name: firstName.trim().toUpperCase(),
        last_name: lastName.trim().toUpperCase(),
        middle_name: middleName.trim() ? middleName.trim().toUpperCase() : null,
        username: username.trim().toLowerCase(),
        password,
        facility_id: selectedRole === 'focal_person' ? selectedFacility : null,
      };

      const created = await register(payload);
      setPassword('');
      setConfirmPassword('');
      setConfirmRegisterOpen(false);
      setRegisteredAccount({
        username: created?.username || username.trim().toLowerCase(),
        fullName: created?.full_name || `${firstName.trim()} ${lastName.trim()}`,
        role: created?.role || selectedRole,
      });
    } catch (err) {
      setConfirmRegisterOpen(false);
      setSubmitError(err.message || 'Registration failed. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (registeredAccount) {
    const roleLabel =
      registeredAccount.role === 'trainer' ? 'Trainer' : 'Focal Person';
    return (
      <AuthLayout
        layout="crest"
        size="md"
        title="Registration Submitted"
        subtitle={`Your ${roleLabel.toLowerCase()} account is awaiting administrator whitelisting.`}
        footer={
          <>
            Already activated? <Link to="/login">Return to Sign In</Link>
          </>
        }
      >
        <Alert variant="success" title="Pending Admin Approval">
          Your <strong>{roleLabel}</strong> account{' '}
          <strong className="mono">{registeredAccount.username}</strong> has been created with
          pending status. Once a QMeR system administrator whitelists your account, you will be
          able to sign in.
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

  const activeRoleMeta = selectedRole ? ROLE_CONFIG[selectedRole] : null;

  return (
    <AuthLayout
      layout="crest"
      size="lg"
      title={step === 1 ? 'Create Your Account' : `${activeRoleMeta?.label} Registration`}
      subtitle={
        step === 1
          ? 'First, choose your role in QMeR System Support.'
          : activeRoleMeta?.subtitle
      }
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      {/* 2-Step Onboarding Progress Indicator */}
      <div className="register-stepper" aria-label="Registration steps">
        <span
          className={`register-step-pill ${
            step === 1 ? 'register-step-pill--active' : 'register-step-pill--done'
          }`}
        >
          {step > 1 && <Check size={12} aria-hidden="true" />}
          <span>1. Choose Role</span>
        </span>
        <span className="register-step-sep" aria-hidden="true">
          /
        </span>
        <span
          className={`register-step-pill ${step === 2 ? 'register-step-pill--active' : ''}`}
        >
          <span>2. Account Details</span>
        </span>
      </div>

      {step === 1 ? (
        <>
          <div className="register-role-grid">
            <button
              type="button"
              className="register-role-card"
              onClick={() => handleSelectRole('focal_person')}
            >
              <div className="register-role-card__mascots" aria-hidden="true">
                <img
                  src="/male_focal.png"
                  alt=""
                  className="register-role-card__mascot"
                />
                <img
                  src="/female_focal.png"
                  alt=""
                  className="register-role-card__mascot"
                />
              </div>
              <span className="register-role-card__title">Focal Person</span>
              <span className="register-role-card__desc">
                Hospital or RHU staff who submits EMR concerns and tracks updates.
              </span>
              <span className="register-role-card__cta register-role-card__cta--focal">
                <span>Continue as Focal Person</span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              className="register-role-card"
              onClick={() => handleSelectRole('trainer')}
            >
              <div className="register-role-card__mascots" aria-hidden="true">
                <img
                  src="/male_trainer.png"
                  alt=""
                  className="register-role-card__mascot"
                />
                <img
                  src="/female_trainer.png"
                  alt=""
                  className="register-role-card__mascot"
                />
              </div>
              <span className="register-role-card__title">Trainer</span>
              <span className="register-role-card__desc">
                Field trainer who assists facilities and escalates issues to Support.
              </span>
              <span className="register-role-card__cta register-role-card__cta--trainer">
                <span>Continue as Trainer</span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </button>
          </div>

          <p className="register-whitelist-note">
            All newly registered Focal Person and Trainer accounts undergo administrator
            whitelisting before sign-in is enabled.
          </p>
        </>
      ) : (
        <>
          <div className="register-selected-banner">
            <div className="register-selected-banner__left">
              <div className="register-selected-banner__mascots" aria-hidden="true">
                <img src={activeRoleMeta.mascots[0]} alt="" />
                <img src={activeRoleMeta.mascots[1]} alt="" />
              </div>
              <div className="register-selected-banner__meta">
                <span className="register-selected-banner__kicker">Registering as</span>
                <span className="register-selected-banner__role">
                  {activeRoleMeta.label}
                  {selectedRole === 'trainer' ? ' (No facility needed)' : ''}
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleBackToRoleStep}
              disabled={submitting}
            >
              <ArrowLeft size={13} aria-hidden="true" />
              <span>Change Role</span>
            </Button>
          </div>

          {submitError && (
            <Alert variant="error" title="Registration failed" onDismiss={() => setSubmitError('')}>
              {submitError}
            </Alert>
          )}

          {selectedRole === 'focal_person' && facilitiesError && (
            <Alert variant="error" title="Facilities unavailable">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <span>{facilitiesError}</span>
                <Button variant="secondary" size="sm" onClick={() => loadFacilities()}>
                  Retry
                </Button>
              </div>
            </Alert>
          )}

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            {selectedRole === 'focal_person' && (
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
                  disabled={submitting || facilitiesLoading || facilities.length === 0}
                >
                  <option value="">
                    {facilitiesLoading
                      ? 'Loading facilities...'
                      : facilities.length === 0
                        ? 'No active facilities available'
                        : 'Select your hospital or RHU'}
                  </option>
                  {facilities.map((facility) => (
                    <option key={facility.id} value={facility.id}>
                      {facility.facility_name}
                    </option>
                  ))}
                </select>
                {fieldErrors.facility && <span className="form-error">{fieldErrors.facility}</span>}
              </div>
            )}

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="reg-first-name" className="form-label">
                  First Name <span className="form-label__required">*</span>
                </label>
                <input
                  id="reg-first-name"
                  name="first_name"
                  type="text"
                  maxLength={100}
                  autoComplete="given-name"
                  className={`form-input ${fieldErrors.firstName ? 'form-input--error' : ''}`}
                  placeholder="e.g., MARIA"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value.toUpperCase())}
                  disabled={submitting}
                />
                {fieldErrors.firstName && (
                  <span className="form-error">{fieldErrors.firstName}</span>
                )}
              </div>

              <div className="form-field">
                <label htmlFor="reg-last-name" className="form-label">
                  Last Name <span className="form-label__required">*</span>
                </label>
                <input
                  id="reg-last-name"
                  name="last_name"
                  type="text"
                  maxLength={100}
                  autoComplete="family-name"
                  className={`form-input ${fieldErrors.lastName ? 'form-input--error' : ''}`}
                  placeholder="e.g., SANTOS"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value.toUpperCase())}
                  disabled={submitting}
                />
                {fieldErrors.lastName && <span className="form-error">{fieldErrors.lastName}</span>}
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="reg-middle-name" className="form-label">
                  Middle Name <span className="form-hint">(Optional)</span>
                </label>
                <input
                  id="reg-middle-name"
                  name="middle_name"
                  type="text"
                  maxLength={100}
                  autoComplete="additional-name"
                  className="form-input"
                  placeholder="Optional"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value.toUpperCase())}
                  disabled={submitting}
                />
              </div>

              <div className="form-field">
                <label htmlFor="reg-username" className="form-label">
                  Username <span className="form-label__required">*</span>
                </label>
                <input
                  id="reg-username"
                  name="username"
                  type="text"
                  maxLength={100}
                  autoComplete="username"
                  className={`form-input ${fieldErrors.username ? 'form-input--error' : ''}`}
                  placeholder="e.g., maria.santos"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={submitting}
                />
                {fieldErrors.username && <span className="form-error">{fieldErrors.username}</span>}
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="reg-password" className="form-label">
                  Password <span className="form-label__required">*</span>
                </label>
                <div className="form-input-group">
                  <input
                    id="reg-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    maxLength={128}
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
                  maxLength={128}
                  autoComplete="new-password"
                  className={`form-input ${fieldErrors.confirmPassword ? 'form-input--error' : ''}`}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={submitting}
                />
                {fieldErrors.confirmPassword && (
                  <span className="form-error">{fieldErrors.confirmPassword}</span>
                )}
              </div>
            </div>

            <div className="form-actions">
              <Button type="submit" variant="primary" loading={submitting}>
                Submit Registration for Approval
              </Button>
              <span className="form-hint" style={{ textAlign: 'center' }}>
                New accounts require administrator whitelisting before signing in.
              </span>
            </div>
          </form>

          <ConfirmDialog
            isOpen={confirmRegisterOpen}
            title="Confirm Account Registration"
            confirmLabel="Create Account"
            confirmVariant="primary"
            loading={submitting}
            onCancel={() => setConfirmRegisterOpen(false)}
            onConfirm={handleConfirmRegister}
          >
            Submit <strong>{activeRoleMeta?.label}</strong> registration for{' '}
            <strong>
              {[firstName.trim(), middleName.trim(), lastName.trim()].filter(Boolean).join(' ')}
            </strong>{' '}
            (<span className="mono">@{username.trim().toLowerCase()}</span>)
            {selectedRole === 'focal_person' ? (
              <>
                {' '}
                under{' '}
                <strong>
                  {facilities.find((f) => f.id === selectedFacility)?.facility_name ||
                    'selected facility'}
                </strong>
              </>
            ) : null}
            ? Your account will require administrator whitelisting before signing in.
          </ConfirmDialog>
        </>
      )}
    </AuthLayout>
  );
}

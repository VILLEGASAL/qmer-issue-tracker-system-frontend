import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext.jsx';
import { AuthLayout } from '../components/layout/AuthLayout.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';

export function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);
  const [confirmSignOutOpen, setConfirmSignOutOpen] = useState(false);

  const isForced = Boolean(user?.must_change_password);

  function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage('Please fill out all password fields.');
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      setErrorMessage('New password must be at least 8 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New passwords do not match.');
      return;
    }

    if (newPassword === currentPassword) {
      setErrorMessage('New password must be different from your current password.');
      return;
    }

    setConfirmUpdateOpen(true);
  }

  async function handleConfirmUpdate() {
    setSubmitting(true);
    setErrorMessage('');
    try {
      const updatedUser = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setConfirmUpdateOpen(false);
      navigate(getDefaultRouteForRole(updatedUser.role), { replace: true });
    } catch (err) {
      setConfirmUpdateOpen(false);
      setErrorMessage(err.message || 'Could not update password. Please verify your current password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      layout="crest"
      title="Change Password"
      subtitle={
        isForced
          ? 'Set a new personal password to continue.'
          : `Signed in as ${user?.full_name || user?.username}.`
      }
      footer={
        <button
          type="button"
          onClick={() => setConfirmSignOutOpen(true)}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            color: 'var(--color-steel-blue)',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Sign out instead
        </button>
      }
    >
      {isForced && (
        <Alert variant="warning" title="Password Update Required">
          Your password was reset by an administrator. You must set a new password before
          accessing the system.
        </Alert>
      )}

      {errorMessage && (
        <Alert variant="error" title="Update failed" onDismiss={() => setErrorMessage('')}>
          {errorMessage}
        </Alert>
      )}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label htmlFor="cp-current" className="form-label">
            {isForced ? 'Temporary Password' : 'Current Password'}{' '}
            <span className="form-label__required">*</span>
          </label>
          <div className="form-input-group">
            <input
              id="cp-current"
              name="current_password"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              className="form-input"
              placeholder={isForced ? 'Enter the temporary password' : 'Enter your current password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={submitting}
            />
            <button
              type="button"
              className="form-input-toggle"
              onClick={() => setShowPasswords((prev) => !prev)}
              aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
              tabIndex={-1}
            >
              {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="cp-new" className="form-label">
            New Password <span className="form-label__required">*</span>
          </label>
          <input
            id="cp-new"
            name="new_password"
            type={showPasswords ? 'text' : 'password'}
            autoComplete="new-password"
            className="form-input"
            placeholder="At least 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="form-field">
          <label htmlFor="cp-confirm" className="form-label">
            Confirm New Password <span className="form-label__required">*</span>
          </label>
          <input
            id="cp-confirm"
            name="confirm_password"
            type={showPasswords ? 'text' : 'password'}
            autoComplete="new-password"
            className="form-input"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
          />
        </div>

        <div className="form-actions">
          <Button type="submit" variant="primary" loading={submitting}>
            Update Password
          </Button>
          {!isForced && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => navigate(getDefaultRouteForRole(user?.role))}
              disabled={submitting}
            >
              Cancel
            </Button>
          )}
        </div>
      </form>

      <ConfirmDialog
        isOpen={confirmUpdateOpen}
        title="Confirm Password Update"
        confirmLabel="Update Password"
        confirmVariant="primary"
        loading={submitting}
        onCancel={() => setConfirmUpdateOpen(false)}
        onConfirm={handleConfirmUpdate}
      >
        Are you sure you want to update the password for{' '}
        <strong className="mono">@{user?.username}</strong>? You will use this new password on
        future sign-ins.
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={confirmSignOutOpen}
        title="Sign out"
        confirmLabel="Sign Out"
        confirmVariant="danger"
        onCancel={() => setConfirmSignOutOpen(false)}
        onConfirm={() => {
          setConfirmSignOutOpen(false);
          logout();
        }}
      >
        Are you sure you want to sign out of your QMeR account
        {user?.username ? (
          <>
            {' '}
            (<span className="mono">@{user.username}</span>)
          </>
        ) : (
          ''
        )}
        ?
      </ConfirmDialog>
    </AuthLayout>
  );
}

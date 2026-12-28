import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import './AdminUsersPage.css';

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  support: 'Support Staff',
  trainer: 'Trainer',
  focal_person: 'Focal Person',
};

const STAFF_ROLE_OPTIONS = [
  { value: 'all', label: 'All Staff Roles' },
  { value: 'support', label: 'Support Staff' },
  { value: 'trainer', label: 'Trainer' },
  { value: 'admin', label: 'Admin' },
  { value: 'super_admin', label: 'Super Admin' },
];

const INITIAL_CREATE_FORM = {
  first_name: '',
  last_name: '',
  middle_name: '',
  username: '',
  role: 'support',
  password: '',
};

function formatDate(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getDisplayName(account) {
  if (account?.full_name) return account.full_name;
  return (
    [account?.first_name, account?.middle_name, account?.last_name]
      .filter(Boolean)
      .join(' ') ||
    account?.username ||
    'Unnamed User'
  );
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState(null); // { variant, title, message }

  const [activeTab, setActiveTab] = useState('focal_persons'); // 'focal_persons' | 'qmer_staff'
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'inactive' | 'active'

  // Server-side pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({
    focalTotal: 0,
    staffTotal: 0,
    pendingFocal: 0,
    activeTotal: 0,
    inactiveTotal: 0,
  });

  // Create Staff modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createFieldErrors, setCreateFieldErrors] = useState({});
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Status toggle confirmation modal state
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Reset password modal state (2-step: confirm -> one-time temp password reveal)
  const [resetTarget, setResetTarget] = useState(null);
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);
  const [tempPassword, setTempPassword] = useState('');
  const [copiedTemp, setCopiedTemp] = useState(false);

  // Edit user modal state
  const [facilities, setFacilities] = useState([]);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    first_name: '',
    last_name: '',
    middle_name: '',
    username: '',
    facility_id: '',
    role: 'support',
  });
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [editError, setEditError] = useState('');
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchCounts = useCallback(async (signal) => {
    try {
      const [focalRes, staffRes, pendingRes, activeRes, inactiveRes] = await Promise.all([
        api.get('/api/v1/admin/users?category=focal_person&page=1&page_size=1', { signal }),
        api.get('/api/v1/admin/users?category=staff&page=1&page_size=1', { signal }),
        api.get('/api/v1/admin/users?category=focal_person&is_active=false&page=1&page_size=1', {
          signal,
        }),
        api.get('/api/v1/admin/users?is_active=true&page=1&page_size=1', { signal }),
        api.get('/api/v1/admin/users?is_active=false&page=1&page_size=1', { signal }),
      ]);
      if (!signal?.aborted) {
        setCounts({
          focalTotal: focalRes?.total ?? 0,
          staffTotal: staffRes?.total ?? 0,
          pendingFocal: pendingRes?.total ?? 0,
          activeTotal: activeRes?.total ?? 0,
          inactiveTotal: inactiveRes?.total ?? 0,
        });
      }
    } catch {
      // Non-blocking: main list fetch handles error reporting
    }
  }, []);

  const fetchUsers = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const params = new URLSearchParams({
          category: activeTab === 'focal_persons' ? 'focal_person' : 'staff',
          page: String(page),
          page_size: String(pageSize),
        });
        if (activeTab === 'qmer_staff' && staffRoleFilter !== 'all') {
          params.set('role', staffRoleFilter);
        }
        if (statusFilter === 'active') {
          params.set('is_active', 'true');
        } else if (statusFilter === 'inactive') {
          params.set('is_active', 'false');
        }
        if (debouncedSearch.trim()) {
          params.set('search', debouncedSearch.trim());
        }

        const data = await api.get(`/api/v1/admin/users?${params.toString()}`, { signal });
        const list = Array.isArray(data) ? data : data?.items || [];
        const nextTotal = typeof data?.total === 'number' ? data.total : list.length;
        const nextTotalPages = typeof data?.total_pages === 'number' ? data.total_pages : 1;

        setUsers(list);
        setTotal(nextTotal);
        setTotalPages(nextTotalPages);

        if (page > nextTotalPages && nextTotalPages >= 1) {
          setPage(nextTotalPages);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Failed to load user accounts.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeTab, page, pageSize, staffRoleFilter, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchUsers(controller.signal);
    return () => controller.abort();
  }, [fetchUsers]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCounts(controller.signal);
    return () => controller.abort();
  }, [fetchCounts]);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/api/v1/facilities', { auth: false, signal: controller.signal })
      .then((data) => {
        setFacilities(Array.isArray(data) ? data : data?.items || []);
      })
      .catch(() => {
        // Non-blocking: only needed when editing a focal person's facility
      });
    return () => controller.abort();
  }, []);

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    setSearchQuery('');
    setDebouncedSearch('');
    setStaffRoleFilter('all');
    setStatusFilter('all');
    setPage(1);
  }

  function handleRefresh() {
    fetchUsers();
    fetchCounts();
  }

  function canToggleStatus(account) {
    if (!currentUser) return false;
    if (account.id === currentUser.id) return false;
    if (account.role === 'super_admin' && currentUser.role !== 'super_admin') return false;
    return true;
  }

  function canResetPassword(account) {
    if (!currentUser) return false;
    if (account.id === currentUser.id) return false;
    if (account.role === 'super_admin' && currentUser.role !== 'super_admin') return false;
    return true;
  }

  function canEditAccount(account) {
    if (!currentUser) return false;
    if (account.role === 'super_admin' && currentUser.role !== 'super_admin') return false;
    return true;
  }

  function openEditModal(account) {
    setEditTarget(account);
    setEditForm({
      first_name: (account.first_name || '').toUpperCase(),
      last_name: (account.last_name || '').toUpperCase(),
      middle_name: (account.middle_name || '').toUpperCase(),
      username: account.username || '',
      facility_id: account.facility_id || '',
      role: ['admin', 'trainer'].includes(account.role) ? account.role : 'support',
    });
    setEditFieldErrors({});
    setEditError('');
    setConfirmEditOpen(false);
  }

  function closeEditModal() {
    if (savingEdit) return;
    setEditTarget(null);
    setEditFieldErrors({});
    setEditError('');
    setConfirmEditOpen(false);
  }

  function validateEditForm() {
    const errors = {};
    const trimmedUser = editForm.username.trim();
    if (!editForm.first_name.trim()) {
      errors.first_name = 'First name is required.';
    }
    if (!editForm.last_name.trim()) {
      errors.last_name = 'Last name is required.';
    }
    if (!trimmedUser) {
      errors.username = 'Username is required.';
    } else if (trimmedUser.length < 3 || trimmedUser.length > 100) {
      errors.username = 'Username must be between 3 and 100 characters.';
    } else if (/\s/.test(trimmedUser)) {
      errors.username = 'Username cannot contain spaces.';
    }
    if (editTarget?.role === 'focal_person' && !editForm.facility_id) {
      errors.facility_id = 'Please select a hospital or RHU.';
    }
    return errors;
  }

  function handleEditSubmit(event) {
    event.preventDefault();
    setEditError('');
    const errors = validateEditForm();
    setEditFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setConfirmEditOpen(true);
  }

  async function handleConfirmSaveEdit() {
    if (!editTarget) return;
    setSavingEdit(true);
    setEditError('');
    try {
      const isTargetFocal = editTarget.role === 'focal_person';
      const canChangeRole =
        ['support', 'admin', 'trainer'].includes(editTarget.role) &&
        editTarget.id !== currentUser?.id;

      const payload = {
        first_name: editForm.first_name.trim().toUpperCase(),
        last_name: editForm.last_name.trim().toUpperCase(),
        middle_name: editForm.middle_name.trim()
          ? editForm.middle_name.trim().toUpperCase()
          : null,
        username: editForm.username.trim().toLowerCase(),
      };
      if (isTargetFocal && editForm.facility_id) {
        payload.facility_id = editForm.facility_id;
      }
      if (canChangeRole) {
        payload.role = editForm.role;
      }

      const updated = await api.patch(`/api/v1/admin/users/${editTarget.id}`, payload);
      setConfirmEditOpen(false);
      setEditTarget(null);
      fetchUsers();
      fetchCounts();
      setFeedback({
        variant: 'success',
        title: 'User updated',
        message: `${getDisplayName(updated)} (@${updated.username}) has been updated.`,
      });
    } catch (err) {
      setConfirmEditOpen(false);
      setEditError(err.message || 'Could not update user account.');
    } finally {
      setSavingEdit(false);
    }
  }

  function getDisabledReason(account, actionLabel) {
    if (account.id === currentUser?.id) {
      return `You cannot ${actionLabel} your own account here.`;
    }
    if (account.role === 'super_admin' && currentUser?.role !== 'super_admin') {
      return 'Only a Super Admin can modify another Super Admin account.';
    }
    return undefined;
  }

  // Create Staff handlers
  function openCreateModal() {
    setCreateForm(INITIAL_CREATE_FORM);
    setShowCreatePassword(false);
    setCreateFieldErrors({});
    setCreateError('');
    setCreateOpen(true);
  }

  function closeCreateModal() {
    if (creating) return;
    setCreateOpen(false);
    setConfirmCreateOpen(false);
    setCreateForm(INITIAL_CREATE_FORM);
    setShowCreatePassword(false);
    setCreateFieldErrors({});
    setCreateError('');
  }

  function validateCreateForm() {
    const errors = {};
    const trimmedUsername = createForm.username.trim();

    if (!createForm.first_name.trim()) {
      errors.first_name = 'First name is required.';
    }
    if (!createForm.last_name.trim()) {
      errors.last_name = 'Last name is required.';
    }
    if (!trimmedUsername) {
      errors.username = 'Username is required.';
    } else if (trimmedUsername.length < 3 || trimmedUsername.length > 100) {
      errors.username = 'Username must be between 3 and 100 characters.';
    } else if (/\s/.test(trimmedUsername)) {
      errors.username = 'Username cannot contain spaces.';
    }
    if (!createForm.password) {
      errors.password = 'Initial password is required.';
    } else if (createForm.password.length < 8 || createForm.password.length > 128) {
      errors.password = 'Password must be between 8 and 128 characters.';
    }
    if (!['support', 'admin', 'trainer'].includes(createForm.role)) {
      errors.role = 'Please select a valid staff role.';
    }
    return errors;
  }

  function handleCreateStaff(event) {
    event.preventDefault();
    setCreateError('');

    const errors = validateCreateForm();
    setCreateFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setConfirmCreateOpen(true);
  }

  async function handleConfirmCreateStaff() {
    setCreating(true);
    setCreateError('');
    try {
      const payload = {
        first_name: createForm.first_name.trim().toUpperCase(),
        last_name: createForm.last_name.trim().toUpperCase(),
        middle_name: createForm.middle_name.trim()
          ? createForm.middle_name.trim().toUpperCase()
          : null,
        username: createForm.username.trim().toLowerCase(),
        role: createForm.role,
        password: createForm.password,
      };

      const created = await api.post('/api/v1/admin/users', payload);
      setCreateForm(INITIAL_CREATE_FORM);
      setShowCreatePassword(false);
      setConfirmCreateOpen(false);
      setCreateOpen(false);
      setActiveTab('qmer_staff');
      setPage(1);
      fetchCounts();
      if (activeTab === 'qmer_staff' && page === 1) {
        fetchUsers();
      }
      setFeedback({
        variant: 'success',
        title: 'Staff account created',
        message: `${getDisplayName(created)} (@${created.username}) is active and ready to sign in.`,
      });
    } catch (err) {
      setConfirmCreateOpen(false);
      setCreateError(err.message || 'Could not create staff account.');
    } finally {
      setCreating(false);
    }
  }

  // Status Toggle handlers
  function openStatusModal(account) {
    setStatusTarget(account);
    setStatusError('');
  }

  function closeStatusModal() {
    if (updatingStatus) return;
    setStatusTarget(null);
    setStatusError('');
  }

  async function handleConfirmStatusChange() {
    if (!statusTarget) return;
    const nextActive = !statusTarget.is_active;
    setUpdatingStatus(true);
    setStatusError('');

    try {
      await api.patch(`/api/v1/admin/users/${statusTarget.id}/status`, {
        is_active: nextActive,
      });
      const displayName = getDisplayName(statusTarget);
      setStatusTarget(null);
      fetchUsers();
      fetchCounts();
      setFeedback({
        variant: 'success',
        title: nextActive ? 'Account activated' : 'Account deactivated',
        message: nextActive
          ? `${displayName} has been whitelisted and can now sign in.`
          : `${displayName} has been deactivated and blocked from accessing the system.`,
      });
    } catch (err) {
      setStatusError(err.message || 'Could not update account status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  // Reset Password handlers
  function openResetModal(account) {
    setResetTarget(account);
    setResetError('');
    setTempPassword('');
    setCopiedTemp(false);
  }

  function closeResetModal() {
    if (resetting) return;
    setResetTarget(null);
    setResetError('');
    setTempPassword('');
    setCopiedTemp(false);
  }

  async function handleConfirmResetPassword() {
    if (!resetTarget) return;
    setResetting(true);
    setResetError('');

    try {
      const data = await api.post(`/api/v1/admin/users/${resetTarget.id}/reset-password`);
      const generated = data?.temporary_password || data?.temp_password || '';
      if (!generated) {
        throw new Error('Password was reset, but no temporary password was returned by the server.');
      }
      setTempPassword(generated);
      setUsers((prev) =>
        prev.map((item) =>
          item.id === resetTarget.id ? { ...item, must_change_password: true } : item
        )
      );
    } catch (err) {
      setResetError(err.message || 'Could not reset password.');
    } finally {
      setResetting(false);
    }
  }

  async function handleCopyTempPassword() {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopiedTemp(true);
      setTimeout(() => setCopiedTemp(false), 2000);
    } catch {
      setCopiedTemp(false);
    }
  }

  function clearFilters() {
    setSearchQuery('');
    setDebouncedSearch('');
    setStaffRoleFilter('all');
    setStatusFilter('all');
    setPage(1);
  }

  const isFocalTab = activeTab === 'focal_persons';
  const totalUsersCount = counts.activeTotal + counts.inactiveTotal;
  const hasActiveFilters = Boolean(
    debouncedSearch.trim() || statusFilter !== 'all' || (!isFocalTab && staffRoleFilter !== 'all')
  );

  return (
    <div className="admin-users-page">
      <div className="admin-users-page__header">
        <div className="admin-users-page__title-group">
          <div className="admin-users-page__title-row">
            <h2 className="admin-users-page__heading">User Accounts</h2>
            <span className="admin-users-page__count mono">
              {counts.inactiveTotal} inactive · {counts.activeTotal} active / {totalUsersCount}{' '}
              total
            </span>
          </div>
          <p className="admin-users-page__subtext">
            Whitelist focal person signups, manage QMeR staff accounts, and issue one-time password
            resets.
          </p>
        </div>

        <div className="admin-users-page__header-actions">
          <Button
            variant="secondary"
            onClick={handleRefresh}
            disabled={loading}
            aria-label="Refresh user list"
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
          <Button variant="primary" onClick={openCreateModal}>
            <UserPlus size={16} aria-hidden="true" />
            <span>Add Staff Account</span>
          </Button>
        </div>
      </div>

      {/* Category Tabs: Focal Persons vs QMeR Staff */}
      <div className="admin-users-tabs" role="tablist" aria-label="Account categories">
        <button
          type="button"
          role="tab"
          aria-selected={isFocalTab}
          className={`admin-users-tab ${isFocalTab ? 'admin-users-tab--active' : ''}`}
          onClick={() => handleTabChange('focal_persons')}
        >
          <span>Focal Persons</span>
          <span className="admin-users-tab__count mono">{counts.focalTotal}</span>
          {counts.pendingFocal > 0 && (
            <span className="admin-users-tab__pending mono">{counts.pendingFocal} pending</span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={!isFocalTab}
          className={`admin-users-tab ${!isFocalTab ? 'admin-users-tab--active' : ''}`}
          onClick={() => handleTabChange('qmer_staff')}
        >
          <span>QMeR Staff</span>
          <span className="admin-users-tab__count mono">{counts.staffTotal}</span>
        </button>
      </div>

      {feedback && (
        <Alert
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </Alert>
      )}

      {loadError && (
        <Alert variant="error" title="Could not load user accounts">
          <div className="admin-users-error-row">
            <span>{loadError}</span>
            <Button variant="secondary" size="sm" onClick={handleRefresh}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      <div className="admin-users-toolbar">
        <div className="admin-users-search">
          <Search size={16} className="admin-users-search__icon" aria-hidden="true" />
          <input
            type="search"
            className="form-input admin-users-search__input"
            placeholder={
              isFocalTab
                ? 'Search focal person by name, @username, or facility...'
                : 'Search staff by name or @username...'
            }
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            aria-label={isFocalTab ? 'Search focal persons' : 'Search QMeR staff'}
          />
        </div>

        <div className="admin-users-filters">
          {!isFocalTab && (
            <select
              className="form-select admin-users-role-select"
              value={staffRoleFilter}
              onChange={(e) => {
                setStaffRoleFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by staff role"
            >
              {STAFF_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}

          <div className="admin-users-status-group" role="group" aria-label="Filter by status">
            {[
              { value: 'all', label: 'All' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'active', label: 'Active' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                className={`admin-users-filter-btn ${
                  statusFilter === option.value ? 'admin-users-filter-btn--active' : ''
                }`}
                onClick={() => {
                  setStatusFilter(option.value);
                  setPage(1);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="admin-users-surface admin-users-surface--padded">
          <LoadingSkeleton rows={6} height={24} />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          title={
            !hasActiveFilters
              ? isFocalTab
                ? 'No focal persons registered yet'
                : 'No QMeR staff accounts found'
              : 'No matching accounts'
          }
          description={
            !hasActiveFilters
              ? isFocalTab
                ? 'Hospital and RHU focal persons will appear here once they register an account.'
                : 'Add support staff or admin accounts to manage EMR issues.'
              : 'Try adjusting your search query or filters.'
          }
          action={
            !hasActiveFilters ? (
              !isFocalTab ? (
                <Button variant="primary" onClick={openCreateModal}>
                  Add Staff Account
                </Button>
              ) : undefined
            ) : (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="admin-users-surface admin-users-table-wrap">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>{isFocalTab ? 'Facility' : 'Role'}</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="admin-users-table__actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((account) => {
                  const displayName = getDisplayName(account);
                  const statusAllowed = canToggleStatus(account);
                  const resetAllowed = canResetPassword(account);
                  const isSelf = account.id === currentUser?.id;

                  return (
                    <tr key={account.id}>
                      <td>
                        <div className="user-identity-cell">
                          <div className="user-identity-cell__top">
                            <span className="user-identity-cell__name">{displayName}</span>
                            {isSelf && <span className="user-meta-tag">You</span>}
                            {account.must_change_password && (
                              <span className="user-meta-tag user-meta-tag--warning">
                                Reset Required
                              </span>
                            )}
                          </div>
                          <span className="user-identity-cell__username mono">
                            @{account.username}
                          </span>
                        </div>
                      </td>
                      <td>
                        {isFocalTab ? (
                          account.facility_name ? (
                            <div className="user-facility-cell">
                              <Building2
                                size={14}
                                className="user-facility-cell__icon"
                                aria-hidden="true"
                              />
                              <span>{account.facility_name}</span>
                            </div>
                          ) : (
                            <span className="user-facility-cell__empty">Unassigned</span>
                          )
                        ) : (
                          <span className={`role-pill role-pill--${account.role}`}>
                            {ROLE_LABELS[account.role] || account.role}
                          </span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`account-status-pill ${
                            account.is_active
                              ? 'account-status-pill--active'
                              : 'account-status-pill--inactive'
                          }`}
                        >
                          <span className="account-status-pill__dot" aria-hidden="true" />
                          {account.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="mono user-date-cell">{formatDate(account.created_at)}</td>
                      <td className="admin-users-table__actions-col">
                        <div className="user-row-actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(account)}
                            disabled={!canEditAccount(account)}
                            title={
                              !canEditAccount(account)
                                ? 'Only a Super Admin can edit a Super Admin account.'
                                : 'Edit user information'
                            }
                          >
                            <Pencil size={13} aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            variant={account.is_active ? 'ghost' : 'primary'}
                            size="sm"
                            className={account.is_active ? 'user-deactivate-btn' : ''}
                            onClick={() => openStatusModal(account)}
                            disabled={!statusAllowed}
                            title={getDisabledReason(
                              account,
                              account.is_active ? 'deactivate' : 'activate'
                            )}
                          >
                            {account.is_active ? (
                              <>
                                <UserX size={13} aria-hidden="true" />
                                <span>Deactivate</span>
                              </>
                            ) : (
                              <>
                                <UserCheck size={13} aria-hidden="true" />
                                <span>Activate</span>
                              </>
                            )}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openResetModal(account)}
                            disabled={!resetAllowed}
                            title={getDisabledReason(account, 'reset the password for')}
                          >
                            <KeyRound size={13} aria-hidden="true" />
                            <span>Reset Password</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Stack */}
          <div className="admin-users-card-list">
            {users.map((account) => {
              const displayName = getDisplayName(account);
              const statusAllowed = canToggleStatus(account);
              const resetAllowed = canResetPassword(account);
              const isSelf = account.id === currentUser?.id;

              return (
                <article key={account.id} className="user-card">
                  <div className="user-card__top">
                    <div className="user-identity-cell">
                      <div className="user-identity-cell__top">
                        <span className="user-card__name">{displayName}</span>
                        {isSelf && <span className="user-meta-tag">You</span>}
                      </div>
                      <span className="user-identity-cell__username mono">@{account.username}</span>
                    </div>
                    <span
                      className={`account-status-pill ${
                        account.is_active
                          ? 'account-status-pill--active'
                          : 'account-status-pill--inactive'
                      }`}
                    >
                      <span className="account-status-pill__dot" aria-hidden="true" />
                      {account.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {isFocalTab && (
                    <div className="user-card__facility">
                      <Building2
                        size={14}
                        className="user-facility-cell__icon"
                        aria-hidden="true"
                      />
                      <span>{account.facility_name || 'Unassigned facility'}</span>
                    </div>
                  )}

                  <div className="user-card__badges">
                    {!isFocalTab && (
                      <span className={`role-pill role-pill--${account.role}`}>
                        {ROLE_LABELS[account.role] || account.role}
                      </span>
                    )}
                    {account.must_change_password && (
                      <span className="user-meta-tag user-meta-tag--warning">Reset Required</span>
                    )}
                    <span className="user-card__date mono">
                      Added {formatDate(account.created_at)}
                    </span>
                  </div>

                  <div className="user-card__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditModal(account)}
                      disabled={!canEditAccount(account)}
                      title={
                        !canEditAccount(account)
                          ? 'Only a Super Admin can edit a Super Admin account.'
                          : 'Edit user information'
                      }
                    >
                      <Pencil size={13} aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant={account.is_active ? 'ghost' : 'primary'}
                      size="sm"
                      className={account.is_active ? 'user-deactivate-btn' : ''}
                      onClick={() => openStatusModal(account)}
                      disabled={!statusAllowed}
                      title={getDisabledReason(
                        account,
                        account.is_active ? 'deactivate' : 'activate'
                      )}
                    >
                      {account.is_active ? (
                        <>
                          <UserX size={13} aria-hidden="true" />
                          <span>Deactivate</span>
                        </>
                      ) : (
                        <>
                          <UserCheck size={13} aria-hidden="true" />
                          <span>Activate</span>
                        </>
                      )}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openResetModal(account)}
                      disabled={!resetAllowed}
                      title={getDisabledReason(account, 'reset the password for')}
                    >
                      <KeyRound size={13} aria-hidden="true" />
                      <span>Reset Password</span>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            disabled={loading}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </>
      )}

      {/* Create Staff Account Modal */}
      <Modal
        isOpen={createOpen && !confirmCreateOpen}
        title="Add Staff Account"
        onClose={closeCreateModal}
        footer={
          <>
            <Button variant="ghost" onClick={closeCreateModal} disabled={creating}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-staff-form"
              variant="primary"
              loading={creating}
            >
              Create Account
            </Button>
          </>
        }
      >
        {createError && (
          <Alert variant="error" title="Could not create account" onDismiss={() => setCreateError('')}>
            {createError}
          </Alert>
        )}

        <form id="create-staff-form" className="form-stack" onSubmit={handleCreateStaff} noValidate>
          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="staff-first-name" className="form-label">
                First Name <span className="form-label__required">*</span>
              </label>
              <input
                id="staff-first-name"
                type="text"
                maxLength={100}
                className={`form-input ${createFieldErrors.first_name ? 'form-input--error' : ''}`}
                placeholder="e.g., JUAN"
                value={createForm.first_name}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, first_name: e.target.value.toUpperCase() }))
                }
                disabled={creating}
                autoFocus
              />
              {createFieldErrors.first_name && (
                <span className="form-error">{createFieldErrors.first_name}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="staff-last-name" className="form-label">
                Last Name <span className="form-label__required">*</span>
              </label>
              <input
                id="staff-last-name"
                type="text"
                maxLength={100}
                className={`form-input ${createFieldErrors.last_name ? 'form-input--error' : ''}`}
                placeholder="e.g., DELA CRUZ"
                value={createForm.last_name}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, last_name: e.target.value.toUpperCase() }))
                }
                disabled={creating}
              />
              {createFieldErrors.last_name && (
                <span className="form-error">{createFieldErrors.last_name}</span>
              )}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="staff-middle-name" className="form-label">
              Middle Name <span className="form-hint">(Optional)</span>
            </label>
            <input
              id="staff-middle-name"
              type="text"
              maxLength={100}
              className="form-input"
              placeholder="Optional"
              value={createForm.middle_name}
              onChange={(e) =>
                setCreateForm((prev) => ({ ...prev, middle_name: e.target.value.toUpperCase() }))
              }
              disabled={creating}
            />
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="staff-username" className="form-label">
                Username <span className="form-label__required">*</span>
              </label>
              <input
                id="staff-username"
                type="text"
                maxLength={100}
                autoComplete="off"
                className={`form-input ${createFieldErrors.username ? 'form-input--error' : ''}`}
                placeholder="e.g., juan.support"
                value={createForm.username}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, username: e.target.value }))}
                disabled={creating}
              />
              {createFieldErrors.username && (
                <span className="form-error">{createFieldErrors.username}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="staff-role" className="form-label">
                Role <span className="form-label__required">*</span>
              </label>
              <select
                id="staff-role"
                className={`form-select ${createFieldErrors.role ? 'form-select--error' : ''}`}
                value={createForm.role}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, role: e.target.value }))}
                disabled={creating}
              >
                <option value="support">Support Staff</option>
                <option value="trainer">Trainer</option>
                <option value="admin">Admin</option>
              </select>
              {createFieldErrors.role && (
                <span className="form-error">{createFieldErrors.role}</span>
              )}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="staff-password" className="form-label">
              Initial Password <span className="form-label__required">*</span>
            </label>
            <div className="form-input-group">
              <input
                id="staff-password"
                type={showCreatePassword ? 'text' : 'password'}
                maxLength={128}
                autoComplete="new-password"
                className={`form-input ${createFieldErrors.password ? 'form-input--error' : ''}`}
                placeholder="At least 8 characters"
                value={createForm.password}
                onChange={(e) => setCreateForm((prev) => ({ ...prev, password: e.target.value }))}
                disabled={creating}
              />
              <button
                type="button"
                className="form-input-toggle"
                onClick={() => setShowCreatePassword((prev) => !prev)}
                aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showCreatePassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {createFieldErrors.password && (
              <span className="form-error">{createFieldErrors.password}</span>
            )}
            <span className="form-hint">
              Staff accounts are created active by default. Share credentials over a secure channel.
            </span>
          </div>
        </form>
      </Modal>

      {/* Confirm Create Staff Account */}
      <ConfirmDialog
        isOpen={confirmCreateOpen}
        title="Confirm Staff Account Creation"
        confirmLabel="Create Account"
        confirmVariant="primary"
        loading={creating}
        onCancel={() => setConfirmCreateOpen(false)}
        onConfirm={handleConfirmCreateStaff}
      >
        Create active <strong>{ROLE_LABELS[createForm.role] || createForm.role}</strong> account for{' '}
        <strong>
          {[createForm.first_name.trim(), createForm.middle_name.trim(), createForm.last_name.trim()]
            .filter(Boolean)
            .join(' ')}
        </strong>{' '}
        (<span className="mono">@{createForm.username.trim().toLowerCase()}</span>)?
      </ConfirmDialog>

      {/* Confirm Activate / Deactivate Modal */}
      <Modal
        isOpen={Boolean(statusTarget)}
        title={statusTarget?.is_active ? 'Deactivate Account' : 'Activate Account'}
        onClose={closeStatusModal}
        footer={
          <>
            <Button variant="ghost" onClick={closeStatusModal} disabled={updatingStatus}>
              Cancel
            </Button>
            <Button
              variant={statusTarget?.is_active ? 'danger' : 'primary'}
              onClick={handleConfirmStatusChange}
              loading={updatingStatus}
            >
              {statusTarget?.is_active ? 'Deactivate Account' : 'Activate Account'}
            </Button>
          </>
        }
      >
        {statusError && (
          <Alert variant="error" title="Update failed" onDismiss={() => setStatusError('')}>
            {statusError}
          </Alert>
        )}

        <p className="admin-modal-copy">
          {statusTarget?.is_active ? (
            <>
              Are you sure you want to deactivate{' '}
              <strong>{getDisplayName(statusTarget)}</strong> (
              <span className="mono">@{statusTarget?.username}</span>)? They will immediately lose
              access to the system until reactivated.
            </>
          ) : (
            <>
              Whitelist and activate <strong>{getDisplayName(statusTarget)}</strong> (
              <span className="mono">@{statusTarget?.username}</span>)? They will be able to sign
              in immediately.
            </>
          )}
        </p>
      </Modal>

      {/* Reset Password Modal (2-Step) */}
      <Modal
        isOpen={Boolean(resetTarget)}
        title={tempPassword ? 'Temporary Password Generated' : 'Reset User Password'}
        onClose={closeResetModal}
        footer={
          tempPassword ? (
            <Button variant="primary" onClick={closeResetModal}>
              Done
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={closeResetModal} disabled={resetting}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleConfirmResetPassword} loading={resetting}>
                Generate Temporary Password
              </Button>
            </>
          )
        }
      >
        {resetError && (
          <Alert variant="error" title="Reset failed" onDismiss={() => setResetError('')}>
            {resetError}
          </Alert>
        )}

        {tempPassword ? (
          <div className="temp-password-box">
            <Alert variant="warning" title="Shown once only">
              Copy and share this temporary password securely with{' '}
              <strong>{getDisplayName(resetTarget)}</strong>. It will not be shown again once you
              close this dialog, and they will be required to set a new password on their next
              sign-in.
            </Alert>

            <div className="temp-password-display">
              <code className="temp-password-display__value mono">{tempPassword}</code>
              <Button variant="secondary" size="sm" onClick={handleCopyTempPassword}>
                {copiedTemp ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : (
          <p className="admin-modal-copy">
            Generate a one-time temporary password for{' '}
            <strong>{getDisplayName(resetTarget)}</strong> (
            <span className="mono">@{resetTarget?.username}</span>)? Their current password will be
            replaced immediately, and they will be prompted to set a new password upon signing in.
          </p>
        )}
      </Modal>

      {/* Edit User Account Modal */}
      <Modal
        isOpen={Boolean(editTarget) && !confirmEditOpen}
        title="Edit User Account"
        onClose={closeEditModal}
        footer={
          <>
            <Button variant="ghost" onClick={closeEditModal} disabled={savingEdit}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-user-form"
              variant="primary"
              loading={savingEdit}
            >
              Save Changes
            </Button>
          </>
        }
      >
        {editError && (
          <Alert variant="error" title="Could not save changes" onDismiss={() => setEditError('')}>
            {editError}
          </Alert>
        )}

        <form id="edit-user-form" className="form-stack" onSubmit={handleEditSubmit} noValidate>
          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="edit-first-name" className="form-label">
                First Name <span className="form-label__required">*</span>
              </label>
              <input
                id="edit-first-name"
                type="text"
                maxLength={100}
                className={`form-input ${editFieldErrors.first_name ? 'form-input--error' : ''}`}
                value={editForm.first_name}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, first_name: e.target.value.toUpperCase() }))
                }
                disabled={savingEdit}
                autoFocus
              />
              {editFieldErrors.first_name && (
                <span className="form-error">{editFieldErrors.first_name}</span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="edit-last-name" className="form-label">
                Last Name <span className="form-label__required">*</span>
              </label>
              <input
                id="edit-last-name"
                type="text"
                maxLength={100}
                className={`form-input ${editFieldErrors.last_name ? 'form-input--error' : ''}`}
                value={editForm.last_name}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, last_name: e.target.value.toUpperCase() }))
                }
                disabled={savingEdit}
              />
              {editFieldErrors.last_name && (
                <span className="form-error">{editFieldErrors.last_name}</span>
              )}
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="edit-middle-name" className="form-label">
              Middle Name <span className="form-hint">(Optional)</span>
            </label>
            <input
              id="edit-middle-name"
              type="text"
              maxLength={100}
              className="form-input"
              placeholder="Optional"
              value={editForm.middle_name}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, middle_name: e.target.value.toUpperCase() }))
              }
              disabled={savingEdit}
            />
          </div>

          <div className="form-field">
            <label htmlFor="edit-username" className="form-label">
              Username <span className="form-label__required">*</span>
            </label>
            <input
              id="edit-username"
              type="text"
              maxLength={100}
              className={`form-input ${editFieldErrors.username ? 'form-input--error' : ''}`}
              value={editForm.username}
              onChange={(e) => setEditForm((prev) => ({ ...prev, username: e.target.value }))}
              disabled={savingEdit}
            />
            {editFieldErrors.username && (
              <span className="form-error">{editFieldErrors.username}</span>
            )}
          </div>

          {editTarget?.role === 'focal_person' && (
            <div className="form-field">
              <label htmlFor="edit-facility" className="form-label">
                Hospital / RHU <span className="form-label__required">*</span>
              </label>
              <select
                id="edit-facility"
                className={`form-select ${editFieldErrors.facility_id ? 'form-select--error' : ''}`}
                value={editForm.facility_id}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, facility_id: e.target.value }))
                }
                disabled={savingEdit}
              >
                <option value="">Select hospital or RHU</option>
                {facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.facility_name}
                  </option>
                ))}
              </select>
              {editFieldErrors.facility_id && (
                <span className="form-error">{editFieldErrors.facility_id}</span>
              )}
            </div>
          )}

          {['support', 'admin', 'trainer'].includes(editTarget?.role) &&
            editTarget?.id !== currentUser?.id && (
              <div className="form-field">
                <label htmlFor="edit-role" className="form-label">
                  Staff Role <span className="form-label__required">*</span>
                </label>
                <select
                  id="edit-role"
                  className="form-select"
                  value={editForm.role}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, role: e.target.value }))}
                  disabled={savingEdit}
                >
                  <option value="support">Support Staff</option>
                  <option value="trainer">Trainer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            )}
        </form>
      </Modal>

      {/* Confirm Edit User Account */}
      <ConfirmDialog
        isOpen={Boolean(editTarget) && confirmEditOpen}
        title="Confirm User Update"
        confirmLabel="Save Changes"
        confirmVariant="primary"
        loading={savingEdit}
        onCancel={() => setConfirmEditOpen(false)}
        onConfirm={handleConfirmSaveEdit}
      >
        Save updated details for{' '}
        <strong>
          {[editForm.first_name.trim(), editForm.middle_name.trim(), editForm.last_name.trim()]
            .filter(Boolean)
            .join(' ')}
        </strong>{' '}
        (<span className="mono">@{editForm.username.trim().toLowerCase()}</span>)?
      </ConfirmDialog>
    </div>
  );
}

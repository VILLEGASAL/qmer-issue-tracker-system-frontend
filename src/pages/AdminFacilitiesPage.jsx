import { useCallback, useEffect, useState } from 'react';
import { Building2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { ApiError, api } from '../api/client.js';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import './AdminFacilitiesPage.css';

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

export function AdminFacilitiesPage() {
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState(null); // { variant, title, message }

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'

  // Server-side pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({ activeCount: 0, totalCount: 0 });

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState(null);
  const [facilityNameInput, setFacilityNameInput] = useState('');
  const [facilityActiveInput, setFacilityActiveInput] = useState(true);
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete modal state
  const [deletingFacility, setDeletingFacility] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleteConflict, setDeleteConflict] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchCounts = useCallback(async (signal) => {
    try {
      const [allRes, activeRes] = await Promise.all([
        api.get('/api/v1/admin/facilities?include_inactive=true&page=1&page_size=1', { signal }),
        api.get('/api/v1/admin/facilities?include_inactive=true&is_active=true&page=1&page_size=1', {
          signal,
        }),
      ]);
      if (!signal?.aborted) {
        setCounts({
          totalCount: allRes?.total ?? 0,
          activeCount: activeRes?.total ?? 0,
        });
      }
    } catch {
      // Non-blocking: main list fetch handles error reporting
    }
  }, []);

  const fetchFacilities = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const params = new URLSearchParams({
          include_inactive: 'true',
          page: String(page),
          page_size: String(pageSize),
        });
        if (statusFilter === 'active') {
          params.set('is_active', 'true');
        } else if (statusFilter === 'inactive') {
          params.set('is_active', 'false');
        }
        if (debouncedSearch.trim()) {
          params.set('search', debouncedSearch.trim());
        }

        const data = await api.get(`/api/v1/admin/facilities?${params.toString()}`, { signal });
        const list = Array.isArray(data) ? data : data?.items || [];
        const nextTotal = typeof data?.total === 'number' ? data.total : list.length;
        const nextTotalPages = typeof data?.total_pages === 'number' ? data.total_pages : 1;

        setFacilities(list);
        setTotal(nextTotal);
        setTotalPages(nextTotalPages);

        if (page > nextTotalPages && nextTotalPages >= 1) {
          setPage(nextTotalPages);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Failed to load facilities.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, pageSize, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchFacilities(controller.signal);
    return () => controller.abort();
  }, [fetchFacilities]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCounts(controller.signal);
    return () => controller.abort();
  }, [fetchCounts]);

  function openCreateModal() {
    setEditingFacility(null);
    setFacilityNameInput('');
    setFacilityActiveInput(true);
    setEditorError('');
    setEditorOpen(true);
  }

  function openEditModal(facility) {
    setEditingFacility(facility);
    setFacilityNameInput(facility.facility_name);
    setFacilityActiveInput(Boolean(facility.is_active));
    setEditorError('');
    setEditorOpen(true);
  }

  function closeEditorModal() {
    if (saving) return;
    setEditorOpen(false);
    setConfirmSaveOpen(false);
    setEditingFacility(null);
    setEditorError('');
  }

  function handleSaveFacility(event) {
    event.preventDefault();
    setEditorError('');

    const trimmedName = facilityNameInput.trim();
    if (!trimmedName) {
      setEditorError('Facility name is required.');
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 255) {
      setEditorError('Facility name must be between 2 and 255 characters.');
      return;
    }

    setConfirmSaveOpen(true);
  }

  async function handleConfirmSaveFacility() {
    const trimmedName = facilityNameInput.trim().toUpperCase();
    setSaving(true);
    setEditorError('');
    try {
      if (editingFacility) {
        const updated = await api.patch(`/api/v1/admin/facilities/${editingFacility.id}`, {
          facility_name: trimmedName,
          is_active: facilityActiveInput,
        });
        setFeedback({
          variant: 'success',
          title: 'Facility updated',
          message: `"${updated.facility_name}" has been updated.`,
        });
      } else {
        const created = await api.post('/api/v1/admin/facilities', {
          facility_name: trimmedName,
          is_active: facilityActiveInput,
        });
        setFeedback({
          variant: 'success',
          title: 'Facility created',
          message: `"${created.facility_name}" has been added to the directory.`,
        });
      }
      setConfirmSaveOpen(false);
      setEditorOpen(false);
      setEditingFacility(null);
      fetchFacilities();
      fetchCounts();
    } catch (err) {
      setConfirmSaveOpen(false);
      setEditorError(err.message || 'Could not save facility.');
    } finally {
      setSaving(false);
    }
  }

  function openDeleteModal(facility) {
    setDeletingFacility(facility);
    setDeleteError('');
    setDeleteConflict(false);
  }

  function closeDeleteModal() {
    if (deleting) return;
    setDeletingFacility(null);
    setDeleteError('');
    setDeleteConflict(false);
  }

  async function handleConfirmDelete() {
    if (!deletingFacility) return;
    setDeleting(true);
    setDeleteError('');
    setDeleteConflict(false);

    try {
      await api.delete(`/api/v1/admin/facilities/${deletingFacility.id}`);
      const removedName = deletingFacility.facility_name;
      setDeletingFacility(null);
      fetchFacilities();
      fetchCounts();
      setFeedback({
        variant: 'success',
        title: 'Facility deleted',
        message: `"${removedName}" was permanently removed.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDeleteConflict(true);
      }
      setDeleteError(err.message || 'Could not delete facility.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeactivateInstead() {
    if (!deletingFacility) return;
    setDeleting(true);
    setDeleteError('');

    try {
      const updated = await api.patch(`/api/v1/admin/facilities/${deletingFacility.id}`, {
        is_active: false,
      });
      setDeletingFacility(null);
      setDeleteConflict(false);
      fetchFacilities();
      fetchCounts();
      setFeedback({
        variant: 'success',
        title: 'Facility deactivated',
        message: `"${updated.facility_name}" has been deactivated instead of deleted.`,
      });
    } catch (err) {
      setDeleteError(err.message || 'Could not deactivate facility.');
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters = Boolean(debouncedSearch.trim() || statusFilter !== 'all');

  return (
    <div className="facilities-page">
      <div className="facilities-page__header">
        <div className="facilities-page__title-group">
          <div className="facilities-page__title-row">
            <h2 className="facilities-page__heading">Hospitals &amp; RHUs</h2>
            <span className="facilities-page__count mono">
              {counts.activeCount} active / {counts.totalCount} total
            </span>
          </div>
          <p className="facilities-page__subtext">
            Manage official health facilities available during registration and issue reporting.
          </p>
        </div>

        <Button variant="primary" onClick={openCreateModal}>
          <Plus size={16} aria-hidden="true" />
          <span>Add Facility</span>
        </Button>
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
        <Alert variant="error" title="Could not load facilities">
          {loadError}
        </Alert>
      )}

      <div className="facilities-toolbar">
        <div className="facilities-search">
          <Search size={16} className="facilities-search__icon" aria-hidden="true" />
          <input
            type="search"
            className="form-input facilities-search__input"
            placeholder="Search facility name..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            aria-label="Search facilities"
          />
        </div>

        <div className="facilities-filter-group" role="group" aria-label="Filter by status">
          {['all', 'active', 'inactive'].map((value) => (
            <button
              key={value}
              type="button"
              className={`facilities-filter-btn ${
                statusFilter === value ? 'facilities-filter-btn--active' : ''
              }`}
              onClick={() => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              {value.charAt(0).toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="facilities-surface facilities-surface--padded">
          <LoadingSkeleton rows={5} height={22} />
        </div>
      ) : facilities.length === 0 ? (
        <EmptyState
          title={
            !hasActiveFilters ? 'No facilities registered yet' : 'No matching facilities found'
          }
          description={
            !hasActiveFilters
              ? 'Add your first Hospital or Rural Health Unit so facility staff can select it.'
              : 'Try adjusting your search query or status filter.'
          }
          action={
            !hasActiveFilters ? (
              <Button variant="primary" onClick={openCreateModal}>
                Add Facility
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedSearch('');
                  setStatusFilter('all');
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="facilities-surface facilities-table-wrap">
            <table className="facilities-table">
              <thead>
                <tr>
                  <th>Facility Name</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="facilities-table__actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {facilities.map((facility) => (
                  <tr key={facility.id}>
                    <td>
                      <div className="facility-name-cell">
                        <Building2 size={15} className="facility-name-cell__icon" aria-hidden="true" />
                        <span className="facility-name-cell__text">{facility.facility_name}</span>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`facility-status-pill ${
                          facility.is_active
                            ? 'facility-status-pill--active'
                            : 'facility-status-pill--inactive'
                        }`}
                      >
                        <span className="facility-status-pill__dot" aria-hidden="true" />
                        {facility.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="mono facility-date-cell">{formatDate(facility.created_at)}</td>
                    <td className="facilities-table__actions-col">
                      <div className="facility-row-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(facility)}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="facility-delete-btn"
                          onClick={() => openDeleteModal(facility)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Delete</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Stack */}
          <div className="facilities-card-list">
            {facilities.map((facility) => (
              <article key={facility.id} className="facility-card">
                <div className="facility-card__top">
                  <span className="facility-card__name">{facility.facility_name}</span>
                  <span
                    className={`facility-status-pill ${
                      facility.is_active
                        ? 'facility-status-pill--active'
                        : 'facility-status-pill--inactive'
                    }`}
                  >
                    <span className="facility-status-pill__dot" aria-hidden="true" />
                    {facility.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="facility-card__meta mono">
                  Added {formatDate(facility.created_at)}
                </div>
                <div className="facility-card__actions">
                  <Button variant="secondary" size="sm" onClick={() => openEditModal(facility)}>
                    <Pencil size={13} aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="facility-delete-btn"
                    onClick={() => openDeleteModal(facility)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>Delete</span>
                  </Button>
                </div>
              </article>
            ))}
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

      {/* Create / Edit Modal */}
      <Modal
        isOpen={editorOpen && !confirmSaveOpen}
        title={editingFacility ? 'Edit Facility' : 'Add Facility'}
        onClose={closeEditorModal}
        footer={
          <>
            <Button variant="ghost" onClick={closeEditorModal} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="facility-editor-form"
              variant="primary"
              loading={saving}
            >
              {editingFacility ? 'Save Changes' : 'Create Facility'}
            </Button>
          </>
        }
      >
        {editorError && (
          <Alert variant="error" title="Could not save" onDismiss={() => setEditorError('')}>
            {editorError}
          </Alert>
        )}

        <form id="facility-editor-form" className="form-stack" onSubmit={handleSaveFacility}>
          <div className="form-field">
            <label htmlFor="facility-name-input" className="form-label">
              Facility Name <span className="form-label__required">*</span>
            </label>
            <input
              id="facility-name-input"
              type="text"
              className="form-input"
              placeholder="e.g., RHU SAN MATEO OR PROVINCIAL HOSPITAL"
              value={facilityNameInput}
              onChange={(e) => setFacilityNameInput(e.target.value.toUpperCase())}
              disabled={saving}
              autoFocus
            />
          </div>

          <label className="facility-checkbox">
            <input
              type="checkbox"
              checked={facilityActiveInput}
              onChange={(e) => setFacilityActiveInput(e.target.checked)}
              disabled={saving}
            />
            <span>
              <strong>Active</strong> — visible in public registration and issue submission dropdowns
            </span>
          </label>
        </form>
      </Modal>

      {/* Confirm Create / Edit Facility */}
      <ConfirmDialog
        isOpen={confirmSaveOpen}
        title={editingFacility ? 'Confirm Facility Update' : 'Confirm New Facility'}
        confirmLabel={editingFacility ? 'Save Changes' : 'Create Facility'}
        confirmVariant="primary"
        loading={saving}
        onCancel={() => setConfirmSaveOpen(false)}
        onConfirm={handleConfirmSaveFacility}
      >
        {editingFacility ? (
          <>
            Save changes to <strong>{facilityNameInput.trim()}</strong> with status{' '}
            <strong>{facilityActiveInput ? 'Active' : 'Inactive'}</strong>?
          </>
        ) : (
          <>
            Add <strong>{facilityNameInput.trim()}</strong> to the official facilities directory as{' '}
            <strong>{facilityActiveInput ? 'Active' : 'Inactive'}</strong>?
          </>
        )}
      </ConfirmDialog>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingFacility)}
        title="Delete Facility"
        onClose={closeDeleteModal}
        footer={
          <>
            <Button variant="ghost" onClick={closeDeleteModal} disabled={deleting}>
              Cancel
            </Button>
            {deleteConflict && deletingFacility?.is_active ? (
              <Button variant="secondary" onClick={handleDeactivateInstead} loading={deleting}>
                Deactivate Instead
              </Button>
            ) : (
              <Button variant="danger" onClick={handleConfirmDelete} loading={deleting}>
                Delete Permanently
              </Button>
            )}
          </>
        }
      >
        {deleteError && (
          <Alert variant={deleteConflict ? 'warning' : 'error'} title="Delete blocked">
            {deleteError}
          </Alert>
        )}

        <p className="facility-delete-copy">
          Are you sure you want to permanently delete{' '}
          <strong>{deletingFacility?.facility_name}</strong>? This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

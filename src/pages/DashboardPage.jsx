import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Clock,
  Eye,
  Paperclip,
  RefreshCw,
  Search,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { OnlineStaffBar } from '../components/live/OnlineStaffBar.jsx';
import { IssueDetailInspector } from '../components/issues/IssueDetailInspector.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { Pagination } from '../components/ui/Pagination.jsx';
import { StaffSearchSelect } from '../components/ui/StaffSearchSelect.jsx';
import { StatusBadge } from '../components/ui/StatusBadge.jsx';
import {
  isAudioUnlocked,
  playAlertChime,
  subscribeAudioUnlock,
  unlockAudioContext,
} from '../utils/notificationSound.js';
import './DashboardPage.css';

const SOUND_STORAGE_KEY = 'qmer_dashboard_sound_enabled';

const KPI_CARDS = [
  { key: 'pending', label: 'Pending', modifier: 'pending' },
  { key: 'acknowledged', label: 'Acknowledged', modifier: 'acknowledged' },
  { key: 'currently_working', label: 'Currently Working', modifier: 'working' },
  { key: 'forwarded_to_programmers', label: 'Forwarded to Dev', modifier: 'forwarded' },
  { key: 'done', label: 'Done', modifier: 'done' },
];

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'currently_working', label: 'Currently Working' },
  { value: 'forwarded_to_programmers', label: 'Forwarded to Programmers' },
  { value: 'done', label: 'Done (Resolved)' },
];

const STATUS_LABELS = {
  pending: 'Pending',
  acknowledged: 'Acknowledged',
  currently_working: 'Currently Working',
  forwarded_to_programmers: 'Forwarded to Programmers',
  done: 'Done (Resolved)',
};

function computeStatsFromList(issueList) {
  const counts = {
    pending: 0,
    acknowledged: 0,
    currently_working: 0,
    forwarded_to_programmers: 0,
    done: 0,
    total: issueList.length,
  };
  for (const item of issueList) {
    if (counts[item.status] !== undefined) {
      counts[item.status] += 1;
    }
  }
  return counts;
}

function formatCompactTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { supportStaff, subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [issues, setIssues] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [stats, setStats] = useState({
    pending: 0,
    acknowledged: 0,
    currently_working: 0,
    forwarded_to_programmers: 0,
    done: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const isTrainer = user?.role === 'trainer';
  const canOperate =
    user?.role === 'support' || user?.role === 'admin' || isTrainer;
  const canForwardToProgrammers = user?.role === 'support' || user?.role === 'admin';
  const availableStatusOptions = useMemo(
    () =>
      canForwardToProgrammers
        ? STATUS_OPTIONS
        : STATUS_OPTIONS.filter((opt) => opt.value !== 'forwarded_to_programmers'),
    [canForwardToProgrammers]
  );
  const visibleKpiCards = useMemo(
    () =>
      isTrainer
        ? KPI_CARDS.filter((card) => card.key !== 'forwarded_to_programmers')
        : KPI_CARDS,
    [isTrainer]
  );
  const assignableStaff = useMemo(
    () =>
      isTrainer
        ? supportStaff.filter(
            (member) =>
              member.role === 'support' ||
              member.role === 'admin' ||
              String(member.id) === String(user?.id)
          )
        : supportStaff,
    [isTrainer, supportStaff, user?.id]
  );

  // Filters
  const [scopeFilter, setScopeFilter] = useState(() => (canOperate ? 'me' : 'all')); // 'me' | 'all' | 'unassigned'
  const [statusFilter, setStatusFilter] = useState('all');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Details modal state
  const [detailIssueId, setDetailIssueId] = useState(null);
  const [externalDetailIssue, setExternalDetailIssue] = useState(null);

  // Sound preference
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [audioUnlocked, setAudioUnlocked] = useState(() => isAudioUnlocked());
  const soundEnabledRef = useRef(soundEnabled);

  // Pending action confirmations
  const [pendingAction, setPendingAction] = useState(null);
  const [mutating, setMutating] = useState(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(soundEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    setAudioUnlocked(isAudioUnlocked());
    return subscribeAudioUnlock((unlocked) => {
      setAudioUnlocked(unlocked);
    });
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(id);
  }, [searchQuery]);

  const fetchDashboardData = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const params = new URLSearchParams({
          exclude_status: 'done',
          page: String(page),
          page_size: String(pageSize),
        });
        if (scopeFilter === 'me') params.set('assigned_to', 'me');
        if (scopeFilter === 'unassigned') params.set('assigned_to', 'unassigned');
        if (statusFilter !== 'all') params.set('status', statusFilter);
        if (urgentOnly) params.set('is_urgent', 'true');
        if (debouncedSearch) params.set('search', debouncedSearch);

        const [issueData, statsData] = await Promise.all([
          api.get(`/api/v1/issues?${params.toString()}`, { signal }),
          api.get('/api/v1/issues/stats', { signal }),
        ]);
        const list = Array.isArray(issueData) ? issueData : issueData?.items || [];
        setIssues(list);
        setTotal(typeof issueData?.total === 'number' ? issueData.total : list.length);
        setTotalPages(typeof issueData?.total_pages === 'number' ? issueData.total_pages : 1);
        setStats(statsData || computeStatsFromList(list));
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Failed to load support dashboard.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page, pageSize, scopeFilter, statusFilter, urgentOnly, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboardData(controller.signal);
    return () => controller.abort();
  }, [fetchDashboardData]);

  // Live WebSocket updates + reconnect recovery
  useEffect(() => {
    const unsubEvents = subscribeIssueEvents((payload) => {
      if (payload?.event === 'issue_created' && soundEnabledRef.current) {
        const incoming = payload?.issue;
        const assignedToMe =
          incoming && String(incoming.assigned_to_id || '') === String(user?.id || '');
        const isUnassigned = incoming && incoming.assigned_to_id === null;
        if (assignedToMe || (isUnassigned && !isTrainer)) {
          playAlertChime();
        }
      }
      fetchDashboardData();
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchDashboardData();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [subscribeIssueEvents, subscribeReconnect, fetchDashboardData, user?.id, isTrainer]);

  const activeTotalCount = Math.max(0, (stats.total || 0) - (stats.done || 0));
  const detailIssue = useMemo(() => {
    if (!detailIssueId) return null;
    const fromList = issues.find((item) => item.id === detailIssueId);
    if (fromList) return fromList;
    if (externalDetailIssue && externalDetailIssue.id === detailIssueId) {
      return externalDetailIssue;
    }
    return null;
  }, [issues, detailIssueId, externalDetailIssue]);

  // Deep-link from NotificationBell (?issue=58&code=ISS-0058)
  const targetIssueParam = searchParams.get('issue');
  const targetCodeParam = searchParams.get('code');
  useEffect(() => {
    if (!targetIssueParam) return undefined;
    const parsedId = Number(targetIssueParam);
    if (!Number.isFinite(parsedId) || parsedId <= 0) return undefined;

    setDetailIssueId(parsedId);

    const alreadyLoaded = issues.some((item) => item.id === parsedId);
    if (alreadyLoaded) return undefined;

    const controller = new AbortController();
    const lookupCode = targetCodeParam || `ISS-${String(parsedId).padStart(4, '0')}`;
    api
      .get(`/api/v1/issues?search=${encodeURIComponent(lookupCode)}&page=1&page_size=10`, {
        signal: controller.signal,
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.items || [];
        const match = list.find((item) => item.id === parsedId);
        if (match && !controller.signal.aborted) {
          setExternalDetailIssue(match);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      });

    return () => controller.abort();
  }, [targetIssueParam, targetCodeParam, issues]);

  function closeDetailModal() {
    setDetailIssueId(null);
    setExternalDetailIssue(null);
    if (searchParams.has('issue') || searchParams.has('code')) {
      setSearchParams({}, { replace: true });
    }
  }

  function handleRequestStatusChange(issue, nextStatus) {
    setPendingAction({
      type: 'status',
      issue,
      nextValue: nextStatus,
      label: STATUS_LABELS[nextStatus] || nextStatus,
    });
  }

  function handleRequestAssignChange(issue, nextAssigneeId) {
    const staffMember = supportStaff.find((m) => String(m.id) === String(nextAssigneeId));
    setPendingAction({
      type: 'assign',
      issue,
      nextValue: nextAssigneeId,
      label: staffMember
        ? staffMember.full_name || staffMember.username
        : 'Any Available (Unassigned)',
    });
  }

  async function handleConfirmPendingAction() {
    if (!pendingAction) return;
    const { type, issue, nextValue, label } = pendingAction;
    setMutating(true);

    try {
      let updated;
      if (type === 'status') {
        updated = await api.patch(`/api/v1/issues/${issue.id}/status`, { status: nextValue });
      } else {
        updated = await api.patch(`/api/v1/issues/${issue.id}/assign`, {
          assigned_to_id: nextValue,
        });
      }

      if (type === 'status' && nextValue === 'done' && detailIssueId === updated.id) {
        closeDetailModal();
      } else if (externalDetailIssue && externalDetailIssue.id === updated.id) {
        setExternalDetailIssue(updated);
      }
      setPendingAction(null);
      fetchDashboardData();
      setFeedback({
        variant: 'success',
        title:
          type === 'status'
            ? nextValue === 'done'
              ? `${updated.issue_code} resolved & archived`
              : `${updated.issue_code} status updated`
            : `${updated.issue_code} reassigned`,
        message:
          type === 'status'
            ? nextValue === 'done'
              ? 'Moved to Archived Issues automatically.'
              : `Status changed to ${label}.`
            : `Assigned to ${label}.`,
      });
    } catch (err) {
      setPendingAction(null);
      setFeedback({
        variant: 'error',
        title: 'Update failed',
        message: err.message || 'Could not update issue.',
      });
    } finally {
      setMutating(false);
    }
  }

  function clearFilters() {
    setScopeFilter(isTrainer ? 'me' : 'all');
    setStatusFilter('all');
    setUrgentOnly(false);
    setSearchQuery('');
    setDebouncedSearch('');
    setPage(1);
  }

  return (
    <div className="dashboard-page">
      {/* KPI Counter Strip */}
      <section className="dashboard-kpis" aria-label="Live issue counts">
        {visibleKpiCards.map((card) => {
          const isDoneCard = card.key === 'done';
          const isSelected = !isDoneCard && statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              className={`kpi-card kpi-card--${card.modifier} ${
                isSelected ? 'kpi-card--selected' : ''
              }`}
              onClick={() => {
                if (isDoneCard) {
                  navigate('/archived');
                } else {
                  setStatusFilter((prev) => (prev === card.key ? 'all' : card.key));
                  setPage(1);
                }
              }}
              aria-pressed={isSelected}
              title={isDoneCard ? 'View Archived Issues' : `Filter by ${card.label}`}
            >
              <span className="kpi-card__label">
                {isDoneCard ? 'Done (Archived)' : card.label}
              </span>
              <span className="kpi-card__value mono">{stats[card.key] ?? 0}</span>
            </button>
          );
        })}
      </section>

      <OnlineStaffBar />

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
        <Alert variant="error" title="Could not load issues">
          <div className="dashboard-error-row">
            <span>{loadError}</span>
            <Button variant="secondary" size="sm" onClick={() => fetchDashboardData()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* Toolbar */}
      <div className="dashboard-toolbar">
        <div className="dashboard-scope-group" role="group" aria-label="Filter issue scope">
          {canOperate && (
            <button
              type="button"
              className={`dashboard-scope-btn ${
                scopeFilter === 'me' ? 'dashboard-scope-btn--active' : ''
              }`}
              onClick={() => {
                setScopeFilter('me');
                setPage(1);
              }}
            >
              <span>Assigned to Me</span>
              {isTrainer && (
                <span className="dashboard-scope-btn__count mono">{activeTotalCount}</span>
              )}
            </button>
          )}

          {!isTrainer && (
            <>
              <button
                type="button"
                className={`dashboard-scope-btn ${
                  scopeFilter === 'all' ? 'dashboard-scope-btn--active' : ''
                }`}
                onClick={() => {
                  setScopeFilter('all');
                  setPage(1);
                }}
              >
                <span>All Issues</span>
                <span className="dashboard-scope-btn__count mono">{activeTotalCount}</span>
              </button>

              <button
                type="button"
                className={`dashboard-scope-btn ${
                  scopeFilter === 'unassigned' ? 'dashboard-scope-btn--active' : ''
                }`}
                onClick={() => {
                  setScopeFilter('unassigned');
                  setPage(1);
                }}
              >
                <span>Unassigned</span>
              </button>
            </>
          )}
        </div>

        <div className="dashboard-toolbar__right">
          <div className="dashboard-search">
            <Search size={15} className="dashboard-search__icon" aria-hidden="true" />
            <input
              type="search"
              className="form-input dashboard-search__input"
              placeholder="Search ISS-0001, facility, title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search issues"
            />
          </div>

          <select
            className="form-select dashboard-status-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="all">All Active Statuses</option>
            <option value="pending">Pending</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="currently_working">Currently Working</option>
            <option value="forwarded_to_programmers">Forwarded to Programmers</option>
          </select>

          <button
            type="button"
            className={`dashboard-urgent-toggle ${
              urgentOnly ? 'dashboard-urgent-toggle--active' : ''
            }`}
            onClick={() => {
              setUrgentOnly((prev) => !prev);
              setPage(1);
            }}
            aria-pressed={urgentOnly}
            title="Show only concerns marked as Urgent"
          >
            <AlertTriangle size={13} aria-hidden="true" />
            <span>Urgent Only</span>
          </button>

          <Button
            variant={soundEnabled && !audioUnlocked ? 'primary' : 'secondary'}
            size="sm"
            onClick={async () => {
              if (soundEnabled && !audioUnlocked) {
                await unlockAudioContext();
                await playAlertChime();
                return;
              }
              const nextEnabled = !soundEnabled;
              setSoundEnabled(nextEnabled);
              if (nextEnabled) {
                await unlockAudioContext();
                await playAlertChime();
              }
            }}
            title={
              soundEnabled && !audioUnlocked
                ? 'Click once to unlock browser audio after page refresh'
                : soundEnabled
                  ? 'Mute incoming concern chime'
                  : 'Enable and test incoming concern chime'
            }
          >
            {soundEnabled && !audioUnlocked ? (
              <>
                <Volume2 size={14} aria-hidden="true" />
                <span>Enable Sound</span>
              </>
            ) : soundEnabled ? (
              <>
                <Volume2 size={14} aria-hidden="true" />
                <span>Chime On</span>
              </>
            ) : (
              <>
                <VolumeX size={14} aria-hidden="true" />
                <span>Muted</span>
              </>
            )}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => fetchDashboardData()}
            disabled={loading}
            aria-label="Refresh dashboard"
          >
            <RefreshCw size={14} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Option 3: Structured 2-Column Card Grid */}
      {loading ? (
        <div className="dashboard-loading">
          <LoadingSkeleton rows={6} height={48} />
        </div>
      ) : issues.length === 0 ? (
        <EmptyState
          title={
            activeTotalCount === 0
              ? 'All caught up — no active concerns'
              : 'No matching concerns'
          }
          description={
            activeTotalCount === 0
              ? 'New EMR concerns submitted by focal persons will appear here automatically. Resolved concerns are stored in Archived Issues.'
              : 'Try adjusting your scope, status filter, or search query.'
          }
          action={
            activeTotalCount > 0 ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <section className="dashboard-card-grid" aria-label="Active concerns grid">
            {issues.map((issue) => {
            const isMine = String(issue.assigned_to_id) === String(user?.id);
            return (
              <article
                key={issue.id}
                className={`grid-issue-card grid-issue-card--${issue.status} ${
                  issue.is_urgent ? 'grid-issue-card--urgent' : ''
                }`}
              >
                <header className="grid-issue-card__header">
                  <div className="grid-issue-card__ids">
                    <span className="grid-issue-card__code mono">{issue.issue_code}</span>
                    {issue.is_urgent && (
                      <span className="grid-issue-card__urgent">
                        <AlertTriangle size={10} aria-hidden="true" />
                        <span>URGENT</span>
                      </span>
                    )}
                    <StatusBadge status={issue.status} />
                    {isMine && <span className="grid-issue-card__mine">Mine</span>}
                  </div>
                  <span className="grid-issue-card__time mono">
                    <Clock size={11} aria-hidden="true" />
                    <span>{formatCompactTime(issue.created_at)}</span>
                  </span>
                </header>

                <div className="grid-issue-card__body">
                  <h3 className="grid-issue-card__title">{issue.title}</h3>
                  <p className="grid-issue-card__desc">{issue.description}</p>

                  <div className="grid-issue-card__meta">
                    <span className="grid-issue-card__meta-item">
                      <Building2 size={12} aria-hidden="true" />
                      <strong>{issue.facility_name}</strong>
                    </span>
                    <span className="grid-issue-card__meta-item">
                      <User size={12} aria-hidden="true" />
                      <span>{issue.sender_name}</span>
                    </span>
                    {issue.attachments?.length > 0 && (
                      <span className="grid-issue-card__attach mono">
                        <Paperclip size={11} aria-hidden="true" />
                        <span>{issue.attachments.length}</span>
                      </span>
                    )}
                  </div>
                </div>

                <footer className="grid-issue-card__footer">
                  {canOperate ? (
                    <div className="grid-issue-card__selects">
                      <div className="grid-issue-card__control">
                        <label
                          htmlFor={`card-status-${issue.id}`}
                          className="grid-issue-card__control-label"
                        >
                          Update Status
                        </label>
                        <select
                          id={`card-status-${issue.id}`}
                          className="form-select grid-issue-card__select"
                          aria-label={`Update Status for ${issue.issue_code}`}
                          value={issue.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value;
                            if (nextStatus !== issue.status) {
                              handleRequestStatusChange(issue, nextStatus);
                            }
                          }}
                        >
                          {availableStatusOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid-issue-card__control">
                        <label
                          htmlFor={`card-reassign-${issue.id}`}
                          className="grid-issue-card__control-label"
                        >
                          Re-assign
                        </label>
                        <StaffSearchSelect
                          id={`card-reassign-${issue.id}`}
                          value={issue.assigned_to_id || ''}
                          staff={assignableStaff}
                          emptyLabel={isTrainer ? 'Forward to Any Support' : 'Any Available'}
                          ariaLabel={`Re-assign ${issue.issue_code}`}
                          compact
                          onChange={(nextAssigneeId) => {
                            if (nextAssigneeId !== (issue.assigned_to_id || null)) {
                              handleRequestAssignChange(issue, nextAssigneeId);
                            }
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <span className="grid-issue-card__readonly-assignee">
                      Assignee: <strong>{issue.assigned_to_name || 'Any Available'}</strong>
                    </span>
                  )}

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setDetailIssueId(issue.id)}
                  >
                    <Eye size={13} aria-hidden="true" />
                    <span>Details</span>
                  </Button>
                </footer>
              </article>
            );
          })}
          </section>

          <Pagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            disabled={loading}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </>
      )}

      {/* Full Details & Media Modal */}
      <Modal
        isOpen={Boolean(detailIssue) && !pendingAction}
        size="lg"
        title={detailIssue ? `${detailIssue.issue_code} — Concern Details` : 'Concern Details'}
        onClose={closeDetailModal}
      >
        {detailIssue && (
          <div className="dashboard-detail-modal">
            <IssueDetailInspector
              issue={detailIssue}
              supportStaff={assignableStaff}
              canOperate={canOperate}
              canForwardToProgrammers={canForwardToProgrammers}
              isAssignedToMe={String(detailIssue.assigned_to_id) === String(user?.id)}
              onRequestStatusChange={handleRequestStatusChange}
              onRequestAssignChange={handleRequestAssignChange}
              embedded
            />
          </div>
        )}
      </Modal>

      {/* Confirmation Dialog for Status / Reassignment */}
      <ConfirmDialog
        isOpen={Boolean(pendingAction)}
        title={
          pendingAction?.type === 'status' ? 'Confirm Status Update' : 'Confirm Issue Reassignment'
        }
        confirmLabel={pendingAction?.type === 'status' ? 'Update Status' : 'Reassign Issue'}
        confirmVariant="primary"
        loading={mutating}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleConfirmPendingAction}
      >
        {pendingAction?.type === 'status' ? (
          <>
            Update <strong className="mono">{pendingAction.issue.issue_code}</strong> (
            <strong>{pendingAction.issue.title}</strong>) to{' '}
            <strong>{pendingAction.label}</strong>?
          </>
        ) : pendingAction ? (
          <>
            Reassign <strong className="mono">{pendingAction.issue.issue_code}</strong> (
            <strong>{pendingAction.issue.title}</strong>) to{' '}
            <strong>{pendingAction.label}</strong>?
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

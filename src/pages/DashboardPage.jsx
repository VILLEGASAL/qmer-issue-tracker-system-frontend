import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Search, Volume2, VolumeX } from 'lucide-react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLiveStream } from '../context/LiveStreamContext.jsx';
import { RealtimeAlertBanner } from '../components/dashboard/RealtimeAlertBanner.jsx';
import { OnlineStaffBar } from '../components/live/OnlineStaffBar.jsx';
import { IssueCard } from '../components/issues/IssueCard.jsx';
import { Alert } from '../components/ui/Alert.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton.jsx';
import './DashboardPage.css';

const SOUND_STORAGE_KEY = 'qmer_dashboard_sound_enabled';

const KPI_CARDS = [
  { key: 'pending', label: 'Pending', modifier: 'pending' },
  { key: 'acknowledged', label: 'Acknowledged', modifier: 'acknowledged' },
  { key: 'currently_working', label: 'Currently Working', modifier: 'working' },
  { key: 'forwarded_to_programmers', label: 'Forwarded to Dev', modifier: 'forwarded' },
  { key: 'done', label: 'Done', modifier: 'done' },
];

const STATUS_LABELS = {
  pending: 'Pending',
  acknowledged: 'Acknowledged',
  currently_working: 'Currently Working',
  forwarded_to_programmers: 'Forwarded to Programmers',
  done: 'Done (Resolved)',
};

let sharedAudioCtx = null;

function getAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

async function unlockAudioContext() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch {
    // Ignore unlock failures before gesture
  }
}

async function playAlertChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1318.51];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.32, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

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

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { supportStaff, subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [issues, setIssues] = useState([]);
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

  const canOperate = user?.role === 'support' || user?.role === 'admin';

  // Filters
  const [scopeFilter, setScopeFilter] = useState(() => (canOperate ? 'me' : 'all')); // 'me' | 'all' | 'unassigned'
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Real-time alert banner + sound preference
  const [alertIssue, setAlertIssue] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);

  // Pending action confirmations
  const [pendingAction, setPendingAction] = useState(null);
  // { type: 'status' | 'assign', issue, nextValue, label }
  const [mutating, setMutating] = useState(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(soundEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [soundEnabled]);

  // Unlock browser Web Audio on the first user gesture so live WebSocket chimes can play
  useEffect(() => {
    const handleUnlock = () => {
      unlockAudioContext();
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  const fetchDashboardData = useCallback(async (signal) => {
    setLoading(true);
    setLoadError('');
    try {
      const [issueData, statsData] = await Promise.all([
        api.get('/api/v1/issues', { signal }),
        api.get('/api/v1/issues/stats', { signal }),
      ]);
      const list = Array.isArray(issueData) ? issueData : [];
      setIssues(list);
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
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchDashboardData(controller.signal);
    return () => controller.abort();
  }, [fetchDashboardData]);

  // Live WebSocket updates + reconnect recovery
  useEffect(() => {
    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming) return;

      setIssues((prev) => {
        const exists = prev.some((item) => item.id === incoming.id);
        const nextList = exists
          ? prev.map((item) => (item.id === incoming.id ? incoming : item))
          : [incoming, ...prev];
        setStats(computeStatsFromList(nextList));
        return nextList;
      });

      if (payload.event === 'issue_created') {
        setAlertIssue(incoming);
        if (soundEnabledRef.current) {
          playAlertChime();
        }
      }
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchDashboardData();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [subscribeIssueEvents, subscribeReconnect, fetchDashboardData]);

  // Active (non-archived) issues only; Done issues live on /archived
  const activeIssues = useMemo(
    () => issues.filter((issue) => issue.status !== 'done'),
    [issues]
  );

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeIssues.filter((issue) => {
      if (scopeFilter === 'me' && String(issue.assigned_to_id) !== String(user?.id)) {
        return false;
      }
      if (scopeFilter === 'unassigned' && issue.assigned_to_id !== null) {
        return false;
      }
      if (statusFilter !== 'all' && issue.status !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          issue.issue_code,
          issue.title,
          issue.description,
          issue.facility_name,
          issue.sender_name,
          issue.assigned_to_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activeIssues, scopeFilter, statusFilter, searchQuery, user?.id]);

  const assignedToMeCount = useMemo(
    () => activeIssues.filter((item) => String(item.assigned_to_id) === String(user?.id)).length,
    [activeIssues, user?.id]
  );

  const unassignedCount = useMemo(
    () => activeIssues.filter((item) => item.assigned_to_id === null).length,
    [activeIssues]
  );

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
      label: staffMember ? staffMember.full_name || staffMember.username : 'Any Available (Unassigned)',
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

      setIssues((prev) => {
        const nextList = prev.map((item) => (item.id === updated.id ? updated : item));
        setStats(computeStatsFromList(nextList));
        return nextList;
      });
      setPendingAction(null);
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
    setScopeFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  }

  return (
    <div className="dashboard-page">
      {alertIssue && (
        <RealtimeAlertBanner
          issue={alertIssue}
          isAssignedToMe={String(alertIssue.assigned_to_id) === String(user?.id)}
          onDismiss={() => setAlertIssue(null)}
        />
      )}

      {/* KPI Counter Strip */}
      <section className="dashboard-kpis" aria-label="Live issue counts">
        {KPI_CARDS.map((card) => {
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
              onClick={() => setScopeFilter('me')}
            >
              <span>Assigned to Me</span>
              <span className="dashboard-scope-btn__count mono">{assignedToMeCount}</span>
            </button>
          )}

          <button
            type="button"
            className={`dashboard-scope-btn ${
              scopeFilter === 'all' ? 'dashboard-scope-btn--active' : ''
            }`}
            onClick={() => setScopeFilter('all')}
          >
            <span>All Issues</span>
            <span className="dashboard-scope-btn__count mono">{activeIssues.length}</span>
          </button>

          <button
            type="button"
            className={`dashboard-scope-btn ${
              scopeFilter === 'unassigned' ? 'dashboard-scope-btn--active' : ''
            }`}
            onClick={() => setScopeFilter('unassigned')}
          >
            <span>Unassigned</span>
            <span className="dashboard-scope-btn__count mono">{unassignedCount}</span>
          </button>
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
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All Active Statuses</option>
            <option value="pending">Pending</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="currently_working">Currently Working</option>
            <option value="forwarded_to_programmers">Forwarded to Programmers</option>
          </select>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const nextEnabled = !soundEnabled;
              setSoundEnabled(nextEnabled);
              if (nextEnabled) {
                playAlertChime();
              }
            }}
            title={soundEnabled ? 'Mute incoming concern chime' : 'Enable and test incoming concern chime'}
          >
            {soundEnabled ? (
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

      {/* Live Issue Feed */}
      {loading ? (
        <div className="dashboard-loading">
          <LoadingSkeleton rows={5} height={56} />
        </div>
      ) : filteredIssues.length === 0 ? (
        <EmptyState
          title={activeIssues.length === 0 ? 'All caught up — no active concerns' : 'No matching concerns'}
          description={
            activeIssues.length === 0
              ? 'New EMR concerns submitted by focal persons and trainers will appear here automatically. Resolved concerns are stored in Archived Issues.'
              : 'Try adjusting your scope, status filter, or search query.'
          }
          action={
            activeIssues.length > 0 ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="dashboard-feed" aria-label="Live issue feed">
          {filteredIssues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              supportStaff={supportStaff}
              canOperate={canOperate}
              isAssignedToMe={String(issue.assigned_to_id) === String(user?.id)}
              onRequestStatusChange={handleRequestStatusChange}
              onRequestAssignChange={handleRequestAssignChange}
            />
          ))}
        </section>
      )}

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

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Building2, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLiveStream } from '../../context/LiveStreamContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx';
import { LoadingSkeleton } from '../ui/LoadingSkeleton.jsx';
import './NotificationBell.css';

const BELL_ROLES = new Set(['support', 'admin', 'super_admin']);

function formatTime(isoString) {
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

function isRelevantPending(issue, user) {
  if (!issue || issue.status !== 'pending' || !user) return false;
  if (user.role === 'super_admin') return true;
  return (
    issue.assigned_to_id === null ||
    String(issue.assigned_to_id) === String(user.id)
  );
}

export function NotificationBell() {
  const { user } = useAuth();
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [open, setOpen] = useState(false);
  const [pendingIssues, setPendingIssues] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [acknowledging, setAcknowledging] = useState(false);
  const [ackError, setAckError] = useState('');

  const wrapperRef = useRef(null);
  const isVisible = Boolean(user && BELL_ROLES.has(user.role));
  const canAcknowledge = user?.role === 'support' || user?.role === 'admin';

  const fetchPending = useCallback(
    async (signal) => {
      if (!isVisible) return;
      setLoading(true);
      setLoadError('');
      try {
        const data = await api.get('/api/v1/issues?status=pending', { signal });
        const list = Array.isArray(data) ? data : [];
        setPendingIssues(list.filter((item) => isRelevantPending(item, user)));
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Could not load notifications.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [isVisible, user]
  );

  useEffect(() => {
    if (!isVisible) return undefined;
    const controller = new AbortController();
    fetchPending(controller.signal);
    return () => controller.abort();
  }, [isVisible, fetchPending]);

  useEffect(() => {
    if (!isVisible) return undefined;

    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming) return;

      setPendingIssues((prev) => {
        const relevant = isRelevantPending(incoming, user);
        const exists = prev.some((item) => item.id === incoming.id);
        if (!relevant) {
          return exists ? prev.filter((item) => item.id !== incoming.id) : prev;
        }
        return exists
          ? prev.map((item) => (item.id === incoming.id ? incoming : item))
          : [incoming, ...prev];
      });
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchPending();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [isVisible, user, subscribeIssueEvents, subscribeReconnect, fetchPending]);

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return undefined;

    function handleMouseDown(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !confirmTarget) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, confirmTarget]);

  const sortedIssues = useMemo(() => {
    return [...pendingIssues].sort((a, b) => {
      const aMine = String(a.assigned_to_id) === String(user?.id);
      const bMine = String(b.assigned_to_id) === String(user?.id);
      if (aMine !== bMine) return aMine ? -1 : 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [pendingIssues, user?.id]);

  async function handleConfirmAcknowledge() {
    if (!confirmTarget) return;
    setAcknowledging(true);
    setAckError('');
    try {
      await api.patch(`/api/v1/issues/${confirmTarget.id}/status`, {
        status: 'acknowledged',
      });
      setPendingIssues((prev) => prev.filter((item) => item.id !== confirmTarget.id));
      setConfirmTarget(null);
    } catch (err) {
      setAckError(err.message || 'Could not acknowledge concern.');
    } finally {
      setAcknowledging(false);
    }
  }

  if (!isVisible) return null;

  const count = sortedIssues.length;
  const badgeText = count > 99 ? '99+' : String(count);

  return (
    <div className="notif-bell" ref={wrapperRef}>
      <button
        type="button"
        className={`notif-bell__trigger ${open ? 'notif-bell__trigger--open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${count} pending)`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={18} strokeWidth={2} aria-hidden="true" />
        {count > 0 && (
          <span className="notif-bell__badge mono" aria-hidden="true">
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-popover" role="dialog" aria-label="Pending concern notifications">
          <header className="notif-popover__header">
            <span className="notif-popover__title">Pending Concerns</span>
            <span className="notif-popover__count mono">{count}</span>
          </header>

          <div className="notif-popover__body">
            {loading && count === 0 ? (
              <div className="notif-popover__padded">
                <LoadingSkeleton rows={3} height={36} />
              </div>
            ) : loadError ? (
              <div className="notif-popover__error">
                <span>{loadError}</span>
                <Button variant="secondary" size="sm" onClick={() => fetchPending()}>
                  Retry
                </Button>
              </div>
            ) : count === 0 ? (
              <div className="notif-popover__empty">
                All caught up — no pending concerns right now.
              </div>
            ) : (
              <ul className="notif-popover__list">
                {sortedIssues.map((issue) => {
                  const isMine = String(issue.assigned_to_id) === String(user?.id);
                  return (
                    <li key={issue.id} className="notif-item">
                      <div className="notif-item__top">
                        <div className="notif-item__ids">
                          <span className="notif-item__code mono">{issue.issue_code}</span>
                          {isMine ? (
                            <span className="notif-item__tag notif-item__tag--mine">
                              Assigned to You
                            </span>
                          ) : issue.assigned_to_id === null ? (
                            <span className="notif-item__tag">Unassigned</span>
                          ) : null}
                        </div>
                        <span className="notif-item__time mono">
                          <Clock size={11} aria-hidden="true" />
                          <span>{formatTime(issue.created_at)}</span>
                        </span>
                      </div>

                      <div className="notif-item__summary">{issue.title}</div>

                      <div className="notif-item__footer">
                        <span className="notif-item__facility">
                          <Building2 size={12} aria-hidden="true" />
                          <span>{issue.facility_name}</span>
                        </span>

                        {canAcknowledge && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setAckError('');
                              setConfirmTarget(issue);
                            }}
                          >
                            <CheckCircle2 size={13} aria-hidden="true" />
                            <span>Acknowledge</span>
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        title="Confirm Acknowledgement"
        confirmLabel="Acknowledge"
        confirmVariant="primary"
        loading={acknowledging}
        error={ackError}
        onDismissError={() => setAckError('')}
        onCancel={() => {
          setConfirmTarget(null);
          setAckError('');
        }}
        onConfirm={handleConfirmAcknowledge}
      >
        Acknowledge <strong className="mono">{confirmTarget?.issue_code}</strong> (
        <strong>{confirmTarget?.title}</strong>) from{' '}
        <strong>{confirmTarget?.facility_name}</strong>?
      </ConfirmDialog>
    </div>
  );
}

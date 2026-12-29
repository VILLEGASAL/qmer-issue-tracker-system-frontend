import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  MessageSquare,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLiveStream } from '../../context/LiveStreamContext.jsx';
import { playAlertChime } from '../../utils/notificationSound.js';
import { Button } from '../ui/Button.jsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx';
import { LoadingSkeleton } from '../ui/LoadingSkeleton.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';
import './NotificationBell.css';

const STAFF_BELL_ROLES = new Set(['trainer', 'support', 'admin', 'super_admin']);
const REPORTER_BELL_ROLES = new Set(['focal_person']);
const MAX_REPORTER_NOTIFICATIONS = 30;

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
  if (user.role === 'trainer') {
    return String(issue.assigned_to_id) === String(user.id);
  }
  return (
    issue.assigned_to_id === null ||
    String(issue.assigned_to_id) === String(user.id)
  );
}

function getReporterStorageKey(userId) {
  return `qmer_reporter_notifications_${userId}`;
}

function getStaffReplyStorageKey(userId) {
  return `qmer_staff_reply_notifications_${userId}`;
}

function loadStoredNotifs(storageKey) {
  if (!storageKey) return [];
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredNotifs(storageKey, items) {
  if (!storageKey) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [open, setOpen] = useState(false);

  // Staff mode state (support / admin / super_admin)
  const [pendingIssues, setPendingIssues] = useState([]);
  const [staffReplyNotifs, setStaffReplyNotifs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [acknowledging, setAcknowledging] = useState(false);
  const [ackError, setAckError] = useState('');

  // Reporter mode state (focal_person)
  const [reporterNotifs, setReporterNotifs] = useState([]);

  const wrapperRef = useRef(null);
  const isStaffMode = Boolean(user && STAFF_BELL_ROLES.has(user.role));
  const isReporterMode = Boolean(user && REPORTER_BELL_ROLES.has(user.role));
  const isVisible = isStaffMode || isReporterMode;
  const canAcknowledge =
    user?.role === 'support' || user?.role === 'admin' || user?.role === 'trainer';

  // Hydrate persisted notifications on login/user change & prune deleted issues
  useEffect(() => {
    if (!user?.id) {
      setReporterNotifs([]);
      setStaffReplyNotifs([]);
      return undefined;
    }

    const controller = new AbortController();

    if (isReporterMode) {
      const stored = loadStoredNotifs(getReporterStorageKey(user.id));
      setReporterNotifs(stored);
      setStaffReplyNotifs([]);

      if (stored.length > 0) {
        api
          .get('/api/v1/issues?mine=true&page=1&page_size=100', { signal: controller.signal })
          .then((data) => {
            const list = Array.isArray(data) ? data : data?.items || [];
            const validIds = new Set(list.map((item) => Number(item.id)));
            setReporterNotifs((prev) => {
              const pruned = prev.filter((item) => validIds.has(Number(item.issue_id)));
              if (pruned.length !== prev.length) {
                saveStoredNotifs(getReporterStorageKey(user.id), pruned);
              }
              return pruned;
            });
          })
          .catch(() => {
            // Non-blocking
          });
      }
    } else if (isStaffMode) {
      const stored = loadStoredNotifs(getStaffReplyStorageKey(user.id)).filter((item) => !item.read);
      setStaffReplyNotifs(stored);
      setReporterNotifs([]);

      if (stored.length > 0) {
        Promise.all([
          api.get('/api/v1/issues?exclude_status=done&page=1&page_size=100', {
            signal: controller.signal,
          }),
          api.get('/api/v1/issues?mine=true&page=1&page_size=100', {
            signal: controller.signal,
          }),
        ])
          .then(([activeData, mineData]) => {
            const activeList = Array.isArray(activeData) ? activeData : activeData?.items || [];
            const mineList = Array.isArray(mineData) ? mineData : mineData?.items || [];
            const validIds = new Set(
              [...activeList, ...mineList].map((item) => Number(item.id))
            );
            setStaffReplyNotifs((prev) => {
              const pruned = prev.filter((item) => validIds.has(Number(item.issue_id)));
              if (pruned.length !== prev.length) {
                saveStoredNotifs(getStaffReplyStorageKey(user.id), pruned);
              }
              return pruned;
            });
          })
          .catch(() => {
            // Non-blocking
          });
      }
    }

    return () => controller.abort();
  }, [isReporterMode, isStaffMode, user?.id]);

  // Fetch pending concerns for staff roles
  const fetchPending = useCallback(
    async (signal) => {
      if (!isStaffMode) return;
      setLoading(true);
      setLoadError('');
      try {
        const data = await api.get('/api/v1/issues?status=pending&page=1&page_size=50', { signal });
        const list = Array.isArray(data) ? data : data?.items || [];
        setPendingIssues(list.filter((item) => isRelevantPending(item, user)));
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Could not load notifications.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [isStaffMode, user]
  );

  useEffect(() => {
    if (!isStaffMode) return undefined;
    const controller = new AbortController();
    fetchPending(controller.signal);
    return () => controller.abort();
  }, [isStaffMode, fetchPending]);

  // Live WebSocket subscriptions for both Staff and Reporter modes
  useEffect(() => {
    if (!isVisible || !user) return undefined;

    const unsubEvents = subscribeIssueEvents((payload) => {
      const incoming = payload?.issue;
      if (!incoming) return;

      // Handle live issue comment replies for both Staff and Reporter
      if (payload.event === 'issue_commented') {
        const comment = payload?.comment;
        if (!comment || String(comment.author_id) === String(user.id)) return;

        const timestamp = comment.created_at || new Date().toISOString();
        const uid = `comment-${comment.id}`;

        if (isReporterMode && String(incoming.reported_by_id) === String(user.id)) {
          const entry = {
            uid,
            kind: 'comment',
            issue_id: incoming.id,
            issue_code: incoming.issue_code,
            title: incoming.title,
            status: incoming.status,
            author_name: comment.author_name,
            comment_preview: comment.body,
            assigned_to_name: incoming.assigned_to_name || 'Any Available',
            timestamp,
            read: false,
          };
          setReporterNotifs((prev) => {
            if (prev.some((item) => item.uid === uid)) return prev;
            const next = [entry, ...prev].slice(0, MAX_REPORTER_NOTIFICATIONS);
            saveStoredNotifs(getReporterStorageKey(user.id), next);
            return next;
          });
          playAlertChime({ respectMute: true });
          return;
        }

        if (isStaffMode) {
          const isMySubmission = String(incoming.reported_by_id) === String(user.id);
          const isAssignedToMe = String(incoming.assigned_to_id) === String(user.id);
          const isRelevantStaff =
            user.role === 'super_admin' ||
            isAssignedToMe ||
            isMySubmission ||
            (user.role !== 'trainer' && incoming.assigned_to_id === null);
          if (!isRelevantStaff) return;

          const entry = {
            uid,
            kind: 'comment',
            issue_id: incoming.id,
            issue_code: incoming.issue_code,
            title: incoming.title,
            facility_name: incoming.facility_name,
            author_name: comment.author_name,
            comment_preview: comment.body,
            openInMyIssues: isMySubmission && !isAssignedToMe,
            timestamp,
            read: false,
          };
          setStaffReplyNotifs((prev) => {
            if (prev.some((item) => item.uid === uid)) return prev;
            const next = [entry, ...prev].slice(0, 20);
            saveStoredNotifs(getStaffReplyStorageKey(user.id), next);
            return next;
          });
          playAlertChime({ respectMute: true });
          return;
        }
        return;
      }

      if (isStaffMode) {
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

        // Play chime on ANY page when a new concern is submitted for this staff member
        if (
          payload.event === 'issue_created' &&
          String(incoming.reported_by_id || '') !== String(user.id)
        ) {
          const assignedToMe = String(incoming.assigned_to_id || '') === String(user.id);
          const isUnassigned = incoming.assigned_to_id === null;
          if (assignedToMe || (isUnassigned && user.role !== 'trainer')) {
            playAlertChime({ respectMute: true });
          }
        }

        // Play notification sound (and add clickable bell alert) when an issue is
        // reassigned/forwarded to this Support Staff, Admin, or Trainer.
        if (
          payload.event === 'issue_updated' &&
          payload.reassigned === true &&
          String(payload.reassigned_by_id || '') !== String(user.id)
        ) {
          const assignedToMe = String(incoming.assigned_to_id || '') === String(user.id);
          const forwardedToAnySupport =
            incoming.assigned_to_id === null &&
            (user.role === 'support' || user.role === 'admin');

          if (assignedToMe || forwardedToAnySupport) {
            playAlertChime({ respectMute: true });

            // If it isn't already in Pending Concerns, surface a clickable bell entry too.
            if (incoming.status !== 'pending') {
              const timestamp = incoming.updated_at || new Date().toISOString();
              const uid = `reassigned-${incoming.id}-${timestamp}`;
              const actorName = payload.reassigned_by_name || 'STAFF';
              const entry = {
                uid,
                kind: 'reassigned',
                issue_id: incoming.id,
                issue_code: incoming.issue_code,
                title: incoming.title,
                facility_name: incoming.facility_name,
                author_name: actorName,
                comment_preview: assignedToMe
                  ? 'ASSIGNED THIS CONCERN TO YOU'
                  : 'FORWARDED THIS CONCERN TO ANY AVAILABLE SUPPORT',
                timestamp,
                read: false,
              };
              setStaffReplyNotifs((prev) => {
                if (prev.some((item) => item.uid === uid)) return prev;
                const next = [entry, ...prev].slice(0, 20);
                saveStoredNotifs(getStaffReplyStorageKey(user.id), next);
                return next;
              });
            }
          }
        }

        // Notify Trainer / Support / Admin when someone updates a concern they submitted themselves
        if (
          payload.event === 'issue_updated' &&
          payload.attachment_uploaded !== true &&
          String(incoming.reported_by_id) === String(user.id) &&
          String(incoming.assigned_to_id || '') !== String(user.id) &&
          String(payload.reassigned_by_id || '') !== String(user.id)
        ) {
          const timestamp = incoming.updated_at || new Date().toISOString();
          const uid = `my-status-${incoming.id}-${incoming.status}-${incoming.assigned_to_id || 'none'}-${timestamp}`;
          const entry = {
            uid,
            kind: 'status',
            issue_id: incoming.id,
            issue_code: incoming.issue_code,
            title: incoming.title,
            status: incoming.status,
            assigned_to_name: incoming.assigned_to_name || 'Any Available',
            openInMyIssues: true,
            timestamp,
            read: false,
          };
          setStaffReplyNotifs((prev) => {
            if (prev.some((item) => item.uid === uid)) return prev;
            const next = [entry, ...prev].slice(0, 20);
            saveStoredNotifs(getStaffReplyStorageKey(user.id), next);
            return next;
          });
          playAlertChime({ respectMute: true });
        }
      }

      if (
        isReporterMode &&
        payload.event === 'issue_updated' &&
        payload.attachment_uploaded !== true &&
        String(incoming.reported_by_id) === String(user.id)
      ) {
        const timestamp = incoming.updated_at || new Date().toISOString();
        const dedupeKey = `${incoming.id}-${incoming.status}-${incoming.assigned_to_id || 'none'}-${timestamp}`;
        const entry = {
          uid: dedupeKey,
          kind: 'status',
          issue_id: incoming.id,
          issue_code: incoming.issue_code,
          title: incoming.title,
          status: incoming.status,
          assigned_to_name: incoming.assigned_to_name || 'Any Available',
          timestamp,
          read: false,
        };

        setReporterNotifs((prev) => {
          if (prev.some((item) => item.uid === dedupeKey)) {
            return prev;
          }
          const next = [entry, ...prev].slice(0, MAX_REPORTER_NOTIFICATIONS);
          saveStoredNotifs(getReporterStorageKey(user.id), next);
          return next;
        });

        playAlertChime();
      }
    });

    const unsubReconnect = subscribeReconnect(() => {
      if (isStaffMode) {
        fetchPending();
      }
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [
    isVisible,
    isStaffMode,
    isReporterMode,
    user,
    subscribeIssueEvents,
    subscribeReconnect,
    fetchPending,
  ]);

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

  const sortedPendingIssues = useMemo(() => {
    return [...pendingIssues].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [pendingIssues]);

  const unreadReporterCount = useMemo(
    () => reporterNotifs.filter((item) => !item.read).length,
    [reporterNotifs]
  );

  const unreadStaffReplyCount = useMemo(
    () => staffReplyNotifs.filter((item) => !item.read).length,
    [staffReplyNotifs]
  );

  // Combine pending concerns and unread staff replies sorted strictly newest-first
  const combinedStaffFeed = useMemo(() => {
    const unreadReplies = staffReplyNotifs
      .filter((reply) => !reply.read)
      .map((reply) => ({
        kind: 'reply',
        key: reply.uid,
        sortTime: new Date(reply.timestamp || 0).getTime(),
        data: reply,
      }));
    const pendingItems = sortedPendingIssues.map((issue) => ({
      kind: 'pending',
      key: `pending-${issue.id}`,
      sortTime: new Date(issue.created_at || 0).getTime(),
      data: issue,
    }));
    return [...unreadReplies, ...pendingItems].sort((a, b) => b.sortTime - a.sortTime);
  }, [staffReplyNotifs, sortedPendingIssues]);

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

  function handleMarkAllRead() {
    if (!user?.id) return;
    setReporterNotifs((prev) => {
      const next = prev.map((item) => ({ ...item, read: true }));
      saveStoredNotifs(getReporterStorageKey(user.id), next);
      return next;
    });
  }

  function handleClearReporterNotifs() {
    if (!user?.id) return;
    setReporterNotifs([]);
    saveStoredNotifs(getReporterStorageKey(user.id), []);
  }

  function handleOpenReporterNotif(item) {
    if (user?.id) {
      setReporterNotifs((prev) => {
        const next = prev.map((entry) =>
          entry.uid === item.uid ? { ...entry, read: true } : entry
        );
        saveStoredNotifs(getReporterStorageKey(user.id), next);
        return next;
      });
    }
    setOpen(false);
    if (item.kind === 'status' && item.status === 'done') {
      navigate('/archived');
      return;
    }
    const params = new URLSearchParams({ issue: String(item.issue_id) });
    if (item.issue_code) params.set('code', item.issue_code);
    if (item.kind === 'comment') params.set('replies', '1');
    navigate(`/my-issues?${params.toString()}`);
  }

  function handleOpenStaffReplyNotif(reply) {
    if (user?.id) {
      setStaffReplyNotifs((prev) => {
        const next = prev.filter((entry) => entry.uid !== reply.uid);
        saveStoredNotifs(getStaffReplyStorageKey(user.id), next);
        return next;
      });
    }
    setOpen(false);
    const params = new URLSearchParams({ issue: String(reply.issue_id) });
    if (reply.issue_code) params.set('code', reply.issue_code);
    if (reply.openInMyIssues) {
      if (reply.kind === 'status' && reply.status === 'done') {
        navigate('/archived');
        return;
      }
      if (reply.kind === 'comment') params.set('replies', '1');
      navigate(`/my-issues?${params.toString()}`);
      return;
    }
    navigate(`/dashboard?${params.toString()}`);
  }

  function handleOpenPendingIssue(issue) {
    setOpen(false);
    const params = new URLSearchParams({ issue: String(issue.id) });
    if (issue.issue_code) params.set('code', issue.issue_code);
    navigate(`/dashboard?${params.toString()}`);
  }

  function handleClearStaffReplyNotifs() {
    if (!user?.id) return;
    setStaffReplyNotifs([]);
    saveStoredNotifs(getStaffReplyStorageKey(user.id), []);
  }

  if (!isVisible) return null;

  const badgeCount = isStaffMode
    ? sortedPendingIssues.length + unreadStaffReplyCount
    : unreadReporterCount;
  const badgeText = badgeCount > 99 ? '99+' : String(badgeCount);

  return (
    <div className="notif-bell" ref={wrapperRef}>
      <button
        type="button"
        className={`notif-bell__trigger ${open ? 'notif-bell__trigger--open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          isStaffMode
            ? `Notifications (${badgeCount} pending)`
            : `Status updates (${badgeCount} unread)`
        }
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={18} strokeWidth={2} aria-hidden="true" />
        {badgeCount > 0 && (
          <span className="notif-bell__badge mono" aria-hidden="true">
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <div
          className="notif-popover"
          role="dialog"
          aria-label={isStaffMode ? 'Pending concern notifications' : 'Status update notifications'}
        >
          <header className="notif-popover__header">
            <div className="notif-popover__header-left">
              <span className="notif-popover__title">
                {isStaffMode ? 'Pending Concerns' : 'Status Updates'}
              </span>
              <span className="notif-popover__count mono">{badgeCount}</span>
            </div>

            <div className="notif-popover__header-actions">
              {isStaffMode && unreadStaffReplyCount > 0 && (
                <button
                  type="button"
                  className="notif-popover__header-btn"
                  onClick={handleClearStaffReplyNotifs}
                >
                  Clear replies
                </button>
              )}

              {isReporterMode && reporterNotifs.length > 0 && (
                <>
                  {unreadReporterCount > 0 && (
                    <button
                      type="button"
                      className="notif-popover__header-btn"
                      onClick={handleMarkAllRead}
                    >
                      <CheckCheck size={12} aria-hidden="true" />
                      <span>Mark read</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="notif-popover__header-btn"
                    onClick={handleClearReporterNotifs}
                  >
                    Clear
                  </button>
                </>
              )}

              <button
                type="button"
                className="notif-popover__close-btn"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                title="Close"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="notif-popover__body">
            {isStaffMode ? (
              loading && combinedStaffFeed.length === 0 ? (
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
              ) : combinedStaffFeed.length === 0 ? (
                <div className="notif-popover__empty">
                  All caught up — no pending concerns or new replies right now.
                </div>
              ) : (
                <ul className="notif-popover__list">
                  {combinedStaffFeed.map((entry) => {
                    if (entry.kind === 'reply') {
                      const reply = entry.data;
                      return (
                        <li
                          key={entry.key}
                          className="notif-item notif-item--clickable notif-item--unread"
                        >
                          <button
                            type="button"
                            className="notif-item__click-area"
                            onClick={() => handleOpenStaffReplyNotif(reply)}
                          >
                            <div className="notif-item__top">
                              <div className="notif-item__ids">
                                <span className="notif-item__unread-dot" aria-hidden="true" />
                                <span className="notif-item__code mono">{reply.issue_code}</span>
                                {reply.kind === 'status' ? (
                                  <StatusBadge status={reply.status} />
                                ) : (
                                  <span className="notif-item__tag notif-item__tag--reply">
                                    {reply.kind === 'reassigned' ? (
                                      <>
                                        <UserCheck size={10} aria-hidden="true" />
                                        <span>Forwarded</span>
                                      </>
                                    ) : (
                                      <>
                                        <MessageSquare size={10} aria-hidden="true" />
                                        <span>New Reply</span>
                                      </>
                                    )}
                                  </span>
                                )}
                              </div>
                              <span className="notif-item__time mono">
                                <Clock size={11} aria-hidden="true" />
                                <span>{formatTime(reply.timestamp)}</span>
                              </span>
                            </div>
                            <div className="notif-item__summary">{reply.title}</div>
                            {reply.kind === 'status' ? (
                              <div className="notif-item__footer">
                                <span className="notif-item__facility">
                                  <UserCheck size={12} aria-hidden="true" />
                                  <span>Handled by {reply.assigned_to_name}</span>
                                </span>
                              </div>
                            ) : (
                              <div className="notif-item__reply-preview">
                                <strong>{reply.author_name}:</strong> {reply.comment_preview}
                              </div>
                            )}
                          </button>
                        </li>
                      );
                    }

                    const issue = entry.data;
                    const isMine = String(issue.assigned_to_id) === String(user?.id);
                    return (
                      <li
                        key={entry.key}
                        className={`notif-item ${issue.is_urgent ? 'notif-item--urgent' : ''}`}
                      >
                        <button
                          type="button"
                          className="notif-item__click-area"
                          onClick={() => handleOpenPendingIssue(issue)}
                        >
                          <div className="notif-item__top">
                            <div className="notif-item__ids">
                              <span className="notif-item__code mono">{issue.issue_code}</span>
                              {issue.is_urgent && (
                                <span className="notif-item__tag notif-item__tag--urgent">
                                  <AlertTriangle size={10} aria-hidden="true" />
                                  <span>URGENT</span>
                                </span>
                              )}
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
                        </button>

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
              )
            ) : reporterNotifs.length === 0 ? (
              <div className="notif-popover__empty">
                No status updates yet — you&apos;ll be notified here as support responds.
              </div>
            ) : (
              <ul className="notif-popover__list">
                {reporterNotifs.map((item) => (
                  <li
                    key={item.uid}
                    className={`notif-item notif-item--clickable ${
                      !item.read ? 'notif-item--unread' : ''
                    }`}
                  >
                    <button
                      type="button"
                      className="notif-item__click-area"
                      onClick={() => handleOpenReporterNotif(item)}
                    >
                      <div className="notif-item__top">
                        <div className="notif-item__ids">
                          {!item.read && <span className="notif-item__unread-dot" aria-hidden="true" />}
                          <span className="notif-item__code mono">{item.issue_code}</span>
                          {item.kind === 'comment' ? (
                            <span className="notif-item__tag notif-item__tag--reply">
                              <MessageSquare size={10} aria-hidden="true" />
                              <span>New Reply</span>
                            </span>
                          ) : (
                            <StatusBadge status={item.status} />
                          )}
                        </div>
                        <span className="notif-item__time mono">
                          <Clock size={11} aria-hidden="true" />
                          <span>{formatTime(item.timestamp)}</span>
                        </span>
                      </div>

                      <div className="notif-item__summary">{item.title}</div>

                      {item.kind === 'comment' ? (
                        <div className="notif-item__reply-preview">
                          <strong>{item.author_name}:</strong> {item.comment_preview}
                        </div>
                      ) : (
                        <div className="notif-item__footer">
                          <span className="notif-item__facility">
                            <UserCheck size={12} aria-hidden="true" />
                            <span>Handled by {item.assigned_to_name}</span>
                          </span>
                        </div>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {isStaffMode && (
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
      )}
    </div>
  );
}

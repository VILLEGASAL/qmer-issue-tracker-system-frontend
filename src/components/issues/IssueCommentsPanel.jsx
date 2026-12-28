import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLiveStream } from '../../context/LiveStreamContext.jsx';
import { Button } from '../ui/Button.jsx';
import './IssueCommentsPanel.css';

const ROLE_LABELS = {
  support: 'SUPPORT',
  trainer: 'TRAINER',
  admin: 'ADMIN',
  super_admin: 'SUPER ADMIN',
  focal_person: 'REPORTER',
};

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

export function IssueCommentsPanel({ issue, readOnly = false }) {
  const { user } = useAuth();
  const { subscribeIssueEvents, subscribeReconnect } = useLiveStream();

  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const listEndRef = useRef(null);
  const issueId = issue?.id;

  const isArchived = issue?.status === 'done';
  const isSuperAdmin = user?.role === 'super_admin';
  const canReply = !readOnly && !isArchived && !isSuperAdmin;

  const fetchComments = useCallback(
    async (signal) => {
      if (!issueId) return;
      setLoading(true);
      setLoadError('');
      try {
        const data = await api.get(`/api/v1/issues/${issueId}/comments`, { signal });
        setComments(Array.isArray(data) ? data : []);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setLoadError(err.message || 'Could not load replies.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [issueId]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchComments(controller.signal);
    return () => controller.abort();
  }, [fetchComments]);

  useEffect(() => {
    if (!issueId) return undefined;

    const unsubEvents = subscribeIssueEvents((payload) => {
      if (payload?.event !== 'issue_commented') return;
      const incoming = payload?.comment;
      if (!incoming || Number(incoming.issue_id) !== Number(issueId)) return;

      setComments((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        return [...prev, incoming];
      });
    });

    const unsubReconnect = subscribeReconnect(() => {
      fetchComments();
    });

    return () => {
      unsubEvents();
      unsubReconnect();
    };
  }, [issueId, subscribeIssueEvents, subscribeReconnect, fetchComments]);

  useEffect(() => {
    if (comments.length > 0) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [comments.length]);

  async function handleSend(event) {
    event?.preventDefault();
    const cleaned = draft.trim().toUpperCase();
    if (!cleaned || sending || !canReply || !issueId) return;

    setSending(true);
    setSendError('');
    try {
      const created = await api.post(`/api/v1/issues/${issueId}/comments`, {
        body: cleaned,
      });
      setComments((prev) => {
        if (prev.some((item) => item.id === created.id)) return prev;
        return [...prev, created];
      });
      setDraft('');
    } catch (err) {
      setSendError(err.message || 'Could not send reply.');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      handleSend(event);
    }
  }

  return (
    <section className="comments-panel" aria-label="Replies and clarifications">
      <div className="comments-panel__header">
        <div className="comments-panel__title">
          <MessageSquare size={14} aria-hidden="true" />
          <span>Replies &amp; Clarifications</span>
        </div>
        <span className="comments-panel__count mono">{comments.length}</span>
      </div>

      {loadError ? (
        <div className="comments-panel__error">
          <span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={() => fetchComments()}>
            Retry
          </Button>
        </div>
      ) : loading ? (
        <div className="comments-panel__empty">Loading replies...</div>
      ) : comments.length === 0 ? (
        <div className="comments-panel__empty">
          No replies yet.{' '}
          {canReply
            ? 'Ask a follow-up question or share clarification below.'
            : 'No conversation history was recorded for this concern.'}
        </div>
      ) : (
        <div className="comments-panel__list" role="log" aria-live="polite">
          {comments.map((comment) => {
            const isMine = user && String(comment.author_id) === String(user.id);
            const roleLabel = ROLE_LABELS[comment.author_role] || 'USER';
            return (
              <div
                key={comment.id}
                className={`comment-bubble ${isMine ? 'comment-bubble--mine' : 'comment-bubble--other'}`}
              >
                <div className="comment-bubble__meta">
                  <span className="comment-bubble__author">
                    {isMine ? 'YOU' : comment.author_name}
                  </span>
                  <span className={`comment-bubble__role comment-bubble__role--${comment.author_role}`}>
                    {roleLabel}
                  </span>
                  <span className="comment-bubble__time mono">{formatTime(comment.created_at)}</span>
                </div>
                <p className="comment-bubble__body">{comment.body}</p>
              </div>
            );
          })}
          <div ref={listEndRef} />
        </div>
      )}

      {canReply ? (
        <form className="comments-panel__composer" onSubmit={handleSend}>
          {sendError && <span className="form-error">{sendError}</span>}
          <div className="comments-panel__input-row">
            <textarea
              rows={2}
              maxLength={2000}
              className="form-input comments-panel__textarea"
              placeholder="TYPE A QUESTION OR REPLY FOR CLARIFICATION..."
              value={draft}
              onChange={(e) => setDraft(e.target.value.toUpperCase())}
              onKeyDown={handleKeyDown}
              disabled={sending}
              aria-label="Write a reply"
            />
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="comments-panel__send-btn"
              loading={sending}
              disabled={!draft.trim()}
            >
              <Send size={14} aria-hidden="true" />
              <span>Send</span>
            </Button>
          </div>
        </form>
      ) : isArchived ? (
        <p className="comments-panel__readonly-note">
          This concern is marked Done (Archived). Replies are read-only.
        </p>
      ) : null}
    </section>
  );
}

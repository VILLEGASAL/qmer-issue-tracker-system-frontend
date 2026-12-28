import { AlertTriangle, ArrowLeft, Building2, Clock, User, UserCheck } from 'lucide-react';
import { StaffSearchSelect } from '../ui/StaffSearchSelect.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';
import { IssueCommentsPanel } from './IssueCommentsPanel.jsx';
import { MediaGallery } from './MediaGallery.jsx';
import './IssueDetailInspector.css';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'currently_working', label: 'Currently Working' },
  { value: 'forwarded_to_programmers', label: 'Forwarded to Programmers' },
  { value: 'done', label: 'Done (Resolved)' },
];

function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function IssueDetailInspector({
  issue,
  supportStaff = [],
  canOperate = false,
  canForwardToProgrammers = true,
  isAssignedToMe = false,
  onRequestStatusChange,
  onRequestAssignChange,
  onMobileBack,
  embedded = false,
}) {
  if (!issue) {
    return (
      <section className="issue-inspector issue-inspector--empty" aria-label="Issue details">
        <p className="issue-inspector__empty-text">
          Select a concern from the queue to inspect details, view attachments, and update status.
        </p>
      </section>
    );
  }

  return (
    <section
      className={`issue-inspector ${embedded ? 'issue-inspector--embedded' : ''}`}
      aria-label={`Details for ${issue.issue_code}`}
    >
      {onMobileBack && !embedded && (
        <button type="button" className="issue-inspector__back-btn" onClick={onMobileBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to queue</span>
        </button>
      )}

      <header className="issue-inspector__header">
        <div className="issue-inspector__identity">
          {!embedded && <span className="issue-inspector__code mono">{issue.issue_code}</span>}
          {issue.is_urgent && (
            <span className="issue-inspector__urgent-tag">
              <AlertTriangle size={11} aria-hidden="true" />
              <span>URGENT</span>
            </span>
          )}
          <StatusBadge status={issue.status} />
          {isAssignedToMe && <span className="issue-inspector__mine-tag">Assigned to Me</span>}
        </div>
        <span className="issue-inspector__time mono">
          <Clock size={12} aria-hidden="true" />
          <span>{formatTimestamp(issue.created_at)}</span>
        </span>
      </header>

      <div className="issue-inspector__body">
        <h3 className="issue-inspector__title">{issue.title}</h3>

        <div className="issue-inspector__meta-grid">
          <div className="issue-inspector__meta-cell">
            <span className="issue-inspector__meta-label">
              <Building2 size={12} aria-hidden="true" />
              <span>Hospital / RHU</span>
            </span>
            <span className="issue-inspector__meta-value">{issue.facility_name}</span>
          </div>

          <div className="issue-inspector__meta-cell">
            <span className="issue-inspector__meta-label">
              <User size={12} aria-hidden="true" />
              <span>Reported By</span>
            </span>
            <span className="issue-inspector__meta-value">{issue.sender_name}</span>
          </div>

          <div className="issue-inspector__meta-cell">
            <span className="issue-inspector__meta-label">
              <UserCheck size={12} aria-hidden="true" />
              <span>Assigned To</span>
            </span>
            <span className="issue-inspector__meta-value">
              {issue.assigned_to_name || 'Any Available'}
            </span>
          </div>
        </div>

        <div className="issue-inspector__section">
          <span className="issue-inspector__section-label">Description</span>
          <p className="issue-inspector__description">{issue.description}</p>
        </div>

        {(issue.acknowledged_at || issue.forwarded_at || issue.resolved_at) && (
          <div className="issue-inspector__milestones mono">
            {issue.acknowledged_at && (
              <span className="issue-inspector__milestone-pill">
                Acknowledged {formatTimestamp(issue.acknowledged_at)}
              </span>
            )}
            {issue.forwarded_at && (
              <span className="issue-inspector__milestone-pill">
                Forwarded {formatTimestamp(issue.forwarded_at)}
              </span>
            )}
            {issue.resolved_at && (
              <span className="issue-inspector__milestone-pill">
                Resolved {formatTimestamp(issue.resolved_at)}
              </span>
            )}
          </div>
        )}

        {issue.attachments?.length > 0 && (
          <div className="issue-inspector__section">
            <span className="issue-inspector__section-label">
              Attachments ({issue.attachments.length})
            </span>
            <MediaGallery attachments={issue.attachments} />
          </div>
        )}

        <IssueCommentsPanel issue={issue} />
      </div>

      {canOperate && (
        <footer className="issue-inspector__controls">
          <div className="issue-inspector__control-group">
            <label htmlFor={`inspector-status-${issue.id}`} className="issue-inspector__control-label">
              Update Status
            </label>
            <select
              id={`inspector-status-${issue.id}`}
              className="form-select issue-inspector__select"
              value={issue.status}
              onChange={(e) => {
                const nextStatus = e.target.value;
                if (nextStatus !== issue.status) {
                  onRequestStatusChange?.(issue, nextStatus);
                }
              }}
            >
              {STATUS_OPTIONS.filter(
                (opt) => canForwardToProgrammers || opt.value !== 'forwarded_to_programmers'
              ).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="issue-inspector__control-group">
            <label htmlFor={`inspector-assign-${issue.id}`} className="issue-inspector__control-label">
              Re-assign
            </label>
            <StaffSearchSelect
              id={`inspector-assign-${issue.id}`}
              value={issue.assigned_to_id || ''}
              staff={supportStaff}
              emptyLabel={canForwardToProgrammers ? 'Any Available (Unassigned)' : 'Forward to Any Support'}
              ariaLabel={`Re-assign ${issue.issue_code}`}
              onChange={(nextAssigneeId) => {
                if (nextAssigneeId !== (issue.assigned_to_id || null)) {
                  onRequestAssignChange?.(issue, nextAssigneeId);
                }
              }}
            />
          </div>
        </footer>
      )}
    </section>
  );
}

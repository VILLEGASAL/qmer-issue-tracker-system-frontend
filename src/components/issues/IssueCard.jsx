import { Building2, Clock, User, UserCheck } from 'lucide-react';
import { StatusBadge } from '../ui/StatusBadge.jsx';
import { MediaGallery } from './MediaGallery.jsx';
import './IssueCard.css';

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

export function IssueCard({
  issue,
  supportStaff = [],
  canOperate = false,
  isAssignedToMe = false,
  onRequestStatusChange,
  onRequestAssignChange,
}) {
  return (
    <article
      className={`issue-card ${issue.status === 'pending' ? 'issue-card--pending' : ''} ${
        isAssignedToMe ? 'issue-card--mine' : ''
      }`}
    >
      <header className="issue-card__header">
        <div className="issue-card__identity">
          <span className="issue-card__code mono">{issue.issue_code}</span>
          <StatusBadge status={issue.status} />
          {isAssignedToMe && <span className="issue-card__mine-tag">Assigned to Me</span>}
        </div>
        <span className="issue-card__time mono">
          <Clock size={12} aria-hidden="true" />
          <span>{formatTimestamp(issue.created_at)}</span>
        </span>
      </header>

      <div className="issue-card__body">
        <h3 className="issue-card__title">{issue.title}</h3>
        <p className="issue-card__description">{issue.description}</p>

        <div className="issue-card__meta">
          <span className="issue-card__meta-item">
            <Building2 size={13} className="issue-card__meta-icon" aria-hidden="true" />
            <strong>{issue.facility_name}</strong>
          </span>
          <span className="issue-card__meta-item">
            <User size={13} className="issue-card__meta-icon" aria-hidden="true" />
            <span>Reported by {issue.sender_name}</span>
          </span>
          <span className="issue-card__meta-item">
            <UserCheck size={13} className="issue-card__meta-icon" aria-hidden="true" />
            <span>Assignee: {issue.assigned_to_name || 'Any Available'}</span>
          </span>
        </div>

        {(issue.acknowledged_at || issue.forwarded_at || issue.resolved_at) && (
          <div className="issue-card__milestones mono">
            {issue.acknowledged_at && (
              <span>Acknowledged {formatTimestamp(issue.acknowledged_at)}</span>
            )}
            {issue.forwarded_at && <span>Forwarded {formatTimestamp(issue.forwarded_at)}</span>}
            {issue.resolved_at && <span>Resolved {formatTimestamp(issue.resolved_at)}</span>}
          </div>
        )}

        <MediaGallery attachments={issue.attachments} />
      </div>

      {canOperate && (
        <footer className="issue-card__controls">
          <div className="issue-card__control-group">
            <label htmlFor={`status-${issue.id}`} className="issue-card__control-label">
              Status
            </label>
            <select
              id={`status-${issue.id}`}
              className="form-select issue-card__select"
              value={issue.status}
              onChange={(e) => {
                const nextStatus = e.target.value;
                if (nextStatus !== issue.status) {
                  onRequestStatusChange?.(issue, nextStatus);
                }
              }}
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="issue-card__control-group">
            <label htmlFor={`assign-${issue.id}`} className="issue-card__control-label">
              Assigned To
            </label>
            <select
              id={`assign-${issue.id}`}
              className="form-select issue-card__select"
              value={issue.assigned_to_id || ''}
              onChange={(e) => {
                const nextAssigneeId = e.target.value || null;
                if (nextAssigneeId !== (issue.assigned_to_id || null)) {
                  onRequestAssignChange?.(issue, nextAssigneeId);
                }
              }}
            >
              <option value="">Any Available (Unassigned)</option>
              {supportStaff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.is_online ? '● ' : '○ '}
                  {member.full_name || member.username}
                </option>
              ))}
            </select>
          </div>
        </footer>
      )}
    </article>
  );
}

import { BellRing, Building2, X } from 'lucide-react';
import './RealtimeAlertBanner.css';

export function RealtimeAlertBanner({ issue, isAssignedToMe = false, onDismiss }) {
  if (!issue) return null;

  return (
    <div className="realtime-banner" role="alert" aria-live="assertive">
      <div className="realtime-banner__icon-wrap" aria-hidden="true">
        <BellRing size={18} />
      </div>

      <div className="realtime-banner__content">
        <div className="realtime-banner__top">
          <span className="realtime-banner__label">New Concern Received</span>
          <span className="realtime-banner__code mono">{issue.issue_code}</span>
          {isAssignedToMe && <span className="realtime-banner__mine">Assigned to You</span>}
        </div>
        <div className="realtime-banner__title">{issue.title}</div>
        <div className="realtime-banner__meta">
          <span className="realtime-banner__meta-item">
            <Building2 size={12} aria-hidden="true" />
            <span>{issue.facility_name}</span>
          </span>
          <span>Reported by {issue.sender_name}</span>
          <span>Assignee: {issue.assigned_to_name || 'Any Available'}</span>
        </div>
      </div>

      <button
        type="button"
        className="realtime-banner__dismiss"
        onClick={onDismiss}
        aria-label="Dismiss alert"
      >
        <X size={16} />
      </button>
    </div>
  );
}

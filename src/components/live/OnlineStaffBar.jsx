import { Radio, RefreshCw } from 'lucide-react';
import { useLiveStream } from '../../context/LiveStreamContext.jsx';
import { Button } from '../ui/Button.jsx';
import './OnlineStaffBar.css';

export function OnlineStaffBar({ onlineOnly = false }) {
  const { supportStaff, onlineCount, staffLoading, staffError, refreshSupportStaff } =
    useLiveStream();

  const visibleStaff = onlineOnly
    ? supportStaff.filter((member) => member.is_online)
    : supportStaff;

  return (
    <section className="online-staff-bar" aria-label="Online support staff">
      <div className="online-staff-bar__header">
        <div className="online-staff-bar__label">
          <Radio size={14} className="online-staff-bar__icon" aria-hidden="true" />
          <span>Support Staff Presence</span>
        </div>
        <span className="online-staff-bar__count mono">
          {onlineCount} / {supportStaff.length} online
        </span>
      </div>

      {staffLoading && supportStaff.length === 0 ? (
        <div className="online-staff-bar__skeletons" aria-hidden="true">
          <span className="online-staff-bar__skeleton-pill" />
          <span className="online-staff-bar__skeleton-pill" />
          <span className="online-staff-bar__skeleton-pill" />
        </div>
      ) : staffError ? (
        <div className="online-staff-bar__error">
          <span>{staffError}</span>
          <Button variant="ghost" size="sm" onClick={refreshSupportStaff}>
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : visibleStaff.length === 0 ? (
        <p className="online-staff-bar__empty">
          No support staff currently online — you can still submit concerns to{' '}
          <strong>Any Available</strong>.
        </p>
      ) : (
        <div className="online-staff-bar__list">
          {visibleStaff.map((member) => (
            <span
              key={member.id}
              className={`staff-chip ${member.is_online ? 'staff-chip--online' : 'staff-chip--offline'}`}
              title={`${member.full_name || member.username} (${member.is_online ? 'Online' : 'Offline'})`}
            >
              <span className="staff-chip__dot" aria-hidden="true" />
              <span className="staff-chip__name">{member.full_name || member.username}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

import { useMemo } from 'react';
import { Radio, RefreshCw } from 'lucide-react';
import { useLiveStream } from '../../context/LiveStreamContext.jsx';
import { Button } from '../ui/Button.jsx';
import './OnlineStaffBar.css';

const ROLE_LABELS = {
  support: 'SUPPORT STAFF',
  trainer: 'TRAINER',
  admin: 'ADMIN',
  super_admin: 'SUPER ADMIN',
};

function getInitials(name, username) {
  const source = (name || username || '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function OnlineStaffBar({ onlineOnly = false }) {
  const { supportStaff, onlineCount, staffLoading, staffError, refreshSupportStaff } =
    useLiveStream();

  const visibleStaff = useMemo(() => {
    const sorted = [...supportStaff].sort((a, b) => {
      if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
      const nameA = (a.full_name || a.username || '').toLowerCase();
      const nameB = (b.full_name || b.username || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });
    return onlineOnly ? sorted.filter((member) => member.is_online) : sorted;
  }, [supportStaff, onlineOnly]);

  return (
    <section className="presence-panel" aria-label="Support staff availability">
      <div className="presence-panel__header">
        <div className="presence-panel__title-group">
          <div className="presence-panel__heading">
            <Radio size={15} className="presence-panel__icon" aria-hidden="true" />
            <span>Support Staff Availability</span>
          </div>
          <span
            className={`presence-panel__summary-pill mono ${
              onlineCount > 0 ? 'presence-panel__summary-pill--active' : ''
            }`}
          >
            <span className="presence-panel__summary-dot" aria-hidden="true" />
            {onlineCount} / {supportStaff.length} Online
          </span>
        </div>
      </div>

      {staffLoading && supportStaff.length === 0 ? (
        <div className="presence-track" aria-hidden="true">
          <div className="presence-card-skeleton" />
          <div className="presence-card-skeleton" />
          <div className="presence-card-skeleton" />
          <div className="presence-card-skeleton" />
        </div>
      ) : staffError ? (
        <div className="presence-panel__error">
          <span>{staffError}</span>
          <Button variant="ghost" size="sm" onClick={refreshSupportStaff}>
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      ) : visibleStaff.length === 0 ? (
        <div className="presence-panel__empty">
          <p>
            No support staff are currently online — concerns can still be submitted to{' '}
            <strong>Any Available</strong>.
          </p>
        </div>
      ) : (
        <div className="presence-track" role="list">
          {visibleStaff.map((member) => {
            const displayName = member.full_name || member.username || 'SUPPORT STAFF';
            const initials = getInitials(member.full_name, member.username);
            const roleLabel = ROLE_LABELS[member.role] || 'SUPPORT STAFF';
            const isOnline = Boolean(member.is_online);

            return (
              <article
                key={member.id}
                role="listitem"
                className={`presence-card ${
                  isOnline ? 'presence-card--online' : 'presence-card--offline'
                }`}
                title={`${displayName} — ${isOnline ? 'Online' : 'Offline'}`}
              >
                <div className="presence-card__avatar-wrap">
                  <div className="presence-card__avatar" aria-hidden="true">
                    {initials}
                  </div>
                  <span
                    className={`presence-card__dot ${
                      isOnline ? 'presence-card__dot--online' : 'presence-card__dot--offline'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                <div className="presence-card__info">
                  <div className="presence-card__name">{displayName}</div>
                  <div className="presence-card__meta">
                    <span className="presence-card__role">{roleLabel}</span>
                    <span
                      className={`presence-card__badge ${
                        isOnline ? 'presence-card__badge--online' : 'presence-card__badge--offline'
                      }`}
                    >
                      <span className="presence-card__badge-dot" aria-hidden="true" />
                      {isOnline ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

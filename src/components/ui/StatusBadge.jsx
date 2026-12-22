import './StatusBadge.css';

const STATUS_META = {
  pending: {
    label: 'Pending',
    modifier: 'pending',
  },
  acknowledged: {
    label: 'Acknowledged',
    modifier: 'acknowledged',
  },
  currently_working: {
    label: 'Currently Working',
    modifier: 'working',
  },
  forwarded_to_programmers: {
    label: 'Forwarded to Programmers',
    modifier: 'forwarded',
  },
  done: {
    label: 'Done',
    modifier: 'done',
  },
};

export function StatusBadge({ status, className = '' }) {
  const meta = STATUS_META[status] || {
    label: status || 'Unknown',
    modifier: 'default',
  };

  return (
    <span className={`status-badge status-badge--${meta.modifier} ${className}`.trim()}>
      <span className="status-badge__dot" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

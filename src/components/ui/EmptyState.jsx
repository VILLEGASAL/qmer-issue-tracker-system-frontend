import './EmptyState.css';

export function EmptyState({ title, description, action, className = '' }) {
  return (
    <div className={`ui-empty ${className}`.trim()}>
      <h3 className="ui-empty__title">{title}</h3>
      {description && <p className="ui-empty__description">{description}</p>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  );
}

import './LoadingSkeleton.css';

export function LoadingSkeleton({
  rows = 3,
  height = 16,
  className = '',
}) {
  return (
    <div className={`ui-skeleton-group ${className}`.trim()} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="ui-skeleton-bar"
          style={{
            height: `${height}px`,
            width: index === rows - 1 && rows > 1 ? '72%' : '100%',
          }}
        />
      ))}
    </div>
  );
}

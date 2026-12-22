import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import './Alert.css';

export function Alert({
  variant = 'info',
  title,
  children,
  onDismiss,
  autoDismissMs = 5000,
  className = '',
}) {
  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!onDismiss || !autoDismissMs || autoDismissMs <= 0) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      onDismissRef.current?.();
    }, autoDismissMs);

    return () => window.clearTimeout(timerId);
  }, [Boolean(onDismiss), autoDismissMs, variant, title, children]);

  return (
    <div role={role} className={`ui-alert ui-alert--${variant} ${className}`.trim()}>
      <div className="ui-alert__body">
        {title && <div className="ui-alert__title">{title}</div>}
        {children && <div className="ui-alert__message">{children}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="ui-alert__dismiss"
          onClick={onDismiss}
          aria-label="Dismiss alert"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

import { Alert } from './Alert.jsx';
import { Button } from './Button.jsx';
import { Modal } from './Modal.jsx';

export function ConfirmDialog({
  isOpen,
  title,
  children,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  loading = false,
  error = '',
  onDismissError,
  onConfirm,
  onCancel,
}) {
  function handleClose() {
    if (loading) return;
    onCancel?.();
  }

  return (
    <Modal
      isOpen={isOpen}
      title={title}
      onClose={handleClose}
      footer={
        <>
          <Button variant="ghost" onClick={handleClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error && (
        <Alert variant="error" title="Action failed" onDismiss={onDismissError}>
          {error}
        </Alert>
      )}
      <div
        style={{
          fontSize: 'var(--text-sm)',
          color: 'var(--color-text-secondary)',
          lineHeight: 1.55,
        }}
      >
        {children}
      </div>
    </Modal>
  );
}

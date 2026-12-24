import { useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Upload, X } from 'lucide-react';
import './MediaUploader.css';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/webp',
  'image/gif',
]);
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_FILES = 5;

function detectMediaKind(file) {
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_IMAGE_TYPES.has(mime)) return 'image';
  if (ALLOWED_VIDEO_TYPES.has(mime)) return 'video';

  // Fallback for mobile/Windows browsers that omit or genericize file.type
  if (!mime || mime === 'application/octet-stream') {
    const dotIndex = (file.name || '').lastIndexOf('.');
    const ext = dotIndex >= 0 ? file.name.slice(dotIndex).toLowerCase() : '';
    if (IMAGE_EXTENSIONS.has(ext)) return 'image';
    if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  }
  return null;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaUploader({ files, onChange, disabled = false }) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [previewUrls, setPreviewUrls] = useState({});

  useEffect(() => {
    const nextUrls = {};
    for (const item of files) {
      nextUrls[item.id] = URL.createObjectURL(item.file);
    }
    setPreviewUrls(nextUrls);

    return () => {
      Object.values(nextUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [files]);

  function addFiles(fileList) {
    if (disabled || !fileList || fileList.length === 0) return;
    setValidationError('');

    const incoming = Array.from(fileList);
    const errors = [];
    const accepted = [];

    for (const file of incoming) {
      const kind = detectMediaKind(file);
      const isImage = kind === 'image';

      if (!kind) {
        errors.push(`"${file.name}" is not a supported PNG, JPG, WebP, GIF, MP4, WebM, or MOV file.`);
        continue;
      }

      const cap = isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
      if (file.size > cap) {
        errors.push(
          `"${file.name}" exceeds the ${isImage ? '10 MB image' : '50 MB video'} size limit.`
        );
        continue;
      }

      if (files.length + accepted.length >= MAX_FILES) {
        errors.push(`Maximum of ${MAX_FILES} attachments per issue.`);
        break;
      }

      accepted.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        kind,
      });
    }

    if (errors.length > 0) {
      setValidationError(errors[0]);
    }

    if (accepted.length > 0) {
      onChange([...files, ...accepted]);
    }
  }

  useEffect(() => {
    if (disabled) return undefined;
    const handlePaste = (event) => {
      const items = event.clipboardData?.items;
      if (!items || items.length === 0) return;
      const pastedFiles = [];
      for (const item of items) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        addFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  function handleRemove(id) {
    if (disabled) return;
    setValidationError('');
    onChange(files.filter((item) => item.id !== id));
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    addFiles(event.dataTransfer?.files);
  }

  return (
    <div className="media-uploader">
      <div
        className={`media-uploader__dropzone ${
          dragActive ? 'media-uploader__dropzone--active' : ''
        } ${disabled || files.length >= MAX_FILES ? 'media-uploader__dropzone--disabled' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && files.length < MAX_FILES) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => {
          if (!disabled && files.length < MAX_FILES) inputRef.current?.click();
        }}
        role="button"
        tabIndex={disabled || files.length >= MAX_FILES ? -1 : 0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && files.length < MAX_FILES) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        aria-label="Upload screenshots or screen recordings"
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,video/mp4,video/webm,video/quicktime,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov"
          className="media-uploader__input"
          disabled={disabled || files.length >= MAX_FILES}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <Upload size={18} className="media-uploader__icon" aria-hidden="true" />
        <div className="media-uploader__copy">
          <span className="media-uploader__title">
            {files.length >= MAX_FILES
              ? 'Maximum 5 attachments reached'
              : 'Click to attach or drag screenshots & screen recordings here'}
          </span>
          <span className="media-uploader__hint">
            PNG, JPG, WebP, GIF (max 10 MB) · MP4, WebM, MOV (max 50 MB) · {files.length}/{MAX_FILES}{' '}
            selected
          </span>
        </div>
      </div>

      {validationError && <span className="form-error">{validationError}</span>}

      {files.length > 0 && (
        <div className="media-uploader__grid">
          {files.map((item) => {
            const url = previewUrls[item.id];
            return (
              <div key={item.id} className="media-preview-card">
                <div className="media-preview-card__thumb">
                  {item.kind === 'image' && url ? (
                    <img src={url} alt={item.file.name} className="media-preview-card__img" />
                  ) : item.kind === 'video' && url ? (
                    <video src={url} className="media-preview-card__video" muted playsInline />
                  ) : null}
                  <span className="media-preview-card__type">
                    {item.kind === 'image' ? <ImageIcon size={12} /> : <Film size={12} />}
                  </span>
                  <button
                    type="button"
                    className="media-preview-card__remove"
                    onClick={() => handleRemove(item.id)}
                    disabled={disabled}
                    aria-label={`Remove ${item.file.name}`}
                  >
                    <X size={13} />
                  </button>
                </div>
                <div className="media-preview-card__meta">
                  <span className="media-preview-card__name" title={item.file.name}>
                    {item.file.name}
                  </span>
                  <span className="media-preview-card__size mono">
                    {formatBytes(item.file.size)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

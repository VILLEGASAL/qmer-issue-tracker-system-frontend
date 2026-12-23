import { useEffect, useState } from 'react';
import { Expand, Film, Image as ImageIcon } from 'lucide-react';
import { getStoredToken } from '../../api/client.js';
import { Modal } from '../ui/Modal.jsx';
import './MediaGallery.css';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaGallery({ attachments = [] }) {
  const [blobMap, setBlobMap] = useState({});
  const [failedIds, setFailedIds] = useState({});
  const [lightboxItem, setLightboxItem] = useState(null);

  useEffect(() => {
    if (!attachments || attachments.length === 0) {
      setBlobMap({});
      setFailedIds({});
      return undefined;
    }

    const controller = new AbortController();
    const token = getStoredToken();
    const createdUrls = [];
    let isCancelled = false;

    async function loadAll() {
      const nextMap = {};
      const nextFailed = {};

      await Promise.all(
        attachments.map(async (att) => {
          try {
            const resp = await fetch(`${API_BASE_URL}/api/v1/attachments/${att.id}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : {},
              cache: 'no-store',
              signal: controller.signal,
            });
            if (!resp.ok) {
              nextFailed[att.id] = true;
              return;
            }
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            nextMap[att.id] = url;
          } catch (err) {
            if (err.name !== 'AbortError') {
              nextFailed[att.id] = true;
            }
          }
        })
      );

      if (!isCancelled) {
        setBlobMap(nextMap);
        setFailedIds(nextFailed);
      }
    }

    loadAll();

    return () => {
      isCancelled = true;
      controller.abort();
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [attachments]);

  if (!attachments || attachments.length === 0) {
    return null;
  }

  return (
    <div className="media-gallery">
      <div className="media-gallery__grid">
        {attachments.map((att) => {
          const isVideo = (att.content_type || '').startsWith('video/');
          const url = blobMap[att.id];
          const failed = Boolean(failedIds[att.id]);

          return (
            <div key={att.id} className="media-gallery__item">
              {failed ? (
                <div className="media-gallery__fallback">
                  <span>Failed to load</span>
                </div>
              ) : !url ? (
                <div className="media-gallery__loading" aria-label="Loading attachment" />
              ) : isVideo ? (
                <div className="media-gallery__video-wrap">
                  <video
                    src={url}
                    controls
                    preload="metadata"
                    className="media-gallery__video"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  className="media-gallery__img-btn"
                  onClick={() => setLightboxItem({ att, url })}
                  title={`Inspect ${att.original_filename}`}
                >
                  <img
                    src={url}
                    alt={att.original_filename}
                    className="media-gallery__img"
                  />
                  <span className="media-gallery__zoom" aria-hidden="true">
                    <Expand size={13} />
                  </span>
                </button>
              )}

              <div className="media-gallery__meta">
                <span className="media-gallery__type-icon" aria-hidden="true">
                  {isVideo ? <Film size={11} /> : <ImageIcon size={11} />}
                </span>
                <span className="media-gallery__filename" title={att.original_filename}>
                  {att.original_filename}
                </span>
                <span className="media-gallery__size mono">{formatSize(att.file_size)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        isOpen={Boolean(lightboxItem)}
        title={lightboxItem?.att?.original_filename || 'Attachment Preview'}
        onClose={() => setLightboxItem(null)}
      >
        {lightboxItem && (
          <div className="media-lightbox">
            <img
              src={lightboxItem.url}
              alt={lightboxItem.att.original_filename}
              className="media-lightbox__img"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

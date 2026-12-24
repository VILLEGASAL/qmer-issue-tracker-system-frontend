let deferredInstallPrompt = null;
const installListeners = new Set();

function notifyListeners() {
  const canInstall = Boolean(deferredInstallPrompt);
  installListeners.forEach((listener) => listener(canInstall));
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyListeners();
  });
}

export function subscribeInstallPrompt(listener) {
  installListeners.add(listener);
  listener(Boolean(deferredInstallPrompt));
  return () => {
    installListeners.delete(listener);
  };
}

export async function promptInstallApp() {
  if (!deferredInstallPrompt) return false;
  deferredInstallPrompt.prompt();
  const { outcome } = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  notifyListeners();
  return outcome === 'accepted';
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;

  const isSecureContext =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (!isSecureContext) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Non-blocking: app continues functioning normally without SW
      });
  });
}

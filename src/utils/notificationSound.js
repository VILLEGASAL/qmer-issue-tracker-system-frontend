let sharedAudioCtx = null;
const unlockListeners = new Set();

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
    sharedAudioCtx.addEventListener?.('statechange', notifyListeners);
  }
  return sharedAudioCtx;
}

function notifyListeners() {
  const unlocked = isAudioUnlocked();
  unlockListeners.forEach((cb) => {
    try {
      cb(unlocked);
    } catch {
      // Ignore listener errors
    }
  });
}

export function isAudioUnlocked() {
  return Boolean(sharedAudioCtx && sharedAudioCtx.state === 'running');
}

export function subscribeAudioUnlock(listener) {
  unlockListeners.add(listener);
  return () => {
    unlockListeners.delete(listener);
  };
}

export async function unlockAudioContext() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      // Guard against browsers where resume() hangs without a user gesture
      await Promise.race([
        ctx.resume(),
        new Promise((resolve) => window.setTimeout(resolve, 250)),
      ]);
    }
    notifyListeners();
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export async function playAlertChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await unlockAudioContext();
    }
    if (ctx.state !== 'running') {
      notifyListeners();
      return false;
    }

    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1318.51];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.38, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
    return true;
  } catch {
    return false;
  }
}

// Attach global user-gesture unlock listeners immediately on app boot
// so clicking "Sign In" on /login already unlocks Web Audio for /dashboard.
if (typeof window !== 'undefined') {
  const handleFirstGesture = () => {
    unlockAudioContext();
  };
  window.addEventListener('pointerdown', handleFirstGesture, { passive: true, capture: true });
  window.addEventListener('keydown', handleFirstGesture, { passive: true, capture: true });
}

const SOUND_FILE_URL = '/notification_sound.wav';
const SOUND_STORAGE_KEY = 'qmer_dashboard_sound_enabled';

let audioCtx = null;
let decodedBuffer = null;
let bufferLoadPromise = null;
let sharedAudio = null;
let audioUnlocked = false;
let unlockingPromise = null;
const unlockListeners = new Set();

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  return audioCtx;
}

function getAudioElement() {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio(SOUND_FILE_URL);
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
}

async function ensureSoundBufferLoaded() {
  if (decodedBuffer) return decodedBuffer;
  const ctx = getAudioContext();
  if (!ctx) return null;

  if (!bufferLoadPromise) {
    bufferLoadPromise = fetch(SOUND_FILE_URL)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load notification sound');
        return res.arrayBuffer();
      })
      .then((arr) => ctx.decodeAudioData(arr.slice(0)))
      .then((buf) => {
        decodedBuffer = buf;
        return buf;
      })
      .catch(() => {
        bufferLoadPromise = null;
        return null;
      });
  }

  return bufferLoadPromise;
}

function notifyListeners() {
  unlockListeners.forEach((cb) => {
    try {
      cb(audioUnlocked);
    } catch {
      // Ignore listener errors
    }
  });
}

export function isSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function isAudioUnlocked() {
  return audioUnlocked;
}

export function subscribeAudioUnlock(listener) {
  unlockListeners.add(listener);
  return () => {
    unlockListeners.delete(listener);
  };
}

export async function unlockAudioContext() {
  const ctx = getAudioContext();
  if (audioUnlocked && (!ctx || ctx.state === 'running')) {
    return true;
  }

  if (unlockingPromise) {
    return unlockingPromise;
  }

  unlockingPromise = (async () => {
    try {
      let unlocked = false;

      if (ctx) {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        if (ctx.state === 'running') {
          unlocked = true;
          // Pre-decode the WAV file into RAM for instant, reliable background playback
          ensureSoundBufferLoaded();
        }
      }

      if (!unlocked) {
        const audio = getAudioElement();
        if (audio) {
          audio.muted = true;
          audio.currentTime = 0;
          await audio.play();
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
          unlocked = true;
        }
      }

      if (unlocked && !audioUnlocked) {
        audioUnlocked = true;
        notifyListeners();
      }
      return unlocked;
    } catch {
      return false;
    } finally {
      unlockingPromise = null;
    }
  })();

  return unlockingPromise;
}

function playSynthFallback(ctx) {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, now);
  osc.frequency.setValueAtTime(1174.66, now + 0.11);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.34);
}

export async function playAlertChime({ respectMute = false } = {}) {
  if (respectMute && !isSoundEnabled()) {
    return false;
  }

  try {
    // Primary path: Web Audio API (immune to HTMLAudioElement pause/play AbortError & background throttling)
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Will fall through to HTMLAudio fallback
        }
      }

      if (ctx.state === 'running') {
        const buf = await ensureSoundBufferLoaded();
        if (buf) {
          const source = ctx.createBufferSource();
          source.buffer = buf;
          source.connect(ctx.destination);
          source.start(0);
        } else {
          playSynthFallback(ctx);
        }

        if (!audioUnlocked) {
          audioUnlocked = true;
          notifyListeners();
        }
        return true;
      }
    }

    // Fallback path: clone HTMLAudioElement so overlapping chimes never abort each other
    const baseAudio = getAudioElement();
    if (!baseAudio) return false;

    const instance = baseAudio.cloneNode();
    instance.muted = false;
    instance.volume = 1;
    await instance.play();

    if (!audioUnlocked) {
      audioUnlocked = true;
      notifyListeners();
    }
    return true;
  } catch {
    audioUnlocked = false;
    notifyListeners();
    return false;
  }
}

// Unlock & keep AudioContext resumed on user gestures across desktop & mobile browsers
if (typeof window !== 'undefined') {
  const handleUserGesture = () => {
    const ctx = getAudioContext();
    if (!audioUnlocked || (ctx && ctx.state === 'suspended')) {
      unlockAudioContext();
    }
  };
  window.addEventListener('pointerdown', handleUserGesture, { passive: true, capture: true });
  window.addEventListener('touchstart', handleUserGesture, { passive: true, capture: true });
  window.addEventListener('click', handleUserGesture, { passive: true, capture: true });
  window.addEventListener('keydown', handleUserGesture, { passive: true, capture: true });
}

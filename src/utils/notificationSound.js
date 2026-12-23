const SOUND_FILE_URL = '/notification_sound.wav';

let sharedAudio = null;
let audioUnlocked = false;
const unlockListeners = new Set();

function getAudioElement() {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio(SOUND_FILE_URL);
    sharedAudio.preload = 'auto';
  }
  return sharedAudio;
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
  if (audioUnlocked) return true;
  try {
    const audio = getAudioElement();
    if (!audio) return false;

    const prevMuted = audio.muted;
    audio.muted = true;
    audio.currentTime = 0;
    await audio.play();
    audio.pause();
    audio.currentTime = 0;
    audio.muted = prevMuted;

    audioUnlocked = true;
    notifyListeners();
    return true;
  } catch {
    return false;
  }
}

export async function playAlertChime() {
  try {
    const audio = getAudioElement();
    if (!audio) return false;

    audio.muted = false;
    audio.currentTime = 0;
    await audio.play();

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

// Unlock audio automatically on the first user gesture (e.g., clicking Sign In on /login)
if (typeof window !== 'undefined') {
  const handleFirstGesture = () => {
    if (!audioUnlocked) {
      unlockAudioContext();
    }
  };
  window.addEventListener('pointerdown', handleFirstGesture, { passive: true, capture: true });
  window.addEventListener('keydown', handleFirstGesture, { passive: true, capture: true });
}

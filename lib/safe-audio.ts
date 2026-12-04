'use client';

const LEGACY_PATH_TO_KEY = {
  '/start.mp3': 'start',
  '/congratulations-you-are-the-winner.mp3': 'win',
  '/electric-slot-machine.mp3': 'spin',
  '/Celebration_Sound_Effect.mp3': 'celebration',
  '/51826__ejfortin__grandfather-clock-ding-dong-1782307100324.mp3': 'clock',
  '/ocean-waves.ogg': 'ocean',
};

const rawPayloadCache = new Map();
let sharedAudioContext = null;

function resolveSfxKey(keyOrUrl) {
  if (!keyOrUrl || typeof keyOrUrl !== 'string') return null;
  if (LEGACY_PATH_TO_KEY[keyOrUrl]) return LEGACY_PATH_TO_KEY[keyOrUrl];
  return keyOrUrl;
}

function getSharedAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioContext) {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      sharedAudioContext = new AudioCtx();
    }
  }
  return sharedAudioContext;
}

function decodeBase64ToBytes(base64) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function fetchSfxPayload(key) {
  if (!rawPayloadCache.has(key)) {
    const promise = fetch(`/api/sfx?id=${encodeURIComponent(key)}`, {
      cache: 'force-cache',
    }).then(async (res) => {
      if (!res.ok) throw new Error(`SFX fetch failed (${res.status})`);
      return res.json();
    });
    rawPayloadCache.set(key, promise);
  }
  try {
    return await rawPayloadCache.get(key);
  } catch (err) {
    rawPayloadCache.delete(key);
    throw err;
  }
}

function createWebAudioHandle(ctx, audioBuffer) {
  const gainNode = ctx.createGain();
  gainNode.connect(ctx.destination);

  let _volume = 1;
  let _muted = false;
  let _loop = false;
  let _currentTime = 0;
  let _activeSource = null;

  const syncGain = () => {
    gainNode.gain.value = _muted ? 0 : _volume;
  };

  const stopActiveSource = () => {
    if (_activeSource) {
      try {
        _activeSource.onended = null;
        _activeSource.stop();
        _activeSource.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
      _activeSource = null;
    }
  };

  return {
    preload: 'auto',
    get volume() {
      return _volume;
    },
    set volume(val) {
      const next = Number(val);
      _volume = Number.isFinite(next) ? Math.max(0, Math.min(1, next)) : 1;
      syncGain();
    },
    get muted() {
      return _muted;
    },
    set muted(val) {
      _muted = Boolean(val);
      syncGain();
    },
    get loop() {
      return _loop;
    },
    set loop(val) {
      _loop = Boolean(val);
      if (_activeSource) {
        _activeSource.loop = _loop;
      }
    },
    get currentTime() {
      return _currentTime;
    },
    set currentTime(val) {
      const next = Number(val);
      _currentTime = Number.isFinite(next) && next >= 0 ? next : 0;
    },
    async play() {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Handled by state check below
        }
      }
      if (ctx.state !== 'running') {
        throw new Error('Audio playback blocked until user interaction');
      }

      stopActiveSource();
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = _loop;
      source.connect(gainNode);
      syncGain();

      source.onended = () => {
        if (_activeSource === source) {
          _activeSource = null;
        }
      };

      const startOffset =
        _currentTime > 0 && _currentTime < audioBuffer.duration ? _currentTime : 0;
      source.start(0, startOffset);
      _activeSource = source;
      _currentTime = 0;
    },
    pause() {
      stopActiveSource();
    },
  };
}

/**
 * Loads sound assets from /api/sfx as JSON and decodes them with Web Audio API
 * (or in-memory Blob fallback) without touching .mp3/.ogg HTTP URLs that IDM hooks.
 */
export async function createSafeAudio(keyOrUrl) {
  if (typeof window === 'undefined') return null;

  const key = resolveSfxKey(keyOrUrl);
  if (!key) return null;

  try {
    const payload = await fetchSfxPayload(key);
    if (!payload?.data) return null;

    const bytes = decodeBase64ToBytes(payload.data);
    const ctx = getSharedAudioContext();

    if (ctx) {
      try {
        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
        return createWebAudioHandle(ctx, audioBuffer);
      } catch {
        // Fall through to in-memory Blob audio if decodeAudioData cannot decode
      }
    }

    const blob = new Blob([bytes], { type: payload.mime || 'audio/mpeg' });
    const blobUrl = URL.createObjectURL(blob);
    return new Audio(blobUrl);
  } catch (err) {
    console.warn('Safe audio load failed:', err);
    return null;
  }
}

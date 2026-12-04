import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';

const SFX_MAP = {
  start: { file: 'start.mp3', mime: 'audio/mpeg' },
  win: { file: 'congratulations-you-are-the-winner.mp3', mime: 'audio/mpeg' },
  spin: { file: 'electric-slot-machine.mp3', mime: 'audio/mpeg' },
  celebration: { file: 'Celebration_Sound_Effect.mp3', mime: 'audio/mpeg' },
  clock: {
    file: '51826__ejfortin__grandfather-clock-ding-dong-1782307100324.mp3',
    mime: 'audio/mpeg',
  },
  ocean: { file: 'ocean-waves.ogg', mime: 'audio/ogg' },
};

const sfxCache = globalThis.__examSfxCache || new Map();
globalThis.__examSfxCache = sfxCache;

/**
 * Serves sound assets encoded inside JSON (application/json) without media extensions
 * or audio/* response headers so browser download managers (IDM) never intercept playback.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const entry = id ? SFX_MAP[id] : null;

  if (!entry) {
    return NextResponse.json({ error: 'Unknown sound id' }, { status: 404 });
  }

  let payload = sfxCache.get(id);
  if (!payload) {
    try {
      const filePath = path.join(process.cwd(), 'public', entry.file);
      const buffer = await readFile(filePath);
      payload = {
        mime: entry.mime,
        data: buffer.toString('base64'),
      };
      sfxCache.set(id, payload);
    } catch {
      return NextResponse.json({ error: 'Sound asset unavailable' }, { status: 404 });
    }
  }

  return NextResponse.json(payload, {
    headers: {
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

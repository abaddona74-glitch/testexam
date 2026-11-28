import { spawn } from 'child_process';
import path from 'path';

const port = Number(process.env.CI_SMOKE_PORT || 3098);
const baseUrl = `http://127.0.0.1:${port}`;
const nextBin = path.resolve('node_modules/next/dist/bin/next');

async function run() {
  const server = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let logs = '';
  server.stdout.on('data', (d) => { logs += d.toString(); });
  server.stderr.on('data', (d) => { logs += d.toString(); });

  const cleanup = () => {
    try { server.kill('SIGTERM'); } catch {}
  };

  try {
    let ready = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`${baseUrl}/`);
        if (res.status === 200) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 1000));
    }

    if (!ready) {
      throw new Error(`Production server failed to listen on ${baseUrl}.\nLogs:\n${logs}`);
    }

    // 1. Check / SSR HTML + CSP security header
    const homeRes = await fetch(`${baseUrl}/`);
    if (homeRes.status !== 200) throw new Error(`GET / returned ${homeRes.status}`);
    const csp = homeRes.headers.get('content-security-policy') || '';
    if (!csp.includes("default-src 'self'") || !csp.includes("media-src 'self' blob:")) {
      throw new Error(`Unexpected CSP header: ${csp}`);
    }
    const homeHtml = await homeRes.text();
    if (!homeHtml.includes('Exam Platform')) {
      throw new Error('GET / HTML missing Exam Platform marker');
    }

    // 2. Check /timetable SSR HTML
    const ttRes = await fetch(`${baseUrl}/timetable`);
    if (ttRes.status !== 200) throw new Error(`GET /timetable returned ${ttRes.status}`);
    const ttHtml = await ttRes.text();
    if (!ttHtml.includes('Timetable')) {
      throw new Error('GET /timetable HTML missing Timetable marker');
    }

    // 3. Check IDM-safe JSON SFX API across all sound assets
    for (const id of ['start', 'win', 'spin', 'celebration', 'clock', 'ocean']) {
      const sfxRes = await fetch(`${baseUrl}/api/sfx?id=${id}`);
      if (sfxRes.status !== 200) throw new Error(`GET /api/sfx?id=${id} returned ${sfxRes.status}`);
      const ct = sfxRes.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error(`GET /api/sfx?id=${id} returned non-JSON content-type: ${ct}`);
      }
      const json = await sfxRes.json();
      if (!json.mime || !json.data || json.data.length < 16) {
        throw new Error(`GET /api/sfx?id=${id} returned invalid audio payload`);
      }
    }

    console.log('ALL CI SMOKE & SECURITY CHECKS PASSED');
  } finally {
    cleanup();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

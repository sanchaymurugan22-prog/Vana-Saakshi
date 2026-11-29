// Vana Saakshi — voice-first Forest Rights Act claims.
// Zero dependencies: needs only Node.js 18 or newer. Start with `npm start`.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

loadEnv();
const store = require('./lib/store');
const api = require('./lib/api');
const groq = require('./lib/groq');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const UPLOADS = path.join(__dirname, 'data', 'uploads');
const DEMO = process.env.DEMO_MODE !== 'off';

api.configure({
  demo: DEMO, groq: true, live: false,
  randomInt: (a, b) => crypto.randomInt(a, b),
  randomHex: n => crypto.randomBytes(n).toString('hex'),
  saveUpload: (name, base64) => {
    if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });
    fs.writeFileSync(path.join(UPLOADS, name), Buffer.from(base64, 'base64'));
    return name;
  }
});

function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}


function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Upload too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Speech-to-text needs raw audio, so it lives here (server only)
async function stt(req, res, url) {
  if (!groq.enabled()) return send(res, 501, { error: 'No Groq key set. The browser\'s own speech recognition is used instead.' });
  const audio = await readBody(req);
  const text = await groq.transcribe(audio, req.headers['content-type'], url.searchParams.get('lang') || undefined);
  if (text === null) return send(res, 502, { error: 'Could not understand the audio. Please try again or use the keypad.' });
  send(res, 200, { text });
}

// ---------- server
function serveStatic(req, res, pathname) {
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (pathname.startsWith('/uploads/')) file = path.normalize(path.join(UPLOADS, decodeURIComponent(pathname.slice(9))));
  const root = pathname.startsWith('/uploads/') ? UPLOADS : PUBLIC;
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}


const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
  try {
    if (url.pathname === '/api/stt' && req.method === 'POST') return await stt(req, res, url);
    const raw = req.method === 'GET' ? Buffer.alloc(0) : await readBody(req);
    let body = {};
    if (raw.length) { try { body = JSON.parse(raw.toString('utf8')); } catch { return send(res, 400, { error: 'Invalid JSON' }); } }
    const out = await api.handle({ method: req.method, path: url.pathname, query: url.searchParams, headers: req.headers, body });
    send(res, out.status, out.data);
  } catch (e) {
    console.error(e);
    send(res, e.status || 500, { error: e.status ? e.message : 'Something went wrong on the server' });
  }
});

if (require.main === module) {
  store.load();
  server.listen(PORT, () => {
    console.log(`\n  Vana Saakshi is running →  http://localhost:${PORT}\n`);
    console.log(`  Voice AI: ${groq.enabled() ? 'Groq (Whisper + Llama) ✓' : 'browser speech + built-in rules (add GROQ_API_KEY to .env for Groq)'}`);
    console.log(`  Demo mode: ${DEMO ? 'on (OTP codes are shown on screen)' : 'off'}\n`);
  });
}

module.exports = { server };

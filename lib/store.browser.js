// Browser version of store.js for the live demo on static hosting.
// Same API, but the database lives in this browser's localStorage.
const KEY = 'vs.db.v1';
const STAGES = ['Filed', 'FRC', 'Witnesses', 'Field visit', 'Gram Sabha', 'Sub-division', 'District', 'Title'];
let db = null;

function refresh() {
  try { const raw = localStorage.getItem(KEY); db = raw ? JSON.parse(raw) : null; } catch (e) { db = null; }
  if (!db || (db.meta || {}).seed !== require('./seed').SEED_VERSION) fresh();
  return db;
}
function load() { return db || refresh(); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn('Could not save demo data in this browser', e); }
}
function fresh() {
  db = require('./seed').build(); save();
  try { Object.keys(localStorage).filter(k => k.startsWith('vs.chats.')).forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
}
function reset() { fresh(); return db; }
function uid(prefix) { return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function normPhone(p) { const d = String(p || '').replace(/\D/g, ''); return d.length > 10 ? d.slice(-10) : d; }
function nextClaimId() {
  const used = new Set(db.claims.map(c => c.id));
  let n = db.meta.nextClaim || 1001;
  while (used.has('VS-' + n)) n++;
  db.meta.nextClaim = n + 1;
  return 'VS-' + n;
}
function findClaim(id) {
  const key = String(id || '').toUpperCase().replace(/\s/g, '');
  const want = key.startsWith('VS-') ? key : 'VS-' + key.replace(/^VS/, '');
  return db.claims.find(c => c.id === want) || null;
}
function userByPhone(phone) { const p = normPhone(phone); return db.users.find(u => u.phone === p) || null; }

module.exports = { load, save, reset, refresh, uid, normPhone, nextClaimId, findClaim, userByPhone, STAGES, get db() { return load(); } };

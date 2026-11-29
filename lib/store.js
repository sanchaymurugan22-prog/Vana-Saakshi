// Tiny JSON-file database. No external database needed for the prototype.
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const STAGES = ['Filed', 'FRC', 'Witnesses', 'Field visit', 'Gram Sabha', 'Sub-division', 'District', 'Title'];

let db = null;

function load() {
  if (db) return db;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if ((db.meta || {}).seed !== require('./seed').SEED_VERSION) { db = require('./seed').build(); save(); }
  } else {
    db = require('./seed').build();
    save();
  }
  return db;
}

function save() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function reset() {
  db = require('./seed').build();
  save();
  return db;
}

function uid(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function normPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
}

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

function userByPhone(phone) {
  const p = normPhone(phone);
  return db.users.find(u => u.phone === p) || null;
}

module.exports = { load, save, reset, uid, normPhone, nextClaimId, findClaim, userByPhone, STAGES, get db() { return load(); } };

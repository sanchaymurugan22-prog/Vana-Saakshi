// Starting data for the Nilgiris district.
// buildClean(): only the officer accounts (officers get their sign-in from the admin).
// build(): the clean system plus the story so far, which tools/story.js creates by
// running real calls through the voice engine (see lib/story-data.js).
// Run `npm run reset` to start again from the story.
const SEED_VERSION = 9;

function build() {
  let story = null;
  try { story = require('./story-data'); } catch (e) { story = null; }
  if (!story) return buildClean();
  const db = JSON.parse(JSON.stringify(story));
  db.meta.seed = SEED_VERSION;
  db.sessions = {};
  return db;
}

function buildClean() {
  const now = new Date().toISOString();
  const db = {
    meta: { nextClaim: 1001, createdAt: now, district: 'Nilgiris', seed: SEED_VERSION },
    users: [],
    claims: [],
    calls: [],
    callbacks: [],
    ledger: [],
    sessions: {},
    audit: [],
    // Department directory used by the admin's automatic ID check
    directory: ['TN-FD-2291', 'TN-FD-3310', 'TN-FD-1204', 'TN-RV-0457', 'TN-RV-0611', 'TN-DLC-0102', 'FRC-SHL-02', 'FRC-SHL-07', 'FRC-KTG-03', 'FRC-MSG-01']
  };
  const officer = (name, phone, role, officerId, area) =>
    ({ id: 'U-' + phone, name, phone, role, officerId, area, status: 'active', createdAt: now });
  db.users.push(
    officer('A. Prakash', '9000000001', 'admin', 'TN-DLC-0102', 'Nilgiris district'),
    officer('Ramesh', '9000000002', 'frc', 'FRC-SHL-02', 'Sholur'),
    officer('K. Suresh', '9000000003', 'field', 'TN-FD-2291', 'Gudalur forest range'),
    officer('R. Devi', '9000000004', 'dlc', 'TN-RV-0457', 'District Level Committee, Nilgiris'),
    officer('S. Karthik', '9000000007', 'sdlc', 'TN-RV-0611', 'Udhagamandalam sub-division'),
    officer('Bellie', '9000000005', 'frc', 'FRC-KTG-03', 'Kotagiri'),
    officer('M. Lakshmanan', '9000000006', 'frc', 'FRC-MSG-01', 'Masinagudi')
  );
  return db;
}

module.exports = { build, buildClean, SEED_VERSION };

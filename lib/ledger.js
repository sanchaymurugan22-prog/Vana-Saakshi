// Tamper-evident seal ledger: an append-only SHA-256 hash chain.
// Each entry stores the hash of one piece of evidence (the claim form, a witness
// statement, a field report) and the hash of the entry before it. Changing any
// sealed record, or any entry, breaks the chain and is detected on verify.

const crypto = require('crypto');

const GENESIS = '0'.repeat(64);

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

// stable JSON: keys sorted so the same data always gives the same hash
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value === undefined ? null : value);
}

function entryHash(e) {
  return sha256([e.index, e.claimId, e.type, e.ref || '', e.contentHash, e.prevHash, e.at].join('|'));
}

// What gets sealed for each evidence type. Only facts, not workflow state.
function sealedContent(claim, type, ref) {
  if (type === 'form') return { id: claim.id, claimantPhone: claim.claimantPhone, form: claim.form, filedAt: claim.createdAt };
  if (type === 'witness') {
    const w = (claim.witnesses || []).find(x => x.id === ref);
    return w ? { name: w.name, phone: w.phone, age: w.age, village: w.village, relation: w.relation, answers: w.answers, at: w.at } : null;
  }
  if (type === 'frc-check') {
    const c = (claim.frcChecks || []).find(x => x.id === ref);
    return c ? { kind: c.kind, ref: c.ref || null, decision: c.decision, by: c.by, note: c.note, at: c.at } : null;
  }
  if (type === 'gram-sabha') {
    const g = claim.gramSabha || {};
    return { meetingId: g.meetingId, resolutionNo: g.resolutionNo, date: g.date, place: g.place, adults: g.adults, present: g.present, women: g.women,
      votesFor: g.votesFor, votesAgainst: g.votesAgainst, claimantPresent: g.claimantPresent, decision: g.decision, reason: g.reason, recordedBy: g.recordedBy };
  }
  if (type === 'field-report') {
    const f = claim.fieldVisit || {};
    return { boundary: f.boundary, areaAcres: f.areaAcres, photos: (f.photos || []).length, report: f.report, officer: f.officer, doneAt: f.doneAt };
  }
  return null;
}

function seal(db, claim, type, ref) {
  const content = sealedContent(claim, type, ref);
  const prev = db.ledger[db.ledger.length - 1];
  const e = {
    index: db.ledger.length,
    claimId: claim.id,
    type,
    ref: ref || null,
    contentHash: sha256(canonical(content)),
    prevHash: prev ? prev.hash : GENESIS,
    at: new Date().toISOString(),
    snapshot: JSON.parse(JSON.stringify(content))
  };
  e.hash = entryHash(e);
  db.ledger.push(e);
  return e;
}

function diff(a, b, path = '') {
  const out = [];
  if (canonical(a) === canonical(b)) return out;
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(...diff(a[i], b[i], path + '.' + i));
    return out;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out.push(...diff(a[k], b[k], path ? path + '.' + k : k));
    return out;
  }
  out.push({ field: path, sealed: a, now: b });
  return out;
}

// Verifies one claim: every entry for it must match current data, and the chain must be intact.
function verifyClaim(db, claim) {
  const chain = verifyChain(db);
  const entries = db.ledger.filter(e => e.claimId === claim.id).map(e => {
    const now = sealedContent(claim, e.type, e.ref);
    const nowHash = sha256(canonical(now));
    const ok = nowHash === e.contentHash && chain.brokenAt.indexOf(e.index) === -1;
    return {
      index: e.index, type: e.type, ref: e.ref, hash: e.hash, prevHash: e.prevHash, at: e.at,
      expected: e.contentHash, found: nowHash, ok,
      changes: ok ? [] : diff(e.snapshot, now)
    };
  });
  return { ok: entries.length > 0 && entries.every(e => e.ok), entries };
}

function verifyChain(db) {
  const brokenAt = [];
  db.ledger.forEach((e, i) => {
    const prevHash = i === 0 ? GENESIS : db.ledger[i - 1].hash;
    if (e.prevHash !== prevHash || entryHash(e) !== e.hash) brokenAt.push(e.index);
  });
  return { ok: brokenAt.length === 0, brokenAt, length: db.ledger.length };
}

// ---------- Calls: every call is sealed when it ends, so its record can be proven later
// The facts of a call that go into its fingerprint.
function callContent(call) {
  return {
    id: call.id, phone: call.phone, direction: call.direction, kind: call.kind, claimId: call.claimId || null,
    summary: call.summary, durationSec: call.durationSec, at: call.at, language: call.language || 'en',
    witnessName: call.witnessName || null,
    transcript: (call.transcript || []).map(t => ({ who: t.who, text: t.text, type: t.type || null, at: t.at || null }))
  };
}
const docNo = index => 'VS-CR-' + String(index).padStart(6, '0');
const shortCode = hash => hash.slice(0, 12).toUpperCase().replace(/(.{4})(?=.)/g, '$1-');

function sealCall(db, call) {
  const content = callContent(call);
  const prev = db.ledger[db.ledger.length - 1];
  const e = {
    index: db.ledger.length, claimId: null, type: 'call', ref: call.id,
    contentHash: sha256(canonical(content)), prevHash: prev ? prev.hash : GENESIS,
    at: new Date().toISOString(), snapshot: JSON.parse(JSON.stringify(content))
  };
  e.hash = entryHash(e);
  db.ledger.push(e);
  return e;
}

// The seal details printed on a call record.
function callSeal(db, call) {
  const e = db.ledger.find(x => x.type === 'call' && x.ref === call.id);
  if (!e) return null;
  const chain = verifyChain(db);
  const found = sha256(canonical(callContent(call)));
  return {
    docNo: docNo(e.index), code: shortCode(e.contentHash), fingerprint: e.contentHash, block: e.index,
    blockHash: e.hash, prevHash: e.prevHash, sealedAt: e.at,
    ok: found === e.contentHash && chain.brokenAt.indexOf(e.index) === -1, chainOk: chain.ok
  };
}

// Checks a call record someone shows us against the ledger.
// Either the full record (from a downloaded file) or a record number + code (from paper).
function checkCall(db, { record, docNo: no, code }) {
  const chain = verifyChain(db);
  let e = null;
  if (record && record.id) e = db.ledger.find(x => x.type === 'call' && x.ref === record.id);
  else if (no) {
    const m = String(no).toUpperCase().replace(/\s/g, '').match(/^VS-?CR-?(\d{1,6})$/);
    e = m ? db.ledger.find(x => x.type === 'call' && x.index === Number(m[1])) : null;
  }
  if (!e) return { result: 'unknown', reason: 'There is no sealed call with this record number in the Vana Saakshi ledger.' };
  const info = { docNo: docNo(e.index), block: e.index, sealedAt: e.at, fingerprint: e.contentHash, blockHash: e.hash, chainOk: chain.ok && chain.brokenAt.indexOf(e.index) === -1,
    call: { at: e.snapshot.at, kind: e.snapshot.kind, claimId: e.snapshot.claimId, durationSec: e.snapshot.durationSec, phone: '•••••' + String(e.snapshot.phone).slice(-5) } };
  if (record) {
    const found = sha256(canonical(callContent(record)));
    if (found === e.contentHash && info.chainOk) return Object.assign({ result: 'original', found }, info);
    return Object.assign({ result: 'altered', found, changes: diff(e.snapshot, callContent(record)).slice(0, 12) }, info);
  }
  const want = String(code || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  if (want.length >= 8 && e.contentHash.toUpperCase().startsWith(want) && info.chainOk) return Object.assign({ result: 'original' }, info);
  return Object.assign({ result: 'altered', reason: 'The code does not match the sealed fingerprint for this record number.' }, info);
}

// Puts the sealed version of a record back (used after tampering is detected).
function restore(db, claim) {
  const forms = db.ledger.filter(e => e.claimId === claim.id && e.type === 'form');
  const last = forms[forms.length - 1];
  if (last) claim.form = JSON.parse(JSON.stringify(last.snapshot.form));
  return Boolean(last);
}

module.exports = { seal, verifyClaim, verifyChain, restore, sha256, canonical, callContent, sealCall, callSeal, checkCall, docNo, shortCode };

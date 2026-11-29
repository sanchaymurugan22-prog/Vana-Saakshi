// The case record: one living document for a claim.
// It brings together the claim form, every step so far, the calls, witness statements
// and every sealed record in the ledger. Each time the case moves, the record gets a
// new version and a new fingerprint, so any copy can be checked against the ledger.

const store = require('./store');
const ledger = require('./ledger');

const STAGES = ['Filed', 'FRC', 'Witnesses', 'Field visit', 'Gram Sabha', 'Sub-division', 'District', 'Title'];
const LANGS = { en: 'English', ta: 'Tamil', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati', or: 'Odia' };
const TOLL_FREE = '1800 425 0101';

const fmtDate = iso => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const fmtWhen = iso => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
const list = a => { const l = (a || []).map(x => String(x).toLowerCase()); return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : (l[0] || ''); };
const lc = s => String(s || '').replace(/^(The|A|An|My|Our)\b/, m => m.toLowerCase());
const fmtDur = s => `${Math.floor(s / 60)} min ${s % 60} sec`;
const daysBetween = (a, b) => Math.max(0, Math.floor((new Date(b) - new Date(a)) / 864e5));
const typeName = c => c.type === 'community' ? 'community forest rights claim (Form B)' : c.type === 'cfr' ? 'community forest resource claim (Form C)' : 'individual land claim (Form A)';
const formName = c => c.type === 'community' ? 'Form B' : c.type === 'cfr' ? 'Form C' : 'Form A';

function frcOf(db, claim) {
  const u = db.users.find(x => x.role === 'frc' && x.area === claim.form.village);
  return u ? u.name : null;
}

// Which step was the case in when a call happened
function stageAt(claim, iso) {
  let s = 0;
  for (const h of claim.history) if (h.at <= iso) s = Math.max(s, h.stage);
  return s;
}

function callsOf(db, claim) {
  return db.calls.filter(c => c.claimId === claim.id).sort((a, b) => a.at.localeCompare(b.at)).map(c => {
    const e = db.ledger.find(x => x.type === 'call' && x.ref === c.id);
    return { id: c.id, at: c.at, kind: c.kind, direction: c.direction, summary: c.summary, durationSec: c.durationSec, language: c.language || 'en',
      phone: c.phone, witnessName: c.witnessName || null, stage: c.kind === 'claim' ? 0 : c.kind === 'witness' ? 2 : stageAt(claim, c.at),
      docNo: e ? ledger.docNo(e.index) : null, code: e ? ledger.shortCode(e.contentHash) : null, fingerprint: e ? e.contentHash : null };
  });
}

const SEAL_NAMES = { form: 'Claim form', witness: 'Witness statement', 'field-report': 'Field report' };
function sealsOf(db, claim) {
  return db.ledger.filter(e => e.claimId === claim.id).map(e => {
    const w = e.type === 'witness' ? claim.witnesses.find(x => x.id === e.ref) : null;
    return { block: e.index, type: e.type, name: SEAL_NAMES[e.type] + (w ? ' · ' + w.name : ''), at: e.at, contentHash: e.contentHash, hash: e.hash,
      stage: e.type === 'form' ? 0 : e.type === 'witness' ? 2 : 3 };
  });
}

// What happened in each of the 8 steps, in plain words
function steps(db, claim, calls, seals) {
  const f = claim.form, name = f.name, frc = frcOf(db, claim);
  const hist = i => claim.history.filter(h => h.stage === i);
  const first = i => hist(i)[0];
  const status = i => claim.status === 'titled' ? 'done' : claim.status === 'rejected' && i === claim.stage ? 'rejected' : i < claim.stage ? 'done' : i === claim.stage ? 'current' : 'upcoming';
  const filing = calls.find(c => c.kind === 'claim');
  const fv = claim.fieldVisit || {}, gs = claim.gramSabha, dec = claim.decision;
  const need = Math.max(0, 2 - claim.witnesses.length);
  return STAGES.map((stage, i) => {
    const st = status(i);
    const h = first(i);
    const s = { index: i, name: stage, state: st, at: h ? h.at : null, by: h ? h.by : null, summary: '', points: [], next: '', calls: calls.filter(c => c.stage === i).map(c => c.id), seals: seals.filter(x => x.stage === i).map(x => x.block) };
    if (i === 0) {
      s.summary = filing
        ? `${name} filed this ${typeName(claim)} by calling ${TOLL_FREE} on ${fmtWhen(filing.at)}, speaking ${LANGS[filing.language] || 'their language'}. Saathi asked the questions, read every answer back, and filled ${formName(claim)} from the call.`
        : `This claim was filed${claim.filedVia === 'frc' ? ' by the FRC member for the family' : ''} on ${fmtWhen(claim.createdAt)}.`;
      s.points = [`${formName(claim)} filled: ${f.familySize} people, ${f.years} years on the land, growing ${list(f.crops)}`,
        `Boundaries recorded: north ${lc(f.neighbours.north)}, east ${lc(f.neighbours.east)}, south ${lc(f.neighbours.south)}, west ${lc(f.neighbours.west)}`,
        'The form was sealed in the ledger the moment it was filed', 'Claim number sent by SMS'];
      if (filing) s.points.splice(0, 0, `Call lasted ${fmtDur(filing.durationSec)}`);
    } else if (i === 1) {
      s.summary = st === 'upcoming' ? 'The claim will go to the village Forest Rights Committee.' : `The claim went straight to the ${f.village} Forest Rights Committee${frc ? `, where ${frc} is the FRC member` : ''}. The committee sees every claim from the phone line on its screen the moment it is filed.`;
      if (h) s.points = [`Received by ${f.village} FRC on ${fmtDate(h.at)}`, 'Asked for two village elders to give witness'];
    } else if (i === 2) {
      if (claim.witnesses.length) {
        s.summary = `${claim.witnesses.length} village elder${claim.witnesses.length > 1 ? 's' : ''} gave witness by phone. Each was told only whose land it was and where, never the answers, and their answers were compared with the claim.`;
        s.points = claim.witnesses.map(w => `${w.name}${w.age ? ', ' + w.age : ''} (${w.relation || 'elder'}): ${w.score} of ${w.total} answers match${w.flags && w.flags.length ? ' · flagged: ' + w.flags.join('; ') : ''}`);
      } else s.summary = st === 'upcoming' ? 'Two village elders will call and give witness.' : `Waiting for ${need} village elder${need === 1 ? '' : 's'} to call ${TOLL_FREE} and give witness for ${claim.id}. No witness has called yet.`;
      if (st === 'current') s.next = `Ask ${need} elder${need === 1 ? '' : 's'} who know${need === 1 ? 's' : ''} your land to call ${TOLL_FREE} and say "witness for ${claim.id.slice(3)}".`;
    } else if (i === 3) {
      if (fv.status === 'done') { s.summary = `${fv.officer || 'The field officer'} walked the land with the family on ${fmtDate(fv.doneAt)} and measured ${fv.areaAcres} acres.`; s.points = [`${(fv.boundary || []).length} boundary points recorded`, `${(fv.photos || []).length} photos taken`, fv.report ? 'Officer notes: ' + fv.report : null].filter(Boolean); }
      else if (fv.status === 'scheduled') { s.summary = `Officers will visit the land on ${fmtWhen(fv.date)} with ${fv.officer || 'the field officer'} and the FRC.`; s.next = 'Be at your land. No papers are needed, just show the edges of your field.'; }
      else s.summary = st === 'upcoming' ? 'Once the witnesses have called, officers fix a date to walk the land with the family.' : 'Officers will fix a date to visit the land. Vana Saakshi will call with the date.';
    } else if (i === 4) {
      if (gs) { s.summary = `The ${f.village} Gram Sabha ${gs.decision === 'approved' ? 'approved' : 'did not approve'} the claim with ${gs.present} people present, ${gs.women} of them women.`; if (gs.reason) s.points = ['Reason: ' + gs.reason]; }
      else s.summary = st === 'upcoming' ? 'The village meeting will vote on the claim. At least half the adults must be present, and a third of them women.' : 'The claim is on the agenda for the next Gram Sabha.';
    } else if (i === 5 || i === 6) {
      const n = i === 5 ? 'sub-divisional committee' : 'district committee';
      const done = hist(i + 1)[0] || (dec && claim.stage === i ? null : null);
      if (claim.status === 'rejected' && claim.stage === i && dec) { s.summary = `The ${n} did not accept the claim on ${fmtDate(dec.at)}. Reason: "${dec.reason}".`; s.next = 'You can appeal within 60 days. Vana Saakshi drafts the appeal for you.'; }
      else if (st === 'done' && done) s.summary = `The ${n} passed the claim on ${fmtDate(done.at)}.`;
      else if (st === 'current') s.summary = `The ${n} is reviewing the claim, with the sealed form, witness statements and field report. It has been ${daysBetween(claim.stageSince, new Date().toISOString())} days.`;
      else s.summary = `The ${n} will review the sealed evidence and decide.`;
    } else if (i === 7) {
      s.summary = claim.status === 'titled' ? `The district committee approved the claim. The land title (patta) will be given at the next Gram Sabha.` : 'The land title (patta) is given at the Gram Sabha after the district committee approves.';
    }
    if (!s.next && st === 'current') s.next = 'Vana Saakshi will call you as soon as this step is done.';
    return s;
  });
}

function summary(db, claim, calls, seals) {
  const f = claim.form;
  const filing = calls.find(c => c.kind === 'claim');
  const frc = frcOf(db, claim);
  const need = Math.max(0, 2 - claim.witnesses.length);
  let now;
  if (claim.status === 'titled') now = 'The district committee has approved it, and the land title will be given at the next Gram Sabha.';
  else if (claim.status === 'rejected') now = `It was not accepted by the ${claim.decision ? claim.decision.by : 'committee'}${claim.decision ? ` on ${fmtDate(claim.decision.at)} ("${claim.decision.reason}")` : ''}.${claim.appeal ? ' An appeal has been sent.' : ' An appeal can be made within 60 days.'}`;
  else if (claim.stage === 2) now = `It is now at step 3 of 8, waiting for ${need} village elder${need === 1 ? '' : 's'} to give witness by phone. ${claim.witnesses.length ? claim.witnesses.length + ' has already called.' : 'No witness has called yet.'}`;
  else if (claim.stage === 3) now = claim.fieldVisit.status === 'scheduled' ? `It is at step 4 of 8: officers will walk the land on ${fmtWhen(claim.fieldVisit.date)}.` : 'It is at step 4 of 8: both witnesses have called and officers are fixing a date to visit the land.';
  else now = `It is at step ${claim.stage + 1} of 8, with the ${STAGES[claim.stage].toLowerCase()}${claim.stage >= 5 ? ' committee' : ''}.`;
  return `${f.name} filed this ${typeName(claim)} ${filing ? `by phone on ${fmtWhen(filing.at)}, speaking ${LANGS[filing.language] || 'their language'}` : `on ${fmtWhen(claim.createdAt)}`}. ` +
    `It covers land in ${f.village}, ${f.district} that the family of ${f.familySize} has farmed for ${f.years} years, growing ${list(f.crops)}. ` +
    `The claim was sealed and sent to the ${f.village} Forest Rights Committee${frc ? ` (${frc})` : ''} the same day. ${now} ` +
    `So far ${calls.length} call${calls.length === 1 ? ' is' : 's are'} on record and ${seals.length + calls.filter(c => c.fingerprint).length} record${seals.length + calls.filter(c => c.fingerprint).length === 1 ? ' is' : 's are'} sealed in the ledger.`;
}

const caseNo = id => 'VS-CASE-' + id.replace(/^VS-/, '');

// The facts that go into the case record's fingerprint
function payloadOf(db, claim) {
  const calls = callsOf(db, claim), seals = sealsOf(db, claim);
  // version 1 when filed; every later step, witness, field report or call adds one
  const version = 1 + Math.max(0, claim.history.length - 3) + claim.witnesses.length + (claim.fieldVisit.status === 'done' ? 1 : 0) + Math.max(0, calls.length - 1);
  return {
    format: 'vana-saakshi/case-record@1', caseNo: caseNo(claim.id), claimId: claim.id, version,
    claimant: { name: claim.form.name, phone: claim.claimantPhone }, type: claim.type || 'individual', form: claim.form,
    status: claim.status, stage: claim.stage, stageName: STAGES[claim.stage], filedAt: claim.createdAt, filedVia: claim.filedVia,
    history: claim.history.map(h => ({ stage: h.stage, at: h.at, by: h.by, note: h.note })),
    witnesses: claim.witnesses.map(w => ({ name: w.name, age: w.age || null, village: w.village || null, relation: w.relation || null, score: w.score, total: w.total, at: w.at })),
    fieldVisit: { status: claim.fieldVisit.status, date: claim.fieldVisit.date, officer: claim.fieldVisit.officer, areaAcres: claim.fieldVisit.areaAcres, doneAt: claim.fieldVisit.doneAt },
    gramSabha: claim.gramSabha || null, decision: claim.decision || null,
    seals: seals.map(s => ({ block: s.block, type: s.type, name: s.name, at: s.at, contentHash: s.contentHash, hash: s.hash })),
    calls: calls.map(c => ({ docNo: c.docNo, at: c.at, kind: c.kind, direction: c.direction, summary: c.summary, durationSec: c.durationSec, language: c.language, fingerprint: c.fingerprint }))
  };
}

function build(db, claim) {
  const calls = callsOf(db, claim), seals = sealsOf(db, claim);
  const payload = payloadOf(db, claim);
  const fingerprint = ledger.sha256(ledger.canonical(payload));
  // remember each version that was issued, so a paper copy can be checked by number + code
  db.caseRecords = db.caseRecords || [];
  let issued = db.caseRecords.find(r => r.claimId === claim.id && r.version === payload.version);
  if (!issued) { issued = { claimId: claim.id, version: payload.version, fingerprint, issuedAt: new Date().toISOString() }; db.caseRecords.push(issued); store.save(); }
  else if (issued.fingerprint !== fingerprint) { issued.fingerprint = fingerprint; issued.issuedAt = new Date().toISOString(); store.save(); }
  const v = ledger.verifyClaim(db, claim);
  return {
    caseNo: payload.caseNo, version: payload.version, fingerprint, code: ledger.shortCode(fingerprint), updatedAt: issued.issuedAt,
    sealOk: v.ok, chainOk: ledger.verifyChain(db).ok, frc: frcOf(db, claim),
    summary: summary(db, claim, calls, seals), steps: steps(db, claim, calls, seals), calls, seals, payload,
    stats: { days: daysBetween(claim.createdAt, new Date().toISOString()), witnesses: claim.witnesses.length, calls: calls.length, sealed: seals.length + calls.filter(c => c.fingerprint).length }
  };
}

const FIELD_NAMES = { name: 'Claimant name', spouse: 'Husband / wife', familySize: 'Family size', village: 'Village', years: 'Years farmed', crops: 'Crops', district: 'District', 'neighbours.north': 'North boundary', 'neighbours.east': 'East boundary', 'neighbours.south': 'South boundary', 'neighbours.west': 'West boundary' };
function diffForm(sealed, now, path = '') {
  const out = [];
  for (const k of new Set([...Object.keys(sealed || {}), ...Object.keys(now || {})])) {
    const a = (sealed || {})[k], b = (now || {})[k], p = path ? path + '.' + k : k;
    if (a && b && typeof a === 'object' && !Array.isArray(a)) out.push(...diffForm(a, b, p));
    else if (ledger.canonical(a) !== ledger.canonical(b)) out.push({ field: FIELD_NAMES[p] || p, sealed: Array.isArray(a) ? a.join(', ') : a, now: Array.isArray(b) ? b.join(', ') : b });
  }
  return out;
}

// Checks a case record someone shows us
function check(db, { payload, fingerprint, docNo, code }) {
  if (payload) {
    const claim = db.claims.find(c => c.id === payload.claimId);
    if (!claim) return { result: 'unknown', reason: 'There is no claim with this number in Vana Saakshi.' };
    const problems = [];
    // the claim form must match its sealed copy, field by field
    const formSeal = db.ledger.filter(e => e.claimId === claim.id && e.type === 'form').pop();
    if (formSeal) for (const d of diffForm(formSeal.snapshot.form, payload.form)) problems.push(d);
    if (ledger.sha256(ledger.canonical(payload)) !== fingerprint) problems.push({ field: 'Case record', sealed: 'matches its fingerprint', now: 'the details in this copy were changed' });
    else if (!(db.caseRecords || []).some(r => r.claimId === claim.id && r.fingerprint === fingerprint)) problems.push({ field: 'Fingerprint', sealed: 'issued by Vana Saakshi', now: 'never issued for this case' });
    for (const s of payload.seals || []) {
      const e = db.ledger[s.block];
      if (!e || e.contentHash !== s.contentHash || e.hash !== s.hash) problems.push({ field: `Sealed record #${s.block} (${s.name})`, sealed: e ? e.contentHash.slice(0, 16) + '…' : 'not in ledger', now: String(s.contentHash).slice(0, 16) + '…' });
    }
    for (const c of payload.calls || []) {
      if (!c.fingerprint) continue;
      const e = db.ledger.find(x => x.type === 'call' && x.contentHash === c.fingerprint);
      if (!e) problems.push({ field: `Call record ${c.docNo}`, sealed: 'not found in the ledger', now: String(c.fingerprint).slice(0, 16) + '…' });
    }
    const current = payloadOf(db, claim);
    const info = { caseNo: payload.caseNo, claimId: claim.id, version: payload.version, currentVersion: current.version, chainOk: ledger.verifyChain(db).ok, fingerprint };
    if (problems.length) return Object.assign({ result: 'altered', reason: 'This copy does not match the sealed records in the Vana Saakshi ledger. Do not trust it.', changes: problems.slice(0, 10) }, info);
    return Object.assign({ result: 'original', kind: 'case' }, info);
  }
  const m = String(docNo || '').toUpperCase().replace(/\s/g, '').match(/^VS-?CASE-?(\d+)(?:-?V(\d+))?$/);
  if (!m) return null;
  const claimId = 'VS-' + m[1];
  const recs = (db.caseRecords || []).filter(r => r.claimId === claimId && (!m[2] || r.version === Number(m[2])));
  const want = String(code || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  const rec = recs.find(r => want.length >= 8 && r.fingerprint.toUpperCase().startsWith(want));
  const claim = db.claims.find(c => c.id === claimId);
  if (!claim || !recs.length) return { result: 'unknown', reason: 'There is no case record with this number in Vana Saakshi.' };
  const current = payloadOf(db, claim);
  if (!rec) return { result: 'altered', reason: 'The code does not match any issued version of this case record.', caseNo: caseNo(claimId), claimId };
  return { result: 'original', kind: 'case', caseNo: caseNo(claimId), claimId, version: rec.version, currentVersion: current.version, fingerprint: rec.fingerprint, issuedAt: rec.issuedAt };
}

module.exports = { build, check, caseNo, STAGES };

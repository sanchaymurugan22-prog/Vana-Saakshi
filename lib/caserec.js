// The case record: one living document for a claim.
// It brings together the claim form, every step so far, the calls, witness statements
// and every sealed record in the ledger. Each time the case moves, the record gets a
// new version and a new fingerprint, so any copy can be checked against the ledger.

const store = require('./store');
const meetingOf = (db, claim) => (db.gramSabhas || []).filter(m => m.agenda.includes(claim.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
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

// An update call belongs to the step whose news it carries
const CALLBACK_STEP = [[/accepted by FRC|Correction needed/i, 1], [/Witness/i, 2], [/Field visit|Field report/i, 3], [/Gram Sabha/i, 4], [/Sub-division/i, 5], [/Title approved/i, 6]];
function callbackStep(claim, c) {
  for (const [re, s] of CALLBACK_STEP) if (re.test(c.summary || '')) return s;
  return stageAt(claim, c.at);
}

function callsOf(db, claim) {
  return db.calls.filter(c => c.claimId === claim.id).sort((a, b) => a.at.localeCompare(b.at)).map(c => {
    const e = db.ledger.find(x => x.type === 'call' && x.ref === c.id);
    return { id: c.id, at: c.at, kind: c.kind, direction: c.direction, summary: c.summary, durationSec: c.durationSec, language: c.language || 'en',
      phone: c.phone, witnessName: c.witnessName || null, stage: c.kind === 'claim' ? 0 : c.kind === 'witness' ? 2 : c.direction === 'out' ? callbackStep(claim, c) : stageAt(claim, c.at),
      docNo: e ? ledger.docNo(e.index) : null, code: e ? ledger.shortCode(e.contentHash) : null, fingerprint: e ? e.contentHash : null };
  });
}

const SEAL_NAMES = { form: 'Claim form', witness: 'Witness statement', 'field-report': 'Field report', 'frc-check': 'FRC decision', 'gram-sabha': 'Gram Sabha resolution' };
function sealsOf(db, claim) {
  return db.ledger.filter(e => e.claimId === claim.id).map(e => {
    const w = e.type === 'witness' ? claim.witnesses.find(x => x.id === e.ref) : null;
    const fc = e.type === 'frc-check' ? (claim.frcChecks || []).find(x => x.id === e.ref) : null;
    const name = fc ? (fc.kind === 'claim' ? (fc.decision === 'accepted' ? 'FRC accepted the claim' : 'FRC asked for a correction') : `FRC ${fc.decision === 'accepted' ? 'confirmed' : 'rejected'} witness · ${fc.witness}`) : SEAL_NAMES[e.type] + (w ? ' · ' + w.name : '');
    return { block: e.index, type: e.type, name, at: e.at, contentHash: e.contentHash, hash: e.hash,
      stage: e.type === 'form' ? 0 : e.type === 'witness' ? 2 : fc ? (fc.kind === 'claim' ? 1 : 2) : e.type === 'gram-sabha' ? 4 : 3 };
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
      const checks = (claim.frcChecks || []).filter(x => x.kind === 'claim');
      const acc = checks.find(x => x.decision === 'accepted');
      const ret = checks.filter(x => x.decision === 'returned');
      const who = frc ? `${frc}, the FRC member` : 'The FRC member';
      if (acc) {
        s.at = acc.at; s.by = acc.by;
        s.summary = `${who} for ${f.village} checked the claim form (the family, the land, the years and the boundaries) and accepted it on ${fmtWhen(acc.at)}.`;
        s.points = [ret.length ? `First sent back for a correction: ${ret[0].note}` : null, acc.note ? 'FRC note: ' + acc.note : null, 'The decision was sealed in the ledger', `${name} got an automatic call and an SMS asking for two village elders as witnesses`].filter(Boolean);
      } else if (st === 'current') {
        s.summary = ret.length
          ? `${who} checked the claim on ${fmtDate(ret[ret.length - 1].at)} and sent it back for a correction: "${ret[ret.length - 1].note}".`
          : `The claim is with the ${f.village} Forest Rights Committee. ${who} is checking the form: the family, the land, the years and the boundaries.`;
        s.points = [`Received by ${f.village} FRC on ${fmtDate(claim.createdAt)}`];
        s.next = ret.length ? `Call ${frc || 'your FRC member'} or ${TOLL_FREE} to make the correction.` : `${frc || 'Your FRC member'} will check the claim. Vana Saakshi will call you as soon as it is accepted.`;
      } else s.summary = 'The village Forest Rights Committee checks the claim and accepts it.';
    } else if (i === 2) {
      const ok = claim.witnesses.filter(w => w.frc && w.frc.decision === 'accepted');
      const wait = claim.witnesses.filter(w => !w.frc);
      const decided = claim.history.find(h => h.stage === 3);
      const wl = w => `${w.name}${w.age ? ', ' + w.age : ''} (${w.relation || 'elder'}): ${w.score} of ${w.total} answers match · ${w.frc ? (w.frc.decision === 'accepted' ? 'confirmed by FRC' : 'not accepted by FRC: ' + w.frc.note) : 'waiting for FRC check'}`;
      if (st === 'done' && decided) {
        s.summary = `${ok.length} village elders gave witness by phone, and ${frc || 'the FRC member'} confirmed their statements on ${fmtWhen(decided.at)}. Each elder was told only whose land it was and where, never the answers.`;
      } else if (st === 'current') {
        const need = Math.max(0, 2 - ok.length - wait.length);
        s.summary = claim.witnesses.length
          ? `${claim.witnesses.length} elder${claim.witnesses.length > 1 ? 's have' : ' has'} given witness by phone. ${ok.length} confirmed by the FRC member${wait.length ? `, ${wait.length} waiting for the FRC member to check` : ''}.`
          : `The FRC accepted the claim. Now 2 village elders need to call ${TOLL_FREE} and give witness for ${claim.id}. No witness has called yet.`;
        s.next = need ? `Ask ${need} elder${need === 1 ? '' : 's'} who know${need === 1 ? 's' : ''} your land to call ${TOLL_FREE} and say "witness for ${claim.id.slice(3)}".` : `${frc || 'Your FRC member'} is checking the witness statements. Vana Saakshi will call you when they are confirmed.`;
      } else s.summary = 'Two village elders call and give witness. The FRC member checks and confirms each statement.';
      s.points = claim.witnesses.map(wl);
    } else if (i === 3) {
      if (fv.status === 'done') {
        s.at = fv.date || fv.doneAt; s.by = fv.officer;
        const inP = claim.witnesses.filter(w => w.inPerson === 'confirmed').map(w => w.name);
        s.summary = `${fv.officer || 'The field officer'} visited the land on ${fmtWhen(fv.date || fv.doneAt)} with ${name}${frc ? ' and FRC member ' + frc : ''}, walked the whole boundary with GPS and measured ${fv.areaAcres} acres. The report was submitted at ${new Date(fv.doneAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })} and sealed.`;
        s.points = [`${(fv.boundary || []).length} GPS boundary points · ${fv.areaAcres} acres`, `${(fv.photos || []).length} geo-tagged photos of the land`, inP.length ? `${inP.join(' and ')} confirmed their statements in person` : null, fv.report ? 'Officer notes: ' + fv.report : null].filter(Boolean);
      }
      else if (fv.status === 'scheduled') { s.summary = `Officers will visit the land on ${fmtWhen(fv.date)} with ${fv.officer || 'the field officer'} and the FRC.`; s.next = 'Be at your land. No papers are needed, just show the edges of your field.'; }
      else s.summary = st === 'upcoming' ? 'Once the witnesses have called, officers fix a date to walk the land with the family.' : 'Officers will fix a date to visit the land. Vana Saakshi will call with the date.';
    } else if (i === 4) {
      const mtg = meetingOf(db, claim);
      if (gs) {
        s.at = gs.date; s.by = `${f.village} Gram Sabha`;
        s.summary = `The ${f.village} Gram Sabha met on ${fmtWhen(gs.date)}${gs.place ? ' at ' + gs.place : ''} and ${gs.decision === 'approved' ? 'approved' : 'did not approve'} the claim${gs.votesFor != null ? `, ${gs.votesFor} votes for and ${gs.votesAgainst} against` : ''}. ${gs.present}${gs.adults ? ' of ' + gs.adults : ''} adults were present, ${gs.women} of them women.`;
        s.points = [gs.resolutionNo ? 'Resolution ' + gs.resolutionNo : null, gs.claimantPresent != null ? (gs.claimantPresent ? `${name} or the family was present` : `${name} was not present`) : null, gs.secretary ? 'Convened by the Gram Panchayat · secretary ' + gs.secretary : null, gs.reason ? 'Reason: ' + gs.reason : null].filter(Boolean);
      } else if (mtg && mtg.status === 'scheduled') {
        s.summary = `${frc || 'The FRC member'} fixed the Gram Sabha with the ${mtg.convenedBy} for ${fmtWhen(mtg.date)}, at ${mtg.place}. The claim will be read out and the village will vote on it.`;
        s.points = [`Quorum: at least ${Math.ceil(mtg.adults / 2)} of the ${mtg.adults} adults, and one-third of those present must be women`, `${mtg.agenda.length} claim${mtg.agenda.length === 1 ? '' : 's'} on the agenda`, `Convened by the Gram Panchayat · secretary ${mtg.secretary}`].concat((mtg.moves || []).map(x => `Moved from ${fmtWhen(x.from)}${x.reason ? ': ' + x.reason : ''}`));
        s.next = `Come to ${mtg.place} on ${fmtWhen(mtg.date)} with your family, and ask your neighbours to come too. No papers are needed.`;
      } else if (mtg && mtg.status === 'adjourned') {
        s.summary = `The Gram Sabha on ${fmtWhen(mtg.date)} was adjourned because not enough people came (${mtg.attendance.present} of ${mtg.adults}). This is not a rejection.`;
        s.next = `${frc || 'The FRC member'} will fix a new date with the Panchayat. Vana Saakshi will call you.`;
      } else s.summary = st === 'upcoming' ? 'The village meeting will vote on the claim. At least half the adults must be present, and a third of them women.' : `The field visit is done. ${frc || 'The FRC member'} is fixing the Gram Sabha date with the Gram Panchayat. Vana Saakshi will call you with the date and place.`;
    } else if (i === 5 || i === 6) {
      const n = i === 5 ? 'Sub-Divisional Level Committee (SDLC)' : 'District Level Committee (DLC)';
      const done = hist(i + 1)[0] || (dec && claim.stage === i ? null : null);
      if (claim.status === 'rejected' && claim.stage === i && dec) { s.summary = `The ${n} did not accept the claim on ${fmtDate(dec.at)}. Reason: "${dec.reason}".`; s.next = 'You can appeal within 60 days. Vana Saakshi drafts the appeal for you.'; }
      else if (st === 'done' && done) s.summary = `The ${n} passed the claim on ${fmtDate(done.at)}.`;
      else if (st === 'current') s.summary = `The ${n} is reviewing the claim, with the sealed form, witness statements and field report. It has been ${daysBetween(claim.stageSince, new Date().toISOString())} days.`;
      else s.summary = `The ${n} will review the sealed evidence and decide.`;
    } else if (i === 7) {
      s.summary = claim.status === 'titled' ? `The District Level Committee approved the claim. The land title (patta) will be given at the next Gram Sabha.` : 'The land title (patta) is given at the Gram Sabha after the District Level Committee approves.';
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
  if (claim.status === 'titled') now = 'The District Level Committee has approved it, and the land title will be given at the next Gram Sabha.';
  else if (claim.status === 'rejected') now = `It was not accepted by the ${claim.decision ? claim.decision.by : 'committee'}${claim.decision ? ` on ${fmtDate(claim.decision.at)} ("${claim.decision.reason}")` : ''}.${claim.appeal ? ' An appeal has been sent.' : ' An appeal can be made within 60 days.'}`;
  else if (claim.stage === 1) now = claim.frcReturn ? `The FRC member sent it back for a correction: "${claim.frcReturn.note}".` : `It is now at step 2 of 8, waiting for ${frc || 'the FRC member'} to check and accept it.`;
  else if (claim.stage === 2) { const ok = claim.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length, wait = claim.witnesses.filter(w => !w.frc).length; now = `The FRC member accepted it, and it is now at step 3 of 8: ${claim.witnesses.length ? `${claim.witnesses.length} elder${claim.witnesses.length > 1 ? 's have' : ' has'} given witness, ${ok} confirmed${wait ? ' and ' + wait + ' waiting for the FRC check' : ''}.` : 'waiting for 2 village elders to give witness by phone.'}`; }
  else if (claim.stage === 4 && meetingOf(db, claim) && meetingOf(db, claim).status === 'scheduled') { const m = meetingOf(db, claim); now = `The witnesses and the field visit are done, and it is now at step 5 of 8: the ${f.village} Gram Sabha will vote on it on ${fmtWhen(m.date)}, at ${m.place}.`; }
  else if (claim.stage === 4 && claim.fieldVisit.status === 'done') now = `The FRC member confirmed both witnesses, and ${claim.fieldVisit.officer || 'the field officer'} visited the land on ${fmtDate(claim.fieldVisit.doneAt)}, walked the boundary and measured ${claim.fieldVisit.areaAcres} acres. It is now at step 5 of 8, waiting for the ${f.village} Gram Sabha to vote.`;
  else if (claim.stage === 3) now = claim.fieldVisit.status === 'scheduled' ? `It is at step 4 of 8: officers will walk the land on ${fmtWhen(claim.fieldVisit.date)}.` : 'It is at step 4 of 8: the FRC member confirmed both witnesses, and officers are fixing a date to visit the land.';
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
  const version = 1 + Math.max(0, claim.history.length - 2 - (claim.frcChecks || []).length) + claim.witnesses.length + (claim.fieldVisit.status === 'done' ? 1 : 0) + Math.max(0, calls.length - 1) + (claim.frcChecks || []).length;
  return {
    format: 'vana-saakshi/case-record@1', caseNo: caseNo(claim.id), claimId: claim.id, version,
    claimant: { name: claim.form.name, phone: claim.claimantPhone }, type: claim.type || 'individual', form: claim.form,
    status: claim.status, stage: claim.stage, stageName: STAGES[claim.stage], filedAt: claim.createdAt, filedVia: claim.filedVia,
    history: claim.history.map(h => ({ stage: h.stage, at: h.at, by: h.by, note: h.note })),
    witnesses: claim.witnesses.map(w => ({ name: w.name, age: w.age || null, village: w.village || null, relation: w.relation || null, score: w.score, total: w.total, at: w.at, frc: w.frc ? w.frc.decision : 'pending' })),
    frcChecks: (claim.frcChecks || []).map(x => ({ kind: x.kind, witness: x.witness || null, decision: x.decision, by: x.by, note: x.note, at: x.at })),
    fieldVisit: { status: claim.fieldVisit.status, date: claim.fieldVisit.date, officer: claim.fieldVisit.officer, areaAcres: claim.fieldVisit.areaAcres, doneAt: claim.fieldVisit.doneAt },
    gramSabha: claim.gramSabha || null, gramSabhaMeeting: (m => m ? { id: m.id, date: m.date, place: m.place, status: m.status } : null)(meetingOf(db, claim)), decision: claim.decision || null,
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

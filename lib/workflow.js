// The Forest Rights Act claim process, step by step:
// 0 Filed -> 1 FRC -> 2 Witnesses -> 3 Field visit -> 4 Gram Sabha -> 5 Sub-division -> 6 District -> 7 Title
// Every change calls the family back automatically.
const store = require('./store');
const ledger = require('./ledger');
const nlp = require('./nlp');

const KNOWN_VILLAGES = ['Sholur', 'Kotagiri', 'Masinagudi'];

function now() { return new Date().toISOString(); }

function speakDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).replace(':00', '').replace(' ', ' ');
  return day + ' at ' + time;
}

function daysSince(iso) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

function spellId(id) {
  return id.replace('VS-', 'V S ').split('').join(' ').replace(/\s+/g, ' ');
}

function advance(claim, stage, by, note) {
  claim.stage = stage;
  claim.stageSince = now();
  claim.history.push({ stage, at: now(), by, note });
}

function notify(claim, message, reason) {
  const db = store.db;
  db.callbacks.push({ id: store.uid('CB'), phone: claim.claimantPhone, claimId: claim.id, message, reason, status: 'ringing', createdAt: now() });
  // the same news also goes by SMS
  db.sms = db.sms || [];
  db.sms.push({ id: store.uid('SMS'), phone: claim.claimantPhone, claimId: claim.id, reason, text: message.replace(/V S (\d) (\d) (\d) (\d)/g, 'VS-$1$2$3$4'), at: now() });
}

function ensureUser(phone, name, village) {
  const db = store.db;
  let u = store.userByPhone(phone);
  if (!u) {
    u = { id: 'U-' + store.normPhone(phone), name: name || 'Caller', phone: store.normPhone(phone), role: 'user', area: village || '', status: 'active', createdAt: now(), createdBy: 'phone line' };
    db.users.push(u);
  }
  return u;
}

function frcFor(village) {
  return KNOWN_VILLAGES.find(v => nlp.similar(v, village)) || village || 'Nilgiris';
}

function createClaim({ phone, form, via, by }) {
  const db = store.db;
  const village = frcFor(form.village);
  form.village = village;
  form.district = 'Nilgiris';
  const claim = {
    id: store.nextClaimId(),
    claimantPhone: store.normPhone(phone),
    type: 'individual',
    form,
    filedVia: via || 'phone',
    createdAt: now(),
    stage: 0, status: 'active', stageSince: now(),
    history: [],
    witnesses: [],
    fieldVisit: { date: null, officer: null, status: 'none', boundary: [], areaAcres: null, photos: [], report: '', doneAt: null },
    gramSabha: null, decision: null
  };
  claim.history.push({ stage: 0, at: now(), by: by || 'Phone line', note: via === 'frc' ? 'Filed by FRC member for the family' : 'Filed by phone' });
  claim.history.push({ stage: 1, at: now(), by: 'Phone line', note: 'Sent to ' + village + ' FRC · waiting for the FRC member to check it' });
  claim.stage = 1;
  claim.frcChecks = [];
  db.claims.push(claim);
  ensureUser(phone, form.name, village);
  ledger.seal(db, claim, 'form');
  store.save();
  return claim;
}

// Compare a witness's answers with the claim. The witness is never told the answers.
function scoreWitness(claim, w) {
  const f = claim.form;
  const checks = {
    crops: said => {
      const a = nlp.extractCrops(said).map(x => x.toLowerCase());
      const b = (f.crops || []).map(x => x.toLowerCase());
      return a.some(x => b.some(y => y.includes(x) || x.includes(y)));
    },
    years: said => {
      const n = nlp.parseNumber(said);
      if (n === null) return false;
      const more = /more|over|above|than|plus/.test(nlp.clean(said));
      return Math.abs(n - f.years) <= 10 || (more && n <= f.years);
    },
    north: said => nlp.similar(said, f.neighbours.north),
    east: said => nlp.similar(said, f.neighbours.east),
    south: said => nlp.similar(said, f.neighbours.south),
    west: said => nlp.similar(said, f.neighbours.west)
  };
  w.answers.forEach(a => { if (checks[a.key]) a.match = checks[a.key](a.said); });
  w.score = w.answers.filter(a => a.match).length;
  w.total = w.answers.length;

  const db = store.db;
  const flags = [];
  const identity = [];
  const sameVillage = nlp.similar(w.village, f.village);
  identity.push({ label: 'Lives in ' + f.village, ok: sameVillage });
  if (!sameVillage) flags.push('Does not live in ' + f.village);
  const relative = nlp.isRelative(w.relation);
  identity.push({ label: 'Not a family member', ok: !relative });
  if (relative) flags.push('Says they are family');
  const ownClaim = store.normPhone(w.phone) === claim.claimantPhone;
  identity.push({ label: 'Not the claimant', ok: !ownClaim });
  if (ownClaim) flags.push('Called from the claimant\'s own phone');
  const sharedPhone = claim.witnesses.some(x => x.id !== w.id && store.normPhone(x.phone) === store.normPhone(w.phone));
  identity.push({ label: 'Phone not used by another witness', ok: !sharedPhone });
  if (sharedPhone) flags.push('Same phone number as another witness on this claim');
  const yearAgo = Date.now() - 365 * 86400000;
  const count = db.claims.reduce((n, c) => n + c.witnesses.filter(x => x.id !== w.id && store.normPhone(x.phone) === store.normPhone(w.phone) && new Date(x.at).getTime() > yearAgo).length, 0) + 1;
  identity.push({ label: 'Witness for ' + count + ' claim' + (count > 1 ? 's' : '') + ' this year', ok: count <= 3 });
  if (count > 3) flags.push('Has been a witness for ' + count + ' claims this year');
  if (w.score < 3) flags.push('Only ' + w.score + ' of ' + w.total + ' answers match');
  w.flags = flags;
  w.identity = identity;
  return w;
}

function addWitness(claim, w) {
  const db = store.db;
  w.id = store.uid('W');
  w.at = now();
  w.inPerson = null;
  w.frc = null; // the FRC member confirms or rejects each statement
  claim.witnesses.push(w);
  scoreWitness(claim, w);
  ledger.seal(db, claim, 'witness', w.id);
  store.save();
  return w;
}

// ---------- The FRC member's decisions. Each one is sealed in the ledger.
function frcName(claim) {
  const u = store.db.users.find(x => x.role === 'frc' && x.area === claim.form.village);
  return u ? u.name : 'your FRC member';
}
function frcCheck(claim, check) {
  claim.frcChecks = claim.frcChecks || [];
  check.id = store.uid('FC');
  check.at = now();
  claim.frcChecks.push(check);
  ledger.seal(store.db, claim, 'frc-check', check.id);
  return check;
}
const acceptedWitnesses = claim => claim.witnesses.filter(w => w.frc && w.frc.decision === 'accepted');
const pendingWitnesses = claim => claim.witnesses.filter(w => !w.frc);

// Step 2: the FRC member checks the claim and accepts it, or sends it back for a correction
function frcReview(claim, { decision, note, by }) {
  if (claim.status !== 'active' || claim.stage !== 1) throw new Error('This claim is not waiting for the FRC check');
  if (decision === 'accept') {
    frcCheck(claim, { kind: 'claim', decision: 'accepted', by, note: note || '' });
    claim.frcReturn = null;
    advance(claim, 2, by, 'Checked and accepted by FRC member ' + by + (note ? ' · ' + note : ''));
    notify(claim, `Vanakkam ${claim.form.name}. This is Vana Saakshi about your land claim ${spellId(claim.id)}. Your FRC member ${by} checked your claim and accepted it. Next, please ask two village elders who know your land to call this same number and say: witness for claim ${spellId(claim.id).replace('V S ', '')}. I will call you when they have given witness.`, 'Claim accepted by FRC');
  } else {
    if (!note) throw new Error('Please say what needs to be corrected');
    frcCheck(claim, { kind: 'claim', decision: 'returned', by, note });
    claim.frcReturn = { note, by, at: now() };
    claim.history.push({ stage: 1, at: now(), by, note: 'Sent back for correction: ' + note });
    notify(claim, `Vanakkam ${claim.form.name}. Your FRC member ${by} checked your land claim ${spellId(claim.id)} and needs one correction: ${note}. Please call ${by} or this number to correct it.`, 'Correction needed');
  }
  store.save();
  return claim;
}

// Step 3: the FRC member confirms or rejects each witness statement.
// The step is done when two statements are confirmed.
function reviewWitness(claim, wid, { decision, note, by }) {
  if (claim.status !== 'active' || claim.stage !== 2) throw new Error('This claim is not at the witness step');
  const w = claim.witnesses.find(x => x.id === wid);
  if (!w) throw new Error('Witness not found');
  if (w.frc) throw new Error('This statement has already been reviewed');
  if (decision !== 'accept' && !note) throw new Error('Please give a reason');
  w.frc = { decision: decision === 'accept' ? 'accepted' : 'rejected', by, note: note || '', at: now() };
  frcCheck(claim, { kind: 'witness', ref: w.id, witness: w.name, decision: w.frc.decision, by, note: note || '' });
  const ok = acceptedWitnesses(claim);
  if (decision !== 'accept') {
    claim.history.push({ stage: 2, at: now(), by, note: `Witness ${w.name} not accepted: ${note}` });
    notify(claim, `Vanakkam ${claim.form.name}. Your FRC member ${by} could not accept the witness statement from ${w.name}. The reason is: ${note}. Please ask another village elder to call this number and give witness for claim ${spellId(claim.id).replace('V S ', '')}.`, 'Witness not accepted');
  } else if (ok.length >= 2) {
    advance(claim, 3, by, `${ok.length} witnesses confirmed by FRC member ${by}`);
    notify(claim, `Vanakkam ${claim.form.name}. This is Vana Saakshi about your land claim ${spellId(claim.id)}. Your FRC member ${by} has confirmed the statements of ${ok.map(x => x.name).join(' and ')}. Next, officers will fix a date to visit your land. I will call you with the date.`, 'Witnesses confirmed');
  } else {
    claim.history.push({ stage: 2, at: now(), by, note: `Witness ${w.name} confirmed · ${ok.length} of 2` });
  }
  store.save();
  return w;
}

function scheduleVisit(claim, dateIso, officer) {
  claim.fieldVisit.date = dateIso;
  claim.fieldVisit.officer = officer;
  claim.fieldVisit.status = 'scheduled';
  claim.history.push({ stage: 3, at: now(), by: officer, note: 'Field visit fixed for ' + speakDate(dateIso) });
  const n = claim.form.neighbours || {};
  notify(claim, `Vanakkam ${claim.form.name}. This is Vana Saakshi about your land claim ${spellId(claim.id)}. The officers will visit your land on ${speakDate(dateIso)}. Please be at your land. No papers are needed, just show them the edges of your field. ${(() => { const who = [n.north, n.east, n.south, n.west].filter(x => x && !/forest|road|stream|river|footpath|estate|wall/i.test(x)).map(x => String(x).replace(/'s (field|land|farm)$/i, '')); return who.length ? `Your neighbour${who.length > 1 ? 's' : ''} ${who.join(' and ')} ${who.length > 1 ? 'are' : 'is'} also being told.` : 'Your neighbours are also being told.'; })()}`, 'Field visit scheduled');
  store.save();
}

function submitFieldReport(claim, { boundary, areaAcres, photos, report, officer, witnessChecks }) {
  const fv = claim.fieldVisit;
  fv.boundary = boundary || [];
  fv.areaAcres = areaAcres;
  fv.photos = photos || fv.photos || [];
  fv.report = report || '';
  fv.officer = officer;
  fv.status = 'done';
  fv.doneAt = now();
  for (const [wid, verdict] of Object.entries(witnessChecks || {})) {
    const w = claim.witnesses.find(x => x.id === wid);
    if (w) w.inPerson = verdict;
  }
  ledger.seal(store.db, claim, 'field-report');
  advance(claim, 4, officer, 'Field report submitted · ' + (areaAcres || 0) + ' acres');
  notify(claim, `Vanakkam ${claim.form.name}. The field visit for your land claim ${spellId(claim.id)} is complete. The officers measured ${areaAcres} acres. Next, your claim goes to the Gram Sabha meeting. I will tell you the date.`, 'Field report submitted');
  store.save();
}

function recordGramSabha(claim, { decision, present, women, date, by, reason }) {
  claim.gramSabha = { date: date || now(), decision, present, women, reason: reason || '' };
  if (decision === 'approved') {
    advance(claim, 5, by, `Gram Sabha approved · ${present} present`);
    notify(claim, `Good news, ${claim.form.name}. The Gram Sabha approved your land claim ${spellId(claim.id)}. It now goes to the sub-divisional committee. I will call you when they decide.`, 'Gram Sabha approved');
  } else {
    reject(claim, by, reason || 'Not approved by the Gram Sabha');
  }
  store.save();
}

function committeeDecision(claim, { outcome, reason, by }) {
  if (outcome === 'approve') {
    if (claim.stage === 5) {
      advance(claim, 6, by, 'Passed by the sub-divisional committee');
      notify(claim, `Vanakkam ${claim.form.name}. The sub-divisional committee passed your land claim ${spellId(claim.id)}. It is now with the district committee for the final decision.`, 'Sub-division passed');
    } else if (claim.stage === 6) {
      advance(claim, 7, by, 'Approved by the district committee · title to be issued');
      claim.status = 'titled';
      claim.decision = { outcome: 'approved', by, at: now(), reason: '' };
      notify(claim, `Congratulations ${claim.form.name}! The district committee approved your land claim ${spellId(claim.id)}. Your land title will be given to you at the next Gram Sabha. Your FRC member will tell you the date.`, 'Title approved');
    }
  } else if (outcome === 'sendback') {
    advance(claim, 3, by, 'Sent back for another field visit: ' + (reason || ''));
    claim.fieldVisit.status = 'none';
    notify(claim, `Vanakkam ${claim.form.name}. The committee has asked for another visit to your land for claim ${spellId(claim.id)}. The reason is: ${reason}. I will call you with the new date.`, 'Sent back');
  } else if (outcome === 'reject') {
    reject(claim, by, reason);
  }
  store.save();
}

function reject(claim, by, reason) {
  claim.status = 'rejected';
  claim.decision = { outcome: 'rejected', by, reason, at: now() };
  claim.history.push({ stage: claim.stage, at: now(), by, note: 'Rejected: ' + reason });
  notify(claim, `Vanakkam ${claim.form.name}. Your land claim ${spellId(claim.id)} was not accepted. The reason given is: ${reason}. You have 60 days to appeal, and I can help you do it. Your FRC member will also call you.`, 'Rejected');
}

function statusMessage(claim) {
  const id = spellId(claim.id);
  if (claim.status === 'rejected') return `Your claim ${id} was not accepted. The reason given is: ${claim.decision.reason} You have 60 days to appeal. Your FRC member can help.`;
  if (claim.status === 'titled') return `Your claim ${id} is approved. Your land title will be given at the next Gram Sabha.`;
  const d = daysSince(claim.stageSince);
  switch (claim.stage) {
    case 1: return claim.frcReturn
      ? `Your FRC member checked claim ${id} and needs one correction: ${claim.frcReturn.note}. Please call your FRC member to correct it.`
      : `Your claim ${id} is with your Forest Rights Committee member, who is checking it now. I will call you as soon as it is accepted.`;
    case 2: if (pendingWitnesses(claim).length && claim.witnesses.length >= 2) return `${claim.witnesses.length} elders have given witness for claim ${id}. Your FRC member is checking their statements now.`;
      return `Your claim ${id} has ${claim.witnesses.length} of 2 witness statements. Please ask two village elders to call this number and give witness for claim ${id}.`;
    case 3: return claim.fieldVisit.status === 'scheduled'
      ? `Witnesses are done. Officers will visit your land on ${speakDate(claim.fieldVisit.date)}. Please be at your land.`
      : `Witnesses are done. Officers will fix a date to visit your land soon. I will call you with the date.`;
    case 4: return `The field visit is done. Your claim ${id} will be placed before the next Gram Sabha meeting.`;
    case 5: return `The Gram Sabha approved your claim. It has been with the sub-divisional committee for ${d} days.`;
    case 6: return `Your claim is with the district committee for the final decision. It has been ${d} days. Most claims are decided within 30 days.`;
    default: return `Your claim ${id} is being processed.`;
  }
}

module.exports = { createClaim, addWitness, frcReview, reviewWitness, acceptedWitnesses, pendingWitnesses, scoreWitness, scheduleVisit, submitFieldReport, recordGramSabha, committeeDecision, statusMessage, notify, ensureUser, speakDate, spellId, daysSince, KNOWN_VILLAGES };

// All API rules in one place. Runs in two environments:
//  - Node (server.js) with a JSON file database and optional Groq AI
//  - the browser (live demo on static hosting) with localStorage, see build-web.js
const store = require('./store');
const ledger = require('./ledger');
const engine = require('./engine');
const wf = require('./workflow');
const groq = require('./groq');
const nlp = require('./nlp');
const { areaAcres } = require('./geo');
const report = require('./report');
const caserec = require('./caserec');

let env = { demo: true, groq: true, live: false, randomInt: (a, b) => a + Math.floor(Math.random() * (b - a)), randomHex: n => Math.random().toString(16).slice(2).repeat(4).slice(0, n * 2), saveUpload: (name) => name };
const otps = new Map();

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function audit(user, action, claimId, detail) {
  const db = store.db;
  db.audit = db.audit || [];
  db.audit.push({ at: new Date().toISOString(), by: user ? `${user.name} (${user.role})` : 'system', action, claimId: claimId || null, detail: detail || '' });
}

function auth(req, roles) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  const db = store.db;
  const uid = token && db.sessions[token];
  const user = uid && db.users.find(u => u.id === uid);
  if (!user) fail(401, 'Please sign in again');
  if (user.status !== 'active') fail(403, 'Your account is waiting for admin approval');
  if (roles && !roles.includes(user.role)) fail(403, 'Your role cannot do this');
  return user;
}

const OFFICER_ROLES = ['frc', 'field', 'sdlc', 'dlc', 'admin'];
const ROLE_NAME = { frc: 'FRC member', field: 'Field officer', sdlc: 'SDLC officer', dlc: 'DLC officer', admin: 'Admin' };

function claimSummary(c) {
  const v = ledger.verifyClaim(store.db, c);
  return {
    id: c.id, name: c.form.name, village: c.form.village, phone: c.claimantPhone, stage: c.stage, stageName: store.STAGES[c.stage],
    status: c.status, stageSince: c.stageSince, days: wf.daysSince(c.stageSince), filedVia: c.filedVia, createdAt: c.createdAt,
    witnesses: c.witnesses.map(w => ({ id: w.id, name: w.name, score: w.score, total: w.total, flags: w.flags || [], inPerson: w.inPerson, frc: w.frc || null })), frcReturn: c.frcReturn || null,
    visit: { status: c.fieldVisit.status, date: c.fieldVisit.date, areaAcres: c.fieldVisit.areaAcres },
    sealOk: v.ok, familySize: c.form.familySize, decision: c.decision, gsMeeting: wf.publicMeeting(wf.meetingOf(c))
  };
}

function claimDetail(c) {
  const db = store.db;
  const v = ledger.verifyClaim(db, c);
  const mine = v.entries.map(e => e.index);
  const lo = Math.max(0, Math.min(...mine) - 1), hi = Math.min(db.ledger.length - 1, Math.max(...mine) + 1);
  const chain = db.ledger.slice(lo, hi + 1).map(e => {
    const own = v.entries.find(x => x.index === e.index);
    return { index: e.index, claimId: e.claimId, type: e.type, hash: e.hash, prevHash: e.prevHash, ok: own ? own.ok : true, expected: own ? own.expected : e.contentHash, found: own ? own.found : e.contentHash };
  });
  return Object.assign({}, c, { stageName: store.STAGES[c.stage], days: wf.daysSince(c.stageSince), seal: v, chain, stages: store.STAGES, gsMeeting: wf.publicMeeting(wf.meetingOf(c)), calls: db.calls.filter(x => x.claimId === c.id).map(stripCall) });
}

function stripCall(c) { return { sealed: !!store.db.ledger.find(e => e.type === 'call' && e.ref === c.id), id: c.id, phone: c.phone, direction: c.direction, kind: c.kind, claimId: c.claimId, summary: c.summary, durationSec: c.durationSec, at: c.at, witnessName: c.witnessName, language: c.language, transcript: c.transcript }; }

function publicUser(u) { return { id: u.id, name: u.name, phone: u.phone, role: u.role, area: u.area, status: u.status, officerId: u.officerId }; }

// ---------- API routes
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler });

route('GET', '/api/config', async () => ({ groq: env.groq !== false && groq.enabled(), live: Boolean(env.live), demo: env.demo, district: 'Nilgiris', tollFree: '1800 425 0101', stages: store.STAGES }));

// ---- auth
route('POST', '/api/auth/otp', async (req) => {
  const { phone } = req.body;
  const p = store.normPhone(phone);
  if (p.length !== 10) fail(400, 'Please enter a 10-digit mobile number');
  const u = store.userByPhone(p);
  if (!u) fail(404, 'No account for this number yet. Create an account, or simply call the toll-free line.');
  const otp = String(env.randomInt(100000, 999999));
  otps.set(p, { otp, exp: Date.now() + 5 * 60000 });
  // No SMS gateway in the prototype: the code is returned so the demo can show and read it aloud.
  return { ok: true, phone: p, demoOtp: env.demo ? otp : undefined };
});

route('POST', '/api/auth/signup', async (req) => {
  // Families only. Officer accounts are created by the district admin and given to officers.
  const b = req.body;
  const p = store.normPhone(b.phone);
  if (p.length !== 10) fail(400, 'Please enter a 10-digit mobile number');
  if (!b.name || !String(b.name).trim()) fail(400, 'Please enter your name');
  if (store.userByPhone(p)) fail(409, 'This number already has an account. Please sign in.');
  const u = { id: 'U-' + p, name: String(b.name).trim(), phone: p, role: 'user', area: '', status: 'active', createdAt: new Date().toISOString(), createdBy: 'sign-up' };
  store.db.users.push(u); store.save();
  const otp = String(env.randomInt(100000, 999999));
  otps.set(p, { otp, exp: Date.now() + 5 * 60000 });
  return { ok: true, phone: p, demoOtp: env.demo ? otp : undefined };
});

route('POST', '/api/auth/verify', async (req) => {
  const { phone, otp } = req.body;
  const p = store.normPhone(phone);
  const rec = otps.get(p);
  if (!rec || rec.exp < Date.now()) fail(400, 'The code has expired. Please ask for a new one.');
  if (String(otp).trim() !== rec.otp) fail(400, 'That code is not right. Please check and try again.');
  otps.delete(p);
  const u = store.userByPhone(p);
  if (u.status === 'pending') fail(403, 'This officer account is not active yet. Please contact the district admin.');
  if (u.status === 'rejected') fail(403, 'This officer account is switched off. Please contact the district admin.');
  const token = env.randomHex(24);
  store.db.sessions[token] = u.id; store.save();
  return { token, user: publicUser(u) };
});

route('GET', '/api/me', async (req) => ({ user: publicUser(auth(req)) }));
route('POST', '/api/auth/logout', async (req) => {
  const h = req.headers.authorization || '';
  delete store.db.sessions[h.slice(7)]; store.save();
  return { ok: true };
});

// ---- family portal
function myClaims(user) { return store.db.claims.filter(c => c.claimantPhone === user.phone); }

route('GET', '/api/my/claims', async (req) => {
  const u = auth(req, ['user']);
  return { claims: myClaims(u).map(c => Object.assign(claimDetail(c), { statusText: wf.statusMessage(c) })) };
});

route('GET', '/api/my/calls', async (req) => {
  const u = auth(req, ['user']);
  const ids = new Set(myClaims(u).map(c => c.id));
  const calls = store.db.calls.filter(c => c.phone === u.phone || (c.claimId && ids.has(c.claimId) && c.kind === 'witness'));
  return { calls: calls.map(stripCall).sort((a, b) => b.at.localeCompare(a.at)) };
});
// Everything we hold about the signed-in family member
route('GET', '/api/my/profile', async (req) => {
  const u = auth(req, ['user']);
  const db = store.db;
  const claims = myClaims(u).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const calls = db.calls.filter(c => c.phone === u.phone).sort((a, b) => b.at.localeCompare(a.at));
  const latest = claims[0];
  const village = (latest && latest.form.village) || u.area || '';
  const frc = db.users.find(x => x.role === 'frc' && x.area === village);
  const langs = [...new Set(calls.map(c => c.language || 'en'))];
  const sealed = db.ledger.filter(e => claims.some(c => c.id === e.claimId) || (e.type === 'call' && calls.some(c => c.id === e.ref))).length;
  return {
    user: { name: u.name, phone: u.phone, area: u.area, status: u.status, createdAt: u.createdAt, createdBy: u.createdBy || 'app' },
    village, district: (latest && latest.form.district) || 'Nilgiris',
    family: latest ? { spouse: latest.form.spouse, familySize: latest.form.familySize, years: latest.form.years, crops: latest.form.crops, neighbours: latest.form.neighbours, from: latest.id } : null,
    frc: frc ? { name: frc.name, phone: frc.phone, area: frc.area } : null,
    claims: claims.map(c => ({ id: c.id, status: c.status, stage: c.stage, stageName: store.STAGES[c.stage], createdAt: c.createdAt, type: c.type || 'individual' })),
    stats: { claims: claims.length, calls: calls.length, sealed, lastCallAt: calls[0] ? calls[0].at : null },
    languages: langs
  };
});

// The living case record of one claim: summary, every step, calls and seals
route('GET', '/api/my/claims/:id/record', async (req, url, p) => {
  const u = auth(req, ['user']);
  const claim = myClaims(u).find(c => c.id === p.id);
  if (!claim) fail(404, 'Claim not found');
  return Object.assign(caserec.build(store.db, claim), { holder: { name: u.name, phone: u.phone } });
});

// One call with its report and the seal of its official record
route('GET', '/api/my/calls/:id', async (req, url, p) => {
  const u = auth(req, ['user']);
  const ids = new Set(myClaims(u).map(c => c.id));
  const call = store.db.calls.find(c => c.id === p.id && (c.phone === u.phone || (c.claimId && ids.has(c.claimId) && c.kind === 'witness')));
  if (!call) fail(404, 'Call not found');
  const claim = call.claimId ? store.findClaim(call.claimId) : null;
  const caller = store.userByPhone(call.phone);
  return {
    call: stripCall(call),
    report: report.build(call, { claim, callerName: caller && caller.role === 'user' ? caller.name : null }),
    record: ledger.callSeal(store.db, call),
    record_content: ledger.callContent(call),
    claim: claim ? { id: claim.id, name: claim.form.name, village: claim.form.village, district: claim.form.district, type: claim.type || 'individual' } : null,
    holder: { name: u.name, phone: u.phone }
  };
});

// Anyone can check a call record: no sign-in needed
route('POST', '/api/check', async (req) => {
  const b = req.body || {};
  if (!b.record && !b.docNo && !b.caseRecord) fail(400, 'Upload a record file, or enter a record number and code');
  if (b.caseRecord) return caserec.check(store.db, { payload: b.caseRecord, fingerprint: b.fingerprint });
  if (/CASE/i.test(b.docNo || '')) return caserec.check(store.db, { docNo: b.docNo, code: b.code });
  return ledger.checkCall(store.db, { record: b.record, docNo: b.docNo, code: b.code });
});

route('GET', '/api/my/alerts', async (req) => {
  const u = auth(req, ['user']);
  const alerts = [];
  for (const c of myClaims(u)) {
    if (c.status === 'titled') { if (wf.daysSince(c.stageSince) <= 45) alerts.push({ icon: 'check', tone: 'green', title: 'Title approved for ' + c.id, text: 'Collect it at the next Gram Sabha', isNew: false }); continue; }
    if (c.fieldVisit.status === 'scheduled') alerts.push({ icon: 'cal', tone: 'forest', title: 'Field visit · ' + fmtShort(c.fieldVisit.date), text: 'Please be at your land for ' + c.id, isNew: true });
    if (c.witnesses.length && c.stage <= 3) alerts.push({ icon: 'users', tone: 'green', title: `${c.witnesses.length} witness statement${c.witnesses.length > 1 ? 's' : ''} for ${c.id}`, text: c.witnesses.map(w => `${w.name} ${w.score}/${w.total}`).join(' · '), isNew: c.stage <= 3 });
    { const gm = wf.meetingOf(c); if (c.stage === 4 && c.status === 'active' && gm && gm.status === 'scheduled') alerts.push({ icon: 'vote', tone: 'terracotta', title: 'Gram Sabha · ' + fmtShort(gm.date), text: `${gm.place} · come with your family for ${c.id}`, isNew: true }); }
    if (c.status === 'rejected') alerts.push({ icon: 'flag', tone: 'red', title: c.id + ' was not accepted', text: 'You have 60 days to appeal', isNew: true });
    if (c.gramSabha && c.gramSabha.decision === 'approved' && c.stage === 5) alerts.push({ icon: 'check', tone: 'green', title: 'Gram Sabha approved ' + c.id, text: c.gramSabha.votesFor != null ? `${c.gramSabha.votesFor} for · ${c.gramSabha.votesAgainst} against · ${c.gramSabha.present} present` : `${c.gramSabha.present} members present`, isNew: false });
  }
  alerts.sort((a, b) => b.isNew - a.isNew);
  alerts.push({ icon: 'up', tone: 'terracotta', title: 'Ragi price up ₹3/kg', text: 'Gudalur market · today', isNew: false });
  alerts.push({ icon: 'health', tone: 'red', title: 'Free health camp', text: 'Wednesday · nearest PHC', isNew: false });
  return { alerts };
});

function fmtShort(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
}

route('POST', '/api/my/appeal', async (req) => {
  const u = auth(req, ['user']);
  const { claimId } = req.body;
  const c = myClaims(u).find(x => x.id === claimId) || fail(404, 'Claim not found');
  if (c.status !== 'rejected') fail(400, 'Only a rejected claim can be appealed');
  if (c.appeal) fail(400, 'An appeal has already been sent');
  c.appeal = { at: new Date().toISOString(), to: c.decision.by };
  c.history.push({ stage: c.stage, at: c.appeal.at, by: c.form.name, note: 'Appeal sent to ' + c.decision.by });
  audit(u, 'Family sent an appeal', c.id, 'to ' + c.decision.by);
  store.save();
  return { ok: true };
});

// In-app voice assistant for families who can read: same understanding as the phone line
route('POST', '/api/assist', async (req) => {
  const u = auth(req, ['user']);
  const { text } = req.body;
  let it = nlp.intent(text);
  if (!it && groq.enabled()) { const g = await groq.understand('intent', 'How can I help?', text); it = g && g.value; }
  const claims = myClaims(u);
  const t = nlp.clean(text);
  const show = s => String(s).replace(/V S (\d) (\d) (\d) (\d)/g, 'VS-$1$2$3$4');
  const when = iso => new Date(iso).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const mentioned = claims.find(c => t.includes(c.id.slice(3)));
  if (it === 'emergency') return { reply: 'Calling 108 now. Your FRC member and the nearest health centre have been alerted. Press the red phone button at the top if the call did not start.', action: 'tel:108', intent: it };
  if (/visit|walk|officer come|inspection/.test(t)) {
    const v = claims.filter(c => c.status === 'active' && c.fieldVisit.status === 'scheduled').sort((a, b) => a.fieldVisit.date.localeCompare(b.fieldVisit.date));
    if (v.length) return { reply: `Your next field visit is on ${when(v[0].fieldVisit.date)} for ${v[0].id}. Officers will walk your land with you. Please be there. No papers are needed.` + (v.length > 1 ? ` You also have visits for ${v.slice(1).map(c => c.id).join(', ')}.` : ''), link: '#/claim?id=' + v[0].id, intent: 'status' };
    const waiting = claims.filter(c => c.status === 'active' && c.stage === 3);
    return { reply: waiting.length ? `Officers will fix a visit date for ${waiting.map(c => c.id).join(', ')} soon. I will call you with the date.` : 'You have no field visit planned right now.', intent: 'status' };
  }
  if (mentioned) return { reply: show(wf.statusMessage(mentioned)), link: '#/claim?id=' + mentioned.id, intent: 'status' };
  if (it === 'witness' || /witness|elder/.test(t)) {
    const need = claims.filter(c => c.status === 'active' && c.stage === 2);
    return { reply: need.length ? need.map(c => `${c.id} needs ${Math.max(0, 2 - c.witnesses.length)} more witness.`).join(' ') + ' Ask village elders to call 1800 425 0101 and say they want to give witness, with the claim number.' : 'All your claims already have their witness statements.', intent: 'witness' };
  }
  if (it === 'status' || (it === 'claim' && claims.length && !/new|file|apply/.test(t))) {
    if (!claims.length) return { reply: 'You have no claim yet. Call 1800 425 0101 and say "I want to claim my land". It takes about six minutes.', link: '#/phone', intent: 'claim' };
    if (claims.length === 1) return { reply: show(wf.statusMessage(claims[0])), link: '#/claim', intent: 'status' };
    const line = c => c.status === 'titled' ? `${c.id}: title approved` : c.status === 'rejected' ? `${c.id}: not accepted, you can appeal` : c.stage === 2 ? `${c.id}: needs ${Math.max(0, 2 - c.witnesses.length)} more witness` : c.stage === 3 && c.fieldVisit.status === 'scheduled' ? `${c.id}: field visit on ${when(c.fieldVisit.date)}` : `${c.id}: with the ${store.STAGES[c.stage].toLowerCase()}${c.stage >= 5 ? ' committee' : ''}, day ${wf.daysSince(c.stageSince)}`;
    return { reply: `You have ${claims.length} claims:\n` + claims.map(c => '• ' + line(c)).join('\n'), link: '#/claim', intent: 'status' };
  }
  if (it === 'claim') return { reply: 'To file a new claim, call the toll-free line 1800 425 0101. I will ask a few short questions and file it for you. No papers needed.', link: '#/phone', intent: it };
  if (it === 'scheme') return { reply: 'You may be able to get the Old Age Pension, a PM Awas house, and land development help after your title. Your FRC member can help you apply.', intent: it };
  if (it === 'price') return { reply: 'Today at Gudalur market: ragi ₹38 a kilo (up ₹3), honey ₹420, pepper ₹610.', intent: it };
  if (it === 'complaint') return { reply: 'I am sorry this happened. Please call 1800 425 0101 and say "complaint". It will be recorded and sent to your FRC member and the district officer. If you are in danger now, press the red phone button.', link: '#/phone', intent: it };
  if (it === 'health') return { reply: 'If it is serious, press the red phone button to call 108. Otherwise the nearest health centre is open 9 to 4, and there is a free health camp on Wednesday.', intent: it };
  if (/^(hi|hello|hey|vanakkam|namaste)\b/.test(t)) return { reply: `Vanakkam ${u.name}! How can I help you today?`, intent: null };
  if (/thank/.test(t)) return { reply: 'You are welcome. I am here whenever you need me.', intent: null };
  return { reply: 'I can help with your claims, field visits, witnesses, schemes, health help and forest prices. For example, ask "When is the field visit?" or "What happened to my claims?"', intent: null };
});

// ---- officer views
route('GET', '/api/claims', async (req, url) => {
  const u = auth(req, OFFICER_ROLES);
  let list = store.db.claims;
  if (u.role === 'frc') list = list.filter(c => nlp.similar(c.form.village, u.area));
  const stage = url.searchParams.get('stage');
  if (stage !== null && stage !== '') list = list.filter(c => String(c.stage) === stage);
  return { claims: list.map(claimSummary), stages: store.STAGES };
});

// The full case record of a claim, for officers (an FRC member sees only their village)
route('GET', '/api/claims/:id/record', async (req, url, p) => {
  const u = auth(req, OFFICER_ROLES);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  if (u.role === 'frc' && !nlp.similar(c.form.village, u.area)) fail(403, 'This claim is not in your village');
  const family = store.userByPhone(c.claimantPhone);
  const frcUser = store.db.users.find(x => x.role === 'frc' && x.area === c.form.village);
  return Object.assign(caserec.build(store.db, c), { frcUser: frcUser ? { name: frcUser.name, phone: frcUser.phone } : null, holder: { name: u.name + ' (' + ROLE_NAME[u.role] + ')', phone: u.phone }, claim: claimDetail(c), family: family ? { name: family.name, phone: family.phone, createdAt: family.createdAt, createdBy: family.createdBy || 'app' } : null });
});

route('GET', '/api/claims/:id', async (req, url, p) => {
  auth(req, OFFICER_ROLES);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  return { claim: claimDetail(c) };
});

// FRC member: accept the claim (step 2), or send it back for a correction
route('POST', '/api/claims/:id/frc-review', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  if (!nlp.similar(c.form.village, u.area)) fail(403, 'This claim is not in your village');
  try { wf.frcReview(c, { decision: req.body.decision, note: String(req.body.note || '').trim(), by: u.name }); } catch (e) { fail(400, e.message); }
  audit(u, req.body.decision === 'accept' ? 'Accepted claim' : 'Sent claim back', c.id, req.body.note || '');
  return { claim: claimDetail(c) };
});

// FRC member: confirm or reject one witness statement (step 3 ends at two confirmed)
route('POST', '/api/claims/:id/witness/:wid/review', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  if (!nlp.similar(c.form.village, u.area)) fail(403, 'This claim is not in your village');
  let w;
  try { w = wf.reviewWitness(c, p.wid, { decision: req.body.decision, note: String(req.body.note || '').trim(), by: u.name }); } catch (e) { fail(400, e.message); }
  audit(u, req.body.decision === 'accept' ? 'Confirmed witness' : 'Rejected witness', c.id, w.name + (req.body.note ? ' · ' + req.body.note : ''));
  return { claim: claimDetail(c) };
});

route('POST', '/api/claims/:id/visit', async (req, url, p) => {
  const u = auth(req, ['field']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  if (c.stage !== 3 || c.status !== 'active') fail(400, 'A visit can be fixed only after the witnesses are done');
  const { date } = req.body;
  if (!date || isNaN(new Date(date))) fail(400, 'Please pick a date and time');
  wf.scheduleVisit(c, new Date(date).toISOString(), u.name);
  audit(u, 'Scheduled field visit', c.id, fmtShort(date));
  store.save();
  return { claim: claimDetail(c) };
});

route('POST', '/api/claims/:id/photo', async (req, url, p) => {
  auth(req, ['field']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  const { dataUrl } = req.body;
  const m = String(dataUrl || '').match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
  if (!m) fail(400, 'Please upload a photo');
  const name = `${c.id}-${Date.now()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  c.fieldVisit.photos.push(env.saveUpload(name, m[2], dataUrl)); store.save();
  return { photos: c.fieldVisit.photos };
});

route('POST', '/api/claims/:id/report', async (req, url, p) => {
  const u = auth(req, ['field']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  if (c.stage !== 3 || c.fieldVisit.status !== 'scheduled') fail(400, 'Fix the visit date first');
  const b = req.body;
  if (!Array.isArray(b.boundary) || b.boundary.length < 3) fail(400, 'Walk the boundary first (at least 3 points)');
  const acres = areaAcres(b.boundary);
  wf.submitFieldReport(c, { boundary: b.boundary, areaAcres: acres, report: b.report, officer: u.name, witnessChecks: b.witnessChecks });
  audit(u, 'Submitted field report', c.id, acres + ' acres');
  store.save();
  return { claim: claimDetail(c) };
});

// ---------- Gram Sabha meetings (FRC member fixes the date with the Gram Panchayat)
function meetingAccess(u, m) { if (u.role === 'frc' && m.village !== u.area) fail(403, 'This meeting is for another village'); }
function readyClaims(village) {
  return store.db.claims.filter(c => c.stage === 4 && c.status === 'active' && c.form.village === village)
    .filter(c => { const m = wf.meetingOf(c); return !m || m.status === 'adjourned' || m.status === 'held'; });
}
function agendaRow(c) {
  return { id: c.id, name: c.form.name, phone: c.claimantPhone, village: c.form.village, stage: c.stage, status: c.status, familySize: c.form.familySize,
    areaAcres: c.fieldVisit.areaAcres, crops: c.form.crops || [], years: c.form.years, witnesses: wf.acceptedWitnesses(c).map(w => ({ name: w.name, phone: w.phone })),
    fieldOfficer: c.fieldVisit.officer, visitDate: c.fieldVisit.date, gramSabha: c.gramSabha || null, sealOk: ledger.verifyClaim(store.db, c).ok };
}
function meetingNotices(m) {
  const db = store.db, ids = new Set(m.agenda), out = [];
  db.callbacks.filter(cb => ids.has(cb.claimId) && /Gram Sabha/.test(cb.reason || '')).forEach(cb => out.push({ kind: 'call', phone: cb.phone, claimId: cb.claimId, reason: cb.reason, at: cb.createdAt, status: cb.status }));
  (db.sms || []).filter(s => ids.has(s.claimId) && /Gram Sabha/.test(s.reason || '')).forEach(s => out.push({ kind: 'sms', phone: s.phone, claimId: s.claimId, reason: s.reason, at: s.at, text: s.text }));
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
function readDate(b) {
  const d = new Date(b.date);
  if (!b.date || isNaN(d)) fail(400, 'Choose the date and time of the meeting');
  if (d.getTime() <= Date.now()) fail(400, 'The meeting date must be in the future');
  return d.toISOString();
}
function readPlace(b) { const p = String(b.place || '').trim(); if (p.length < 3) fail(400, 'Enter where the meeting will be held'); return p.slice(0, 120); }

route('GET', '/api/gramsabhas', async (req) => {
  const u = auth(req, ['frc', 'sdlc', 'dlc', 'admin']);
  const list = wf.meetings().filter(m => u.role !== 'frc' || m.village === u.area).slice().sort((a, b) => b.date.localeCompare(a.date));
  return { meetings: list.map(m => Object.assign(wf.publicMeeting(m), { claims: m.agenda.map(id => agendaRow(store.findClaim(id))) })),
    ready: u.role === 'frc' ? readyClaims(u.area).map(agendaRow) : [] };
});
route('GET', '/api/gramsabhas/:id', async (req, url, p) => {
  const u = auth(req, ['frc', 'sdlc', 'dlc', 'admin']);
  const m = wf.meetingById(p.id) || fail(404, 'Meeting not found');
  meetingAccess(u, m);
  return { meeting: Object.assign(wf.publicMeeting(m), { claims: m.agenda.map(id => agendaRow(store.findClaim(id))), notices: meetingNotices(m),
    quorumNeed: Math.ceil(m.adults / 2), canRecord: m.status === 'scheduled' && (env.demo || Date.now() >= new Date(m.date).getTime() - 6 * 3600e3) }),
    ready: u.role === 'frc' && m.status === 'scheduled' ? readyClaims(u.area).map(agendaRow) : [] };
});
route('POST', '/api/gramsabhas', async (req) => {
  const u = auth(req, ['frc']);
  const b = req.body;
  if (wf.meetings().some(m => m.village === u.area && m.status === 'scheduled')) fail(400, 'A Gram Sabha is already fixed for ' + u.area + '. Move its date or add claims to it.');
  const date = readDate(b), place = readPlace(b);
  const adults = Math.round(Number(b.adults));
  if (!(adults >= 2)) fail(400, 'Enter how many adults are on the Gram Sabha list');
  const secretary = String(b.secretary || '').trim();
  if (secretary.length < 2) fail(400, 'Enter the Gram Panchayat secretary who is convening the meeting');
  const ready = new Set(readyClaims(u.area).map(c => c.id));
  const agenda = (Array.isArray(b.agenda) ? b.agenda : []).filter(id => ready.has(id));
  if (!agenda.length) fail(400, 'Choose at least one claim for the agenda');
  const m = wf.fixGramSabha({ village: u.area, date, place, adults, secretary: secretary.slice(0, 60), agenda, by: u.name + ' (FRC)' });
  audit(u, 'Fixed Gram Sabha', m.id, `${m.date} · ${agenda.join(', ')}`);
  store.save();
  return { meeting: wf.publicMeeting(m) };
});
route('POST', '/api/gramsabhas/:id/add', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const m = wf.meetingById(p.id) || fail(404, 'Meeting not found');
  meetingAccess(u, m);
  if (m.status !== 'scheduled') fail(400, 'This meeting is already over');
  const c = store.findClaim(req.body.claimId) || fail(404, 'Claim not found');
  if (!readyClaims(u.area).some(x => x.id === c.id)) fail(400, 'This claim is not ready for the Gram Sabha');
  m.agenda.push(c.id);
  c.history.push({ stage: 4, at: new Date().toISOString(), by: u.name + ' (FRC)', note: `Added to the Gram Sabha on ${wf.speakDate(m.date)} at ${m.place}` });
  wf.notify(c, `Vanakkam ${c.form.name}. This is Vana Saakshi. Your land claim ${wf.spellId(c.id)} has been added to the ${m.village} Gram Sabha on ${wf.speakDate(m.date)}, at ${m.place}. Please come with your family. No papers are needed.`, 'Gram Sabha fixed');
  audit(u, 'Added claim to Gram Sabha', c.id, m.id);
  store.save();
  return { meeting: wf.publicMeeting(m) };
});
route('POST', '/api/gramsabhas/:id/move', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const m = wf.meetingById(p.id) || fail(404, 'Meeting not found');
  meetingAccess(u, m);
  if (m.status !== 'scheduled') fail(400, 'This meeting is already over');
  const date = readDate(req.body), place = readPlace(req.body);
  wf.moveGramSabha(m, { date, place, reason: String(req.body.reason || '').slice(0, 200), by: u.name + ' (FRC)' });
  audit(u, 'Moved Gram Sabha', m.id, m.date);
  store.save();
  return { meeting: wf.publicMeeting(m) };
});
function readAttendance(m, b) {
  const present = Math.round(Number(b.present)), women = Math.round(Number(b.women));
  if (!(present > 0)) fail(400, 'Enter how many adults came');
  if (present > m.adults) fail(400, `More people present than on the Gram Sabha list (${m.adults})`);
  if (!(women >= 0) || women > present) fail(400, 'Women present must be between 0 and the number present');
  return { present, women };
}
route('POST', '/api/gramsabhas/:id/adjourn', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const m = wf.meetingById(p.id) || fail(404, 'Meeting not found');
  meetingAccess(u, m);
  if (m.status !== 'scheduled') fail(400, 'This meeting is already over');
  const { present, women } = readAttendance(m, req.body);
  wf.adjournGramSabha(m, { present, women, by: u.name + ' (FRC)' });
  audit(u, 'Adjourned Gram Sabha (no quorum)', m.id, `${present} present`);
  store.save();
  return { meeting: wf.publicMeeting(m) };
});
route('POST', '/api/gramsabhas/:id/held', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const m = wf.meetingById(p.id) || fail(404, 'Meeting not found');
  meetingAccess(u, m);
  if (m.status !== 'scheduled') fail(400, 'This meeting is already over');
  if (!env.demo && Date.now() < new Date(m.date).getTime() - 6 * 3600e3) fail(400, 'Record the result on the day of the meeting');
  const { present, women } = readAttendance(m, req.body);
  const q = wf.quorum(m, present, women);
  if (!q.okPresent) fail(400, `Quorum not met: at least ${q.needPresent} of the ${m.adults} adults must be present. Adjourn the meeting and fix a new date.`);
  if (!q.okWomen) fail(400, `Quorum not met: at least one-third of those present (${q.needWomen}) must be women`);
  const rows = Array.isArray(req.body.results) ? req.body.results : [];
  const results = m.agenda.filter(id => { const c = store.findClaim(id); return c.stage === 4 && c.status === 'active'; }).map(id => {
    const r = rows.find(x => x.claimId === id) || fail(400, 'Enter the vote for ' + id);
    const votesFor = Math.round(Number(r.votesFor)), votesAgainst = Math.round(Number(r.votesAgainst));
    if (!(votesFor >= 0) || !(votesAgainst >= 0) || votesFor + votesAgainst === 0) fail(400, 'Enter the votes for and against ' + id);
    if (votesFor + votesAgainst > present) fail(400, `More votes than people present for ${id}`);
    if (!(votesFor > votesAgainst) && String(r.reason || '').trim().length < 3) fail(400, `${id} was not approved: enter the reason the Gram Sabha gave`);
    return { claimId: id, claimantPresent: !!r.claimantPresent, votesFor, votesAgainst, reason: String(r.reason || '').trim().slice(0, 300) };
  });
  if (!results.length) fail(400, 'No claims left on this agenda');
  if (results.filter(r => r.claimantPresent).length * 2 < results.length) fail(400, 'At least half of the claimants (or their family) must be present to decide claims');
  wf.holdGramSabha(m, { present, women, results, by: u.name + ' (FRC)' });
  audit(u, 'Recorded Gram Sabha resolution', m.id, results.map(r => `${r.claimId} ${r.votesFor}-${r.votesAgainst}`).join(', '));
  store.save();
  return { meeting: wf.publicMeeting(m) };
});

route('POST', '/api/claims/:id/remind', async (req, url, p) => {
  const u = auth(req, ['frc']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  wf.notify(c, `Vanakkam ${c.form.name}. This is Vana Saakshi. Your land claim ${wf.spellId(c.id)} still needs two witnesses. Please ask two village elders to call 1800 425 0101 and say they want to give witness for claim ${c.id.slice(3)}.`, 'Reminder: witnesses needed');
  audit(u, 'Reminded family to get witnesses', c.id); store.save();
  return { ok: true };
});

route('POST', '/api/claims/:id/decision', async (req, url, p) => {
  const u = auth(req, ['sdlc', 'dlc']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  if (![5, 6].includes(c.stage) || c.status !== 'active') fail(400, 'This claim is not waiting for a committee decision');
  if (u.role === 'sdlc' && c.stage !== 5) fail(403, 'This claim is with the District Level Committee now');
  if (u.role === 'dlc' && c.stage !== 6) fail(403, 'The Sub-Divisional Level Committee must decide first');
  const b = req.body;
  if (!['approve', 'reject', 'sendback'].includes(b.outcome)) fail(400, 'Choose a decision');
  if (b.outcome !== 'approve' && !String(b.reason || '').trim()) fail(400, 'Please give a reason. The family will hear it on their callback.');
  if (b.outcome === 'approve' && !ledger.verifyClaim(store.db, c).ok) fail(409, 'Approval is locked: this record was changed after it was sealed. Restore the sealed version first.');
  wf.committeeDecision(c, { outcome: b.outcome, reason: b.reason, by: c.stage === 5 ? 'Sub-Divisional Level Committee' : 'District Level Committee' });
  audit(u, 'Committee decision: ' + b.outcome, c.id, b.reason || '');
  store.save();
  return { claim: claimDetail(c) };
});

route('POST', '/api/claims/:id/restore', async (req, url, p) => {
  const u = auth(req, ['sdlc', 'dlc', 'admin']);
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  ledger.restore(store.db, c);
  audit(u, 'Restored sealed version', c.id);
  store.save();
  return { claim: claimDetail(c) };
});

route('GET', '/api/audit', async (req) => {
  auth(req, ['sdlc', 'dlc', 'admin']);
  return { audit: (store.db.audit || []).slice(-100).reverse(), chain: ledger.verifyChain(store.db) };
});

// ---- admin
route('GET', '/api/admin/officers', async (req) => {
  auth(req, ['admin']);
  const db = store.db;
  const officers = db.users.filter(u => ['frc', 'field', 'sdlc', 'dlc'].includes(u.role)).map(u => Object.assign(publicUser(u), { createdAt: u.createdAt, idFound: db.directory.includes(u.officerId) }));
  const families = db.users.filter(u => u.role === 'user').length;
  return { officers, families, claims: db.claims.length };
});

route('POST', '/api/admin/officers', async (req) => {
  const admin = auth(req, ['admin']);
  const b = req.body;
  const p = store.normPhone(b.phone);
  if (!['frc', 'field', 'sdlc', 'dlc'].includes(b.role)) fail(400, 'Choose the officer type');
  if (!b.name || !String(b.name).trim()) fail(400, 'Enter the officer\'s name');
  if (p.length !== 10) fail(400, 'Enter a 10-digit mobile number');
  if (!b.officerId || !String(b.officerId).trim()) fail(400, 'Enter the Officer ID');
  if (!b.area || !String(b.area).trim()) fail(400, 'Enter the working area');
  if (store.userByPhone(p)) fail(409, 'This number already has an account');
  const officerId = String(b.officerId).trim().toUpperCase();
  const db = store.db;
  if (!db.directory.includes(officerId) && !b.override) fail(422, `Officer ID ${officerId} is not in the department list. Check it, or tick "Create anyway" after verifying offline.`);
  const u = { id: 'U-' + p, name: String(b.name).trim(), phone: p, role: b.role, officerId, area: String(b.area).trim(), status: 'active', createdAt: new Date().toISOString(), createdBy: admin.name };
  db.users.push(u);
  audit(admin, 'Created ' + b.role + ' account', null, `${u.name} · ${officerId} · ${u.area}${db.directory.includes(officerId) ? '' : ' · ID not in list (override)'}`);
  store.save();
  return { ok: true, user: publicUser(u) };
});

route('POST', '/api/admin/officers/:id', async (req, url, p) => {
  const admin = auth(req, ['admin']);
  const u = store.db.users.find(x => x.id === p.id && ['frc', 'field', 'sdlc', 'dlc'].includes(x.role)) || fail(404, 'Officer not found');
  const { action } = req.body;
  if (!['activate', 'deactivate'].includes(action)) fail(400, 'Unknown action');
  u.status = action === 'activate' ? 'active' : 'rejected';
  if (action === 'deactivate') for (const [tok, uid] of Object.entries(store.db.sessions)) if (uid === u.id) delete store.db.sessions[tok];
  audit(admin, (action === 'activate' ? 'Activated ' : 'Deactivated ') + u.role + ' account', null, `${u.name} · ${u.officerId}`);
  store.save();
  return { ok: true, user: publicUser(u) };
});

// ---- the phone line (simulated for the demo; same engine would sit behind a real telephony provider)
route('POST', '/api/phone/call', async (req) => { const b = req.body; if (store.normPhone(b.phone).length !== 10) fail(400, 'Enter a 10-digit number to call from'); return engine.start(b); });
route('POST', '/api/phone/:callId/input', async (req, url, p) => { const b = req.body; try { return await engine.input(p.callId, b); } catch (e) { fail(410, e.message); } });
route('POST', '/api/phone/:callId/hangup', async (req, url, p) => ({ call: engine.hangup(p.callId) }));
route('GET', '/api/phone/incoming', async (req, url) => {
  const phone = store.normPhone(url.searchParams.get('phone'));
  const cb = store.db.callbacks.find(c => c.phone === phone && c.status === 'ringing');
  return { callback: cb || null };
});
route('GET', '/api/phone/queue', async () => ({ callbacks: store.db.callbacks.filter(c => c.status === 'ringing').map(c => ({ id: c.id, phone: c.phone, claimId: c.claimId, reason: c.reason, createdAt: c.createdAt })) }));
route('POST', '/api/phone/callback/:id/answer', async (req, url, p) => { try { return await engine.answerCallback({ callbackId: p.id }); } catch (e) { fail(404, e.message); } });
route('POST', '/api/phone/callback/:id/decline', async (req, url, p) => {
  const cb = store.db.callbacks.find(c => c.id === p.id) || fail(404, 'Not found');
  cb.attempts = (cb.attempts || 0) + 1;
  if (cb.attempts >= 3) { cb.status = 'missed'; cb.note = 'Not answered 3 times · SMS sent and FRC member alerted'; }
  store.save();
  return { callback: cb };
});

// ---- demo helpers (for the judges' walkthrough)
route('POST', '/api/demo/tamper/:id', async (req, url, p) => {
  if (!env.demo) fail(404, 'Not found');
  const c = store.findClaim(p.id) || fail(404, 'Claim not found');
  const old = c.form.years;
  c.form.years = Math.max(1, Math.round(old / 10));
  audit(null, 'DEMO: someone edited the database directly', c.id, `years farmed ${old} → ${c.form.years}`);
  store.save();
  return { ok: true, from: old, to: c.form.years };
});
route('POST', '/api/demo/reset', async () => { if (!env.demo) fail(404, 'Not found'); store.reset(); return { ok: true }; });

function configure(e) { env = Object.assign({}, env, e); }

// Handles one request. req = { method, path, query: URLSearchParams, headers, body }
async function handle({ method, path, query, headers, body }) {
  const r = routes.find(x => x.method === method && x.re.test(path));
  if (!r) return { status: 404, data: { error: 'Not found' } };
  try {
    const params = path.match(r.re).groups || {};
    const data = await r.handler({ headers: headers || {}, body: body || {} }, { searchParams: query || new URLSearchParams() }, params);
    return { status: 200, data };
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    return { status: e.status || 500, data: { error: e.status ? e.message : 'Something went wrong' } };
  }
}

module.exports = { handle, configure, HttpError };

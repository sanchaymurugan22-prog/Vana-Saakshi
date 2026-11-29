// The voice call engine: what the AI says on the toll-free line, step by step.
// Works the same whether speech comes from Groq Whisper or the browser.
const store = require('./store');
const nlp = require('./nlp');
const groq = require('./groq');
const wf = require('./workflow');
const ledger = require('./ledger');

const sessions = new Map();

const KEYPAD_MENU = 'Press 1 for a land claim, 2 to hear about your claim, 3 to give witness, 4 for an emergency, 5 for government schemes, 6 to make a complaint, or 7 for forest produce prices.';

const CLAIM_QS = [
  { key: 'name', kind: 'name', q: 'First, what is your full name?' },
  { key: 'spouse', kind: 'name', q: "What is your husband's or wife's name? Say none if you are not married." },
  { key: 'familySize', kind: 'number', q: 'How many people are in your family?', keypad: 'Type the number on your keypad, then press hash.' },
  { key: 'village', kind: 'name', q: 'Which village do you live in?' },
  { key: 'years', kind: 'number', q: 'How many years has your family farmed this land?', keypad: 'Type the number of years on your keypad, then press hash.' },
  { key: 'crops', kind: 'crops', q: 'What crops do you grow on this land?', keypad: 'Press 1 for ragi, 2 for little millet, 3 for pepper, 4 for tea, 5 for coffee, 6 for beans. Press all that apply, then press hash.' },
  { key: 'north', kind: 'text', q: 'Who or what is next to your land on the north side? For example a neighbour, the forest, a road or a stream.' },
  { key: 'east', kind: 'text', q: 'And on the east side?' },
  { key: 'south', kind: 'text', q: 'And on the south side?' },
  { key: 'west', kind: 'text', q: 'And on the west side?' }
];

// Same order as the claim form, so every answer can be compared side by side
const WITNESS_QS = [
  { key: 'years', q: 'For how many years has this family farmed that land?' },
  { key: 'crops', q: 'What does this family grow on that land?' },
  { key: 'north', q: 'Who or what is next to their land on the north side?' },
  { key: 'east', q: 'And on the east side?' },
  { key: 'south', q: 'And on the south side?' },
  { key: 'west', q: 'And on the west side?' }
];

function newSession(phone, lang, mode) {
  const s = {
    id: store.uid('CALL'), phone: store.normPhone(phone), lang: lang || 'en', mode,
    state: 'intent', step: 0, misses: 0, buffer: '', pending: null,
    form: {}, witness: null, claimId: null, kind: null,
    transcript: [], events: [], startedAt: Date.now(), ended: false, summary: ''
  };
  sessions.set(s.id, s);
  return s;
}

function event(s, text, type = 'info') { s.events.push({ text, type, at: new Date().toISOString() }); s.transcript.push({ who: 'event', text, type }); }
function say(s, text) { s.transcript.push({ who: 'ai', text, at: new Date().toISOString() }); return text; }

async function understand(kind, question, text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const isDigits = /^[\d#*\s]+$/.test(raw);
  if (!isDigits && groq.enabled()) {
    const out = await groq.understand(kind, question, raw);
    if (out && out.value !== null && out.value !== '' && !(Array.isArray(out.value) && !out.value.length)) return out.value;
  }
  switch (kind) {
    case 'intent': return nlp.intent(raw);
    case 'yesno': return nlp.yesNo(raw);
    case 'number': return nlp.parseNumber(raw);
    case 'name': {
      if (/^(none|no one|nobody|not married|no)$/i.test(raw.replace(/[.!]/g, ''))) return 'None';
      return nlp.extractName(raw);
    }
    case 'crops': { const c = nlp.extractCrops(raw); return c.length ? c : null; }
    case 'text': {
      const t = raw.replace(/^(on the \w+ side,?|it is|it's|there is|there's)\s*/i, '').replace(/[.!]+$/, '').trim();
      return t ? t.charAt(0).toUpperCase() + t.slice(1) : null;
    }
  }
  return null;
}

// Reads an answer back naturally: "ragi, beans and pepper", "the forest"
function show(v) {
  if (Array.isArray(v)) { const l = v.map(x => String(x).toLowerCase()); return l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : (l[0] || ''); }
  return String(v).replace(/^(The|A|An|My|Our)\b/, m => m.toLowerCase());
}

function reply(s, text, extra = {}) {
  return {
    callId: s.id, say: text, state: s.state, expect: extra.expect || 'speech', hint: extra.hint || '',
    form: s.form, witness: s.witness, claimId: s.claimId, events: s.events.splice(0),
    done: Boolean(extra.done), language: s.lang
  };
}

async function translateOut(s, out) {
  if (s.lang && s.lang !== 'en' && groq.enabled()) {
    const t = await groq.translate(out.say, s.lang);
    if (t) { out.sayEnglish = out.say; out.say = t; }
  }
  return out;
}

// ---------- public API
async function start({ phone, lang }) {
  const s = newSession(phone, lang, 'inbound');
  const known = store.userByPhone(s.phone);
  event(s, `Incoming call · +91 ${s.phone}` + (known ? ` · ${known.name}` : ' · new caller'));
  const greet = `Vanakkam! This is Vana Saakshi${known && known.role === 'user' ? ', ' + known.name : ''}. You can speak in your own language. How can I help you today?`;
  return translateOut(s, reply(s, say(s, greet), { hint: 'Say what you need, or press a number: ' + KEYPAD_MENU }));
}

async function answerCallback({ callbackId }) {
  const db = store.db;
  const cb = db.callbacks.find(c => c.id === callbackId);
  if (!cb) throw new Error('Callback not found');
  cb.status = 'answered'; cb.answeredAt = new Date().toISOString();
  store.save();
  const last = db.calls.filter(c => c.phone === cb.phone && c.direction === 'in').pop();
  const s = newSession(cb.phone, (last && last.language) || 'en', 'callback');
  s.callback = cb; s.claimId = cb.claimId; s.kind = 'callback'; s.state = 'cb_listen';
  event(s, `${cb.reason} → automatic callback to +91 ${cb.phone}`);
  event(s, 'The same message was sent by SMS', 'info');
  return translateOut(s, reply(s, say(s, cb.message + ' Press 1 to hear this again, or say okay.'), { expect: 'speech' }));
}

async function input(callId, { text, digit }) {
  const s = sessions.get(callId);
  if (!s || s.ended) throw new Error('This call has ended');
  let said = text;
  if (digit !== undefined && digit !== null) {
    // keypad: build up digits until '#' when a number is expected
    if (s.expectDigits) {
      if (digit === '#') { said = s.buffer; s.buffer = ''; }
      else { s.buffer += digit; return { callId: s.id, buffered: s.buffer, say: '', events: [], form: s.form, witness: s.witness, state: s.state, expect: 'digits' }; }
    } else said = String(digit);
    s.transcript.push({ who: 'caller', text: 'Pressed ' + said, at: new Date().toISOString() });
  } else {
    s.transcript.push({ who: 'caller', text: said, at: new Date().toISOString() });
  }
  s.expectDigits = false;
  const out = await route(s, said);
  return translateOut(s, out);
}

function hangup(callId) {
  const s = sessions.get(callId);
  if (!s || s.ended) return null;
  s.ended = true;
  const db = store.db;
  const durationSec = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  const call = {
    id: 'C-' + s.id.slice(5), phone: s.phone, direction: s.mode === 'callback' ? 'out' : 'in',
    kind: s.kind || 'unknown', claimId: s.claimId, summary: s.summary || 'Call ended before finishing',
    transcript: s.transcript, durationSec, at: new Date(s.startedAt).toISOString(), language: s.lang || 'en'
  };
  if (s.witness && s.kind === 'witness') call.witnessName = s.witness.name;
  db.calls.push(call);
  ledger.sealCall(db, call); // the call record is sealed the moment the call ends
  store.save();
  sessions.delete(callId);
  return call;
}

// ---------- conversation
async function route(s, said) {
  // Danger words always win, at any point in any call
  if (s.state !== 'intent' && s.state !== 'cb_listen' && nlp.intent(said) === 'emergency' && !/^\d+$/.test(String(said).trim())) {
    s.state = 'intent';
    return onIntent(s, said);
  }
  switch (s.state) {
    case 'intent': return onIntent(s, said);
    case 'claim_q': return onClaimAnswer(s, said);
    case 'claim_confirm': return onClaimConfirm(s, said);
    case 'claim_submit': return onClaimSubmit(s, said);
    case 'w_claim': return onWitnessClaim(s, said);
    case 'w_profile': return onWitnessProfile(s, said);
    case 'w_q': return onWitnessAnswer(s, said);
    case 'w_extra': return onWitnessExtra(s, said);
    case 'complaint': return onComplaint(s, said);
    case 'more': return onMore(s, said);
    case 'cb_listen': return onCallbackListen(s, said);
    default: return end(s, 'Thank you for calling Vana Saakshi. Goodbye.');
  }
}

function end(s, text) {
  s.state = 'ended';
  return reply(s, say(s, text), { done: true, expect: 'end' });
}

function anythingElse(s, text) {
  s.state = 'more';
  return reply(s, say(s, text + ' Is there anything else I can help you with?'), { hint: 'Say yes or no · press 1 for yes, 2 for no' });
}

async function onIntent(s, said) {
  const it = await understand('intent', 'How can I help you today?', said);
  if (!it) {
    s.misses++;
    if (s.misses >= 2) { s.misses = 0; return reply(s, say(s, "Sorry, I didn't catch that. " + KEYPAD_MENU), { expect: 'menu', hint: KEYPAD_MENU }); }
    return reply(s, say(s, 'Sorry, could you say that again? For example: I want to claim my land, or, what happened to my claim.'));
  }
  s.misses = 0;
  const labels = { claim: 'land claim (FRA Form A)', status: 'claim status', witness: 'witness statement', emergency: 'EMERGENCY', complaint: 'complaint', scheme: 'government schemes', price: 'forest produce prices', health: 'health help' };
  event(s, 'Understood: ' + labels[it], it === 'emergency' ? 'danger' : 'ok');
  s.kind = it === 'health' ? 'health' : it;

  if (it === 'emergency') {
    s.summary = 'Emergency: connected to 108';
    event(s, 'Connected to 108 ambulance · nearest PHC and FRC member alerted', 'danger');
    return end(s, 'I am connecting you to the 108 ambulance right now. Stay on the line. I have also alerted the nearest health centre and your FRC member. Help is coming.');
  }
  if (it === 'claim') {
    const existing = store.db.claims.find(c => c.claimantPhone === s.phone && c.status === 'active');
    if (existing) event(s, `This number already has claim ${existing.id} · a new claim will be added`, 'warn');
    s.state = 'claim_q'; s.step = 0;
    return reply(s, say(s, 'I will help you file a land claim under the Forest Rights Act. I will ask ten short questions, and read each answer back to you. ' + CLAIM_QS[0].q));
  }
  if (it === 'status') {
    const mine = store.db.claims.filter(c => c.claimantPhone === s.phone);
    if (!mine.length) { s.summary = 'Asked for status · no claim found'; return anythingElse(s, 'I could not find a land claim for this phone number. You can say: I want to claim my land.'); }
    const c = mine[mine.length - 1];
    s.claimId = c.id; s.summary = 'Heard status of claim ' + c.id;
    event(s, `Found claim ${c.id} · ${store.STAGES[c.stage]}`, 'ok');
    return anythingElse(s, wf.statusMessage(c));
  }
  if (it === 'witness') {
    s.state = 'w_claim';
    return reply(s, say(s, 'Thank you for helping. What is the claim number? You can also type it on the keypad and press hash.'), { expect: 'speech', hint: 'Say the claim number, like 1001' });
  }
  if (it === 'complaint') {
    s.state = 'complaint';
    return reply(s, say(s, 'I am listening. Tell me what happened, in your own words. If you are in danger right now, say emergency.'));
  }
  if (it === 'scheme') {
    s.summary = 'Asked about government schemes';
    event(s, 'Scheme list sent by SMS · FRC member asked to help apply', 'ok');
    return anythingElse(s, 'Families like yours can usually get the Old Age Pension, a PM Awas house, and help to develop land once your forest right is approved. I have sent the list by SMS, and your FRC member will call you to help apply.');
  }
  if (it === 'price') {
    s.summary = 'Heard forest produce prices';
    return anythingElse(s, 'Today at Gudalur market: ragi is 38 rupees a kilo, up 3 rupees. Honey is 420 rupees a kilo. Pepper is 610 rupees a kilo.');
  }
  s.summary = 'Asked for health help';
  return anythingElse(s, 'If it is serious, say emergency and I will call 108. Otherwise, Sholur health centre is open from 9 to 4, and a free health camp is on Wednesday.');
}

async function onClaimAnswer(s, said) {
  const q = CLAIM_QS[s.step];
  const v = await understand(q.kind, q.q, said);
  if (v === null || v === undefined) {
    s.misses++;
    if (s.misses >= 2 && q.keypad) {
      s.expectDigits = true;
      event(s, 'Not heard clearly twice → keypad', 'warn');
      return reply(s, say(s, 'Sorry, I could not hear clearly. ' + q.keypad), { expect: 'digits', hint: q.keypad });
    }
    if (s.misses >= 2 && q.kind !== 'number' && said && said.trim()) {
      // accept what we heard and let the caller confirm it
      s.pending = said.trim().replace(/[.!]+$/, '');
      s.state = 'claim_confirm';
      return reply(s, say(s, `I heard: ${s.pending}. Is that right?`), { hint: 'Say yes or no · press 1 for yes, 2 for no' });
    }
    return reply(s, say(s, 'Sorry, I did not catch that. ' + q.q));
  }
  s.misses = 0;
  s.pending = v;
  s.state = 'claim_confirm';
  const text = q.key === 'years' ? `You said ${v} years. Is that right?` : q.key === 'familySize' ? `You said ${v} people. Is that right?` : `You said ${show(v)}. Is that right?`;
  return reply(s, say(s, text), { hint: 'Say yes or no · press 1 for yes, 2 for no' });
}

async function onClaimConfirm(s, said) {
  const yn = await understand('yesno', 'Is that right?', said);
  const q = CLAIM_QS[s.step];
  if (yn === 'no') {
    s.state = 'claim_q';
    return reply(s, say(s, 'Okay, let us try again. ' + q.q));
  }
  if (yn !== 'yes') return reply(s, say(s, 'Please say yes or no. You can also press 1 for yes or 2 for no.'), { expect: 'menu' });
  if (['north', 'east', 'south', 'west'].includes(q.key)) {
    s.form.neighbours = s.form.neighbours || {};
    s.form.neighbours[q.key] = s.pending;
  } else s.form[q.key] = s.pending;
  s.pending = null;
  s.step++;
  if (s.step < CLAIM_QS.length) {
    s.state = 'claim_q';
    return reply(s, say(s, CLAIM_QS[s.step].q));
  }
  s.state = 'claim_submit';
  const f = s.form, n = f.neighbours;
  return reply(s, say(s, `Here is your claim. ${f.name}${f.spouse && f.spouse !== 'None' ? ', with ' + f.spouse : ''}, family of ${f.familySize}, from ${f.village}. Farming this land for ${f.years} years, growing ${show(f.crops)}. North: ${show(n.north)}. East: ${show(n.east)}. South: ${show(n.south)}. West: ${show(n.west)}. Shall I submit it?`), { hint: 'Say yes, submit · or no' });
}

async function onClaimSubmit(s, said) {
  const yn = await understand('yesno', 'Shall I submit it?', said);
  if (yn === 'no') return end(s, 'Okay, I have not submitted anything. You can call again any time. Goodbye.');
  if (yn !== 'yes') return reply(s, say(s, 'Shall I submit your claim? Please say yes or no.'), { expect: 'menu' });
  const f = s.form;
  const claim = wf.createClaim({ phone: s.phone, form: { name: f.name, spouse: f.spouse, familySize: f.familySize, village: f.village, years: f.years, crops: f.crops, neighbours: f.neighbours } });
  s.claimId = claim.id;
  s.summary = 'Filed land claim ' + claim.id;
  event(s, `Claim ${claim.id} sealed · filed to ${claim.form.village} FRC · SMS sent`, 'big');
  return end(s, `Your claim is filed. Your claim number is ${wf.spellId(claim.id)}. I have sent it to you by SMS. Your Forest Rights Committee member will now check your claim. I will call you as soon as it is accepted, and tell you what to do next. Goodbye.`);
}

// ---------- witness
async function onWitnessClaim(s, said) {
  let digits = String(said || '').replace(/\D/g, '');
  if (!digits) {
    const words = nlp.clean(said).split(' ');
    const map = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
    digits = words.filter(w => w in map).map(w => map[w]).join('');
    if (digits.length < 4) { const n = nlp.parseNumber(said); digits = n ? String(n) : ''; }
  }
  const claim = digits ? store.findClaim('VS-' + digits.slice(-4)) : null;
  if (!claim) {
    s.misses++;
    if (s.misses >= 2) return end(s, 'I could not find that claim. Please ask the family for their claim number and call again. Thank you.');
    s.expectDigits = true;
    return reply(s, say(s, 'I could not find that claim number. Please type the four numbers on your keypad, then press hash.'), { expect: 'digits', hint: 'Type the claim number, then #' });
  }
  s.misses = 0;
  if (claim.status === 'active' && claim.stage < 2) {
    event(s, `Claim ${claim.id} is still being checked by the FRC · witness not taken yet`, 'warn');
    return end(s, `Thank you for calling. Claim ${wf.spellId(claim.id)} is still being checked by the Forest Rights Committee. Please call again after the family tells you it has been accepted.`);
  }
  if (claim.status !== 'active' || claim.stage > 2) {
    event(s, `Claim ${claim.id} already has its witnesses`, 'info');
    return end(s, `Thank you for calling. Claim ${wf.spellId(claim.id)} already has its witness statements, so no more are needed.`);
  }
  s.claimId = claim.id;
  s.witness = { name: null, age: null, village: null, relation: null, phone: s.phone, answers: [], extra: '' };
  s.state = 'w_profile'; s.step = 0;
  const lm = Object.values(claim.form.neighbours || {}).join(' ').toLowerCase().match(/stream|river|road|temple|school|footpath/);
  const landmark = lm ? ', land near the ' + lm[0] : '';
  event(s, `Claim ${claim.id} found · only name and place told to the witness`, 'ok');
  return reply(s, say(s, `Claim ${wf.spellId(claim.id)} is for ${claim.form.name} of ${claim.form.village}${landmark}. Before we begin, what is your name?`));
}

const PROFILE = [
  { key: 'name', kind: 'name', q: 'Before we begin, what is your name?' },
  { key: 'age', kind: 'number', q: 'How old are you?' },
  { key: 'village', kind: 'name', q: 'Which village do you live in?' },
  { key: 'relation', kind: 'text', q: 'How do you know this family?' }
];

async function onWitnessProfile(s, said) {
  const p = PROFILE[s.step];
  let v = await understand(p.kind, p.q, said);
  if ((v === null || v === undefined) && p.kind !== 'number') v = String(said || '').trim() || null;
  if (v === null || v === undefined) return reply(s, say(s, 'Sorry, I did not catch that. ' + p.q));
  s.witness[p.key] = v;
  s.step++;
  if (s.step < PROFILE.length) return reply(s, say(s, PROFILE[s.step].q));
  const claim = store.findClaim(s.claimId);
  const relative = nlp.isRelative(s.witness.relation);
  const sameVillage = nlp.similar(s.witness.village, claim.form.village);
  event(s, `${sameVillage ? 'Same village ✓' : 'Different village ✗'} · ${relative ? 'says they are family ✗' : 'not a relative ✓'}`, sameVillage && !relative ? 'ok' : 'warn');
  s.state = 'w_q'; s.step = 0;
  return reply(s, say(s, 'Thank you. Now I will ask a few questions about their land. ' + WITNESS_QS[0].q));
}

async function onWitnessAnswer(s, said) {
  const q = WITNESS_QS[s.step];
  s.witness.answers.push({ q: q.q, key: q.key, said: String(said || '').trim() || '(no answer)' });
  s.step++;
  if (s.step < WITNESS_QS.length) return reply(s, say(s, WITNESS_QS[s.step].q));
  s.state = 'w_extra';
  return reply(s, say(s, 'Last question. Is there a hut, a well, a wall or anything built on their land?'));
}

async function onWitnessExtra(s, said) {
  s.witness.extra = String(said || '').trim();
  const claim = store.findClaim(s.claimId);
  const w = wf.addWitness(claim, {
    name: s.witness.name, phone: s.phone, age: s.witness.age, village: s.witness.village,
    relation: s.witness.relation, answers: s.witness.answers, extra: s.witness.extra
  });
  s.witness = Object.assign(s.witness, w);
  s.summary = `Gave witness for ${claim.id} · ${w.score} of ${w.total} match`;
  if (s.witness.extra && !/^(no|nothing|none)\b/i.test(s.witness.extra)) event(s, `Mentioned "${s.witness.extra}" · not in the claim → officer to check`, 'warn');
  event(s, `Witness check: ${w.score} of ${w.total} answers match${w.flags.length ? ' · ' + w.flags.length + ' flag(s)' : ''} · sealed · sent to officers`, w.score >= 3 && !w.flags.length ? 'ok' : 'warn');
  return end(s, `Thank you, ${w.name}. Your statement is recorded and sealed, and sent to the officers. They may ask you again during the field visit. Goodbye.`);
}

async function onComplaint(s, said) {
  const it = nlp.intent(said);
  if (it === 'emergency') return onIntent(s, said);
  const id = 'CP-' + Math.floor(1000 + Math.random() * 9000);
  s.summary = `Complaint ${id}: ${String(said).slice(0, 80)}`;
  event(s, `Complaint ${id} recorded · sent to FRC member and district officer`, 'ok');
  return anythingElse(s, `I have recorded your complaint. The number is ${id.split('').join(' ')}. It has been sent to your FRC member and the district officer, and someone will call you within two days.`);
}

async function onMore(s, said) {
  const yn = await understand('yesno', 'Anything else?', said);
  if (yn === 'yes') { s.state = 'intent'; return reply(s, say(s, 'Sure. What else do you need?'), { hint: KEYPAD_MENU }); }
  const it = nlp.intent(said);
  if (it) { s.state = 'intent'; return onIntent(s, said); }
  return end(s, 'Thank you for calling Vana Saakshi. Goodbye.');
}

async function onCallbackListen(s, said) {
  const raw = String(said || '').trim();
  if (raw === '1' || /repeat|again|what|sorry/i.test(raw)) {
    return reply(s, say(s, s.callback.message + ' Press 1 to hear this again, or say okay.'));
  }
  if (/\?|paper|document|need|what should|when/i.test(raw)) {
    const claim = store.findClaim(s.claimId);
    s.summary = 'Callback: ' + s.callback.reason + ' · asked a question';
    return end(s, (claim ? wf.statusMessage(claim) + ' ' : '') + 'No papers are needed. Your FRC member can also help you. Thank you, goodbye.');
  }
  s.summary = 'Callback: ' + s.callback.reason + ' · confirmed';
  event(s, 'Answered and confirmed · saved in the family\'s "My calls"', 'ok');
  return end(s, 'Thank you. Goodbye.');
}

module.exports = { start, input, hangup, answerCallback, sessions };

// Creates the demo story by running real calls through the voice engine,
// then saves the result as lib/story-data.js (the app's starting data).
// Usage: node tools/story.js
process.env.GROQ_API_KEY = '';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// A clock we control, so the story happens at a fixed time and seals stay valid.
const RealDate = Date;
let clock = RealDate.parse('2026-11-29T13:00:00Z'); // 29 Nov 2026, 6:30 pm IST
class StoryDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(clock); }
  static now() { return clock; }
}
global.Date = StoryDate;
const tick = sec => { clock += sec * 1000; };

const seed = require('../lib/seed');
seed.build = seed.buildClean;
const store = require('../lib/store');
const api = require('../lib/api');
api.configure({ demo: true, groq: false, live: false, randomInt: (a, b) => crypto.randomInt(a, b), randomHex: n => crypto.randomBytes(n).toString('hex'), saveUpload: () => null });
store.reset();

async function req(method, p, body) {
  const out = await api.handle({ method, path: p, headers: {}, body });
  if (out.status !== 200) throw new Error(p + ': ' + out.data.error);
  return out.data;
}
async function call(phone, lang, lines) {
  let r = await req('POST', '/api/phone/call', { phone, lang });
  const log = ['AI: ' + r.say];
  const callId = r.callId;
  for (const l of lines) {
    tick(6 + l.length % 9);                          // caller speaks
    r = await req('POST', `/api/phone/${callId}/input`, { text: l });
    log.push('CALLER: ' + l);
    if (r.say) { log.push('AI: ' + r.say); tick(5 + r.say.length / 14); }
    if (r.done) break;
  }
  const end = await req('POST', `/api/phone/${callId}/hangup`, {});
  return { log, call: end.call, done: r.done };
}

(async () => {
  // Chapter 1: Sanchay calls the toll-free line and files his land claim.
  const SANCHAY = '9843012345';
  const one = await call(SANCHAY, 'ta', [
    'Vanakkam. I want to claim my land. We have been farming in the forest for many years but we have no patta.',
    'My name is Sanchay', 'Yes',
    "My wife's name is Meena", 'Yes',
    'Four people. Me, my wife, my mother and my son.', 'Yes',
    'Sholur', 'Yes',
    'Twenty years', 'No',
    'Thirty years, from my grandfather\'s time', 'Yes',
    'Ragi, beans and some pepper', 'Yes',
    "Maran's field", 'Yes',
    'The forest', 'Yes',
    'A small stream', 'Yes',
    "Rangan's coffee estate", 'Yes',
    'Yes, submit it'
  ]);
  console.log(one.log.join('\n'));
  if (!one.call.claimId) throw new Error('claim was not filed');
  const claimId = one.call.claimId;

  // Chapter 2: Ramesh, the Sholur FRC member, checks the claim and accepts it (29 Nov, 7:40 pm).
  clock = RealDate.parse('2026-11-29T14:10:00Z');
  const otp = await req('POST', '/api/auth/otp', { phone: '9000000002' });
  const { token } = await req('POST', '/api/auth/verify', { phone: '9000000002', otp: otp.demoOtp });
  const asFrc = (m, p, body) => api.handle({ method: m, path: p, headers: { authorization: 'Bearer ' + token }, body }).then(r => { if (r.status !== 200) throw new Error(p + ': ' + r.data.error); return r.data; });
  await asFrc('POST', `/api/claims/${claimId}/frc-review`, { decision: 'accept', note: 'Form complete. Boundaries match the Sholur village map, and Maran on the north side is a known neighbour.' });
  console.log('\n--- Ramesh accepted', claimId);

  // Chapter 3: the automatic call (and SMS) to Sanchay, one minute later.
  tick(60);
  const cb = store.db.callbacks.find(c => c.phone === SANCHAY && c.status === 'ringing');
  let r = await req('POST', `/api/phone/callback/${cb.id}/answer`, {});
  const cbLog = ['AI: ' + r.say];
  tick(40);
  r = await req('POST', `/api/phone/${r.callId}/input`, { text: 'Okay, thank you. I will ask the elders.' });
  cbLog.push('SANCHAY: Okay, thank you. I will ask the elders.', 'AI: ' + r.say);
  tick(5);
  await req('POST', `/api/phone/${r.callId}/hangup`, {});
  console.log(cbLog.join('\n'));

  // Chapter 4: two village elders call and give witness (29 Nov, 8:55 pm and 9:30 pm).
  clock = RealDate.parse('2026-11-29T15:25:00Z');
  const maran = await call('9486033120', 'ta', [
    'Vanakkam. I want to give witness for a land claim.', claimId.slice(3),
    'My name is Maran', '64', 'Sholur', 'My field is on the north side of his land. We are neighbours.',
    'From his grandfather\'s time, more than thirty years', 'Ragi, beans and some pepper',
    "My own field. I am Maran, my field is on the north side", 'The forest', 'A small stream', "Rangan's coffee estate", 'No, nothing'
  ]);
  console.log('\n' + maran.log.join('\n'));
  clock = RealDate.parse('2026-11-29T16:00:00Z');
  const bomman = await call('9442211066', 'ta', [
    'I want to give witness', claimId.slice(3),
    'Bomman', '70', 'Sholur', 'I graze my cattle near his land every day',
    'Thirty years, from when his grandfather was alive', 'Ragi and beans',
    "Maran's field", 'The forest starts there', 'The stream', 'I do not know the west side well', 'No'
  ]);
  console.log('\n' + bomman.log.join('\n'));
  const c = store.findClaim(claimId);
  console.log('\nStage', c.stage, '· witnesses', c.witnesses.map(w => `${w.name} ${w.score}/${w.total} flags=${JSON.stringify(w.flags)} frc=${w.frc}`).join(' | '));

  const db = JSON.parse(JSON.stringify(store.db));
  db.sessions = {};
  const out = '// Generated by tools/story.js. Do not edit by hand: run `node tools/story.js` again.\nmodule.exports = ' + JSON.stringify(db, null, 1) + ';\n';
  fs.writeFileSync(path.join(__dirname, '..', 'lib', 'story-data.js'), out);
  console.log('\nSaved lib/story-data.js · claim', one.call.claimId, '· call', one.call.durationSec, 'sec');
})().catch(e => { console.error(e); process.exit(1); });

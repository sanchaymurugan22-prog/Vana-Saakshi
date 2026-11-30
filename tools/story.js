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
api.configure({ demo: true, groq: false, live: false, randomInt: (a, b) => crypto.randomInt(a, b), randomHex: n => crypto.randomBytes(n).toString('hex'), saveUpload: (name, b64, dataUrl) => dataUrl });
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
  const signIn = async phone => {
    const o = await req('POST', '/api/auth/otp', { phone });
    const { token } = await req('POST', '/api/auth/verify', { phone, otp: o.demoOtp });
    return (m, p, body) => api.handle({ method: m, path: p, headers: { authorization: 'Bearer ' + token }, body }).then(r => { if (r.status !== 200) throw new Error(p + ': ' + r.data.error); return r.data; });
  };
  const asFrc = await signIn('9000000002');
  // Sanchay picks up an automatic update call and says a few words
  const pickUp = async (reply) => {
    const cb = store.db.callbacks.filter(c => c.phone === SANCHAY && c.status === 'ringing').pop();
    if (!cb) throw new Error('no callback ringing');
    let r = await req('POST', `/api/phone/callback/${cb.id}/answer`, {});
    const log = ['AI: ' + r.say];
    tick(30 + r.say.length / 14);
    r = await req('POST', `/api/phone/${r.callId}/input`, { text: reply });
    log.push('SANCHAY: ' + reply, 'AI: ' + r.say);
    tick(5);
    await req('POST', `/api/phone/${r.callId}/hangup`, {});
    return log;
  };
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

  // Chapter 5: Ramesh confirms both witnesses (30 Nov, 8:30 am).
  clock = RealDate.parse('2026-11-30T03:00:00Z');
  let cl = store.findClaim(claimId);
  const [wMaran, wBomman] = cl.witnesses;
  await asFrc('POST', `/api/claims/${claimId}/witness/${wMaran.id}/review`, { decision: 'accept', note: 'North-side neighbour for 30 years. All 6 answers match the claim.' });
  tick(240);
  await asFrc('POST', `/api/claims/${claimId}/witness/${wBomman.id}/review`, { decision: 'accept', note: 'Knows the land well. Did not know the west side; Maran confirms it. Field officer to re-check the west side.' });
  console.log('\n--- Ramesh confirmed Maran and Bomman · stage', store.findClaim(claimId).stage);
  tick(60);
  console.log((await pickUp('Thank you. I will wait for the officers.')).join('\n'));

  // Chapter 6: field officer K. Suresh fixes the visit for 11 am the same day (30 Nov, 9:00 am).
  clock = RealDate.parse('2026-11-30T03:30:00Z');
  const asField = await signIn('9000000003');
  await asField('POST', `/api/claims/${claimId}/visit`, { date: '2026-11-30T05:30:00.000Z' });
  console.log('\n--- K. Suresh fixed the visit for 30 Nov, 11:00 am');
  tick(60);
  console.log((await pickUp('Yes, I will be at the land with my wife. Maran and Bomman will also come.')).join('\n'));

  // Chapter 7: the visit (30 Nov, 11:00 to 11:40 am). Walk the boundary, photos, witnesses in person, report.
  clock = RealDate.parse('2026-11-30T05:30:00Z');
  const centre = [11.48160, 76.65780];
  const boundary = [];
  const R = [58, 61, 63, 60, 57, 55, 58, 62, 64, 61, 56, 54, 57, 60, 62, 59];
  for (let i = 0; i < R.length; i++) {
    const a = (i / R.length) * 2 * Math.PI;
    const dN = R[i] * Math.cos(a) * 1.02, dE = R[i] * Math.sin(a);
    boundary.push([+(centre[0] + dN / 111320).toFixed(6), +(centre[1] + dE / (111320 * Math.cos(centre[0] * Math.PI / 180))).toFixed(6)]);
  }
  const photos = require('./story-photos.json');
  for (const [i, dataUrl] of photos.entries()) { clock = RealDate.parse(['2026-11-30T05:38:00Z', '2026-11-30T05:49:00Z', '2026-11-30T05:56:00Z'][i]); await asField('POST', `/api/claims/${claimId}/photo`, { dataUrl }); }
  clock = RealDate.parse('2026-11-30T06:12:00Z');
  const checks = {}; checks[wMaran.id] = 'confirmed'; checks[wBomman.id] = 'confirmed';
  await asField('POST', `/api/claims/${claimId}/report`, { boundary, witnessChecks: checks,
    report: "Walked the full boundary with Sanchay, Meena and FRC member Ramesh. North: old stone wall with Maran's field. East: forest edge. South: the small stream. West: Rangan's coffee estate fence. Ragi, beans and pepper growing; old pepper vines show long use. Maran and Bomman confirmed in person; Bomman now pointed out the west side correctly." });
  console.log('\n--- K. Suresh submitted the field report · stage', store.findClaim(claimId).stage, '·', store.findClaim(claimId).fieldVisit.areaAcres, 'acres');
  tick(60);
  console.log((await pickUp('Thank you. Please tell me when the Gram Sabha is.')).join('\n'));

  const c = store.findClaim(claimId);
  console.log('\nStage', c.stage, '· witnesses', c.witnesses.map(w => `${w.name} ${w.score}/${w.total} flags=${JSON.stringify(w.flags)} frc=${w.frc && w.frc.decision} inPerson=${w.inPerson}`).join(' | '));

  const db = JSON.parse(JSON.stringify(store.db));
  db.sessions = {};
  const out = '// Generated by tools/story.js. Do not edit by hand: run `node tools/story.js` again.\nmodule.exports = ' + JSON.stringify(db, null, 1) + ';\n';
  fs.writeFileSync(path.join(__dirname, '..', 'lib', 'story-data.js'), out);
  console.log('\nSaved lib/story-data.js · claim', one.call.claimId, '· call', one.call.durationSec, 'sec');
})().catch(e => { console.error(e); process.exit(1); });

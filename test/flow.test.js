// End-to-end test of the whole claim process through the HTTP API (no browser, no API key).
process.env.PORT = 0;
process.env.GROQ_API_KEY = '';
const assert = require('assert');
const seed = require('../lib/seed');
seed.build = seed.buildClean; // the test starts from a blank system
const store = require('../lib/store');
store.reset();
const { server } = require('../server');

let base;
async function api(method, path, body, token) {
  const res = await fetch(base + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}
async function call(phone, lines) {
  let r = await api('POST', '/api/phone/call', { phone });
  const log = [r.say];
  for (const l of lines) {
    const body = typeof l === 'object' ? l : { text: l };
    r = await api('POST', `/api/phone/${r.callId}/input`, body);
    if (r.say) log.push(r.say);
    if (r.done) break;
  }
  const end = await api('POST', `/api/phone/${r.callId}/hangup`);
  return { last: r, log, call: end.call };
}
async function login(phone) {
  const o = await api('POST', '/api/auth/otp', { phone });
  const v = await api('POST', '/api/auth/verify', { phone, otp: o.demoOtp });
  return v.token;
}

(async () => {
  await new Promise(r => server.listen(0, r));
  base = 'http://127.0.0.1:' + server.address().port;
  const LAKSHMI = '9843012345';

  // 1. Family files a claim by phone (one answer misheard, crops by keypad)
  const filed = await call(LAKSHMI, [
    "I want papers for my family's land", 'My name is Lakshmi', 'yes', 'Raman', 'yes', 'five', 'yes', 'Sholur', 'yes',
    'about forty years', 'yes', 'mmm', 'hmm', { digit: '1' }, { digit: '2' }, { digit: '#' }, 'yes',
    'Maadhan', 'yes', 'the forest', 'yes', 'Chinnan', 'yes', 'a small stream', 'yes', 'yes, submit'
  ]);
  const claimId = filed.call.claimId;
  assert.ok(/^VS-\d{4}$/.test(claimId), 'claim filed: ' + filed.log.slice(-3).join(' | '));
  let c = store.findClaim(claimId);
  assert.deepStrictEqual(c.form.crops, ['Ragi', 'Little millet']);
  assert.strictEqual(c.form.years, 40);
  assert.strictEqual(c.stage, 1);
  console.log('✓ claim filed by phone:', claimId, c.form);

  // 1b. A witness who calls too early is told to wait for the FRC check
  const early = await call('9486033120', ['I want to give witness for a land claim', claimId.slice(3)]);
  assert.ok(/still being checked/.test(early.log.join(' ')), 'early witness told to wait');
  assert.strictEqual(store.findClaim(claimId).witnesses.length, 0);

  // 1c. FRC member checks the claim and accepts it -> step 2 done
  const frc = await login('9000000002');
  await api('POST', `/api/claims/${claimId}/frc-review`, { decision: 'accept', note: 'Form complete' }, frc);
  assert.strictEqual(store.findClaim(claimId).stage, 2);
  console.log('✓ FRC accepted the claim');

  // 2. Two witnesses call
  const w1 = await call('9486033120', ['I want to give witness for a land claim', claimId.slice(3), 'Maadhan', '71', 'Sholur', 'My field is next to hers', 'From her father in law time, more than 35 years', 'Ragi and some millet', 'Maadhan, that is my own field', 'The forest', 'Chinnan', 'A small stream', 'No, only a stone wall']);
  const w2 = await call('9442211066', ['witness', claimId.slice(3), 'Kethi', '66', 'Sholur', 'Same village, I graze goats there', 'Forty years', 'Ragi', 'Maadhan', 'Forest', 'Chinnan', 'Stream', 'No']);
  c = store.findClaim(claimId);
  if (c.witnesses.length !== 2) { console.log(w1.log.join('\n'), '\n---\n', w2.log.join('\n')); }
  assert.strictEqual(c.witnesses.length, 2);
  console.log('✓ witnesses:', c.witnesses.map(w => `${w.name} ${w.score}/${w.total} flags=${w.flags.length}`).join(', '));
  assert.strictEqual(c.stage, 2, 'witnesses alone do not finish the step');
  // FRC member confirms both statements -> step 3 done
  await api('POST', `/api/claims/${claimId}/witness/${c.witnesses[0].id}/review`, { decision: 'accept' }, frc);
  assert.strictEqual(store.findClaim(claimId).stage, 2);
  await api('POST', `/api/claims/${claimId}/witness/${c.witnesses[1].id}/review`, { decision: 'accept' }, frc);
  c = store.findClaim(claimId);
  assert.strictEqual(c.stage, 3);
  assert.ok(require('../lib/ledger').verifyClaim(store.db, c).ok, 'FRC decisions sealed and verified');
  console.log('✓ FRC confirmed both witnesses');

  // 3. Family portal shows everything
  const fam = await login(LAKSHMI);
  const mine = await api('GET', '/api/my/claims', null, fam);
  assert.strictEqual(mine.claims[0].id, claimId);
  const calls = await api('GET', '/api/my/calls', null, fam);
  assert.ok(calls.calls.length >= 3, 'calls in portal');
  console.log('✓ portal:', mine.claims[0].statusText, '| calls:', calls.calls.length);

  // 4. Field officer schedules visit -> callback rings Lakshmi's phone
  const field = await login('9000000003');
  await api('POST', `/api/claims/${claimId}/visit`, { date: new Date(Date.now() + 6 * 864e5).toISOString() }, field);
  let inc = await api('GET', '/api/phone/incoming?phone=' + LAKSHMI);
  assert.ok(inc.callback, 'callback ringing');
  let cb = await api('POST', `/api/phone/callback/${inc.callback.id}/answer`);
  let cbr = await api('POST', `/api/phone/${cb.callId}/input`, { text: 'Do I need any papers?' });
  await api('POST', `/api/phone/${cb.callId}/hangup`);
  console.log('✓ callback:', cb.say.slice(0, 90), '… →', cbr.say.slice(0, 60));

  // 5. Field report with boundary
  const { samplePlot } = require('../lib/geo');
  const bd = samplePlot(11.3862, 76.6489, 2.4, 18, 4);
  const w = store.findClaim(claimId).witnesses;
  await api('POST', `/api/claims/${claimId}/report`, { boundary: bd, report: 'Walked with family', witnessChecks: { [w[0].id]: 'confirmed', [w[1].id]: 'confirmed' } }, field);
  c = store.findClaim(claimId);
  assert.strictEqual(c.stage, 4);
  console.log('✓ field report:', c.fieldVisit.areaAcres, 'acres');

  // 6. FRC records Gram Sabha (quorum check), then committees decide
  // (FRC member already signed in above)
  const soon = new Date(Date.now() + 7 * 864e5).toISOString();
  await assert.rejects(api('POST', '/api/gramsabhas', { date: new Date(Date.now() - 864e5).toISOString(), place: 'Sholur school', adults: 100, secretary: 'P. Raju', agenda: [claimId] }, frc), /future/);
  await assert.rejects(api('POST', '/api/gramsabhas', { date: soon, place: 'Sholur school', adults: 100, secretary: 'P. Raju', agenda: [] }, frc), /agenda/);
  const cbBefore = store.db.callbacks.length, smsBefore = store.db.sms.length;
  const { meeting } = await api('POST', '/api/gramsabhas', { date: soon, place: 'Sholur school', adults: 100, secretary: 'P. Raju', agenda: [claimId] }, frc);
  assert.strictEqual(store.db.callbacks.length, cbBefore + 1, 'family called with the date');
  assert.strictEqual(store.db.sms.length, smsBefore + 3, 'SMS to family and both witnesses');
  assert.ok(/Gram Sabha/.test(store.db.callbacks[store.db.callbacks.length - 1].message));
  await assert.rejects(api('POST', '/api/gramsabhas', { date: soon, place: 'x school', adults: 100, secretary: 'P. Raju', agenda: [claimId] }, frc), /already fixed/);
  const famView = await api('GET', '/api/my/claims', null, fam);
  assert.strictEqual(famView.claims.find(x => x.id === claimId).gsMeeting.id, meeting.id, 'family sees the meeting');
  await api('POST', `/api/gramsabhas/${meeting.id}/move`, { date: new Date(Date.now() + 9 * 864e5).toISOString(), place: 'Sholur Panchayat office', reason: 'Festival' }, frc);
  console.log('✓ Gram Sabha fixed and moved:', meeting.id);
  const vote = (vf, va, cp = true) => ({ results: [{ claimId, claimantPresent: cp, votesFor: vf, votesAgainst: va }] });
  await assert.rejects(api('POST', `/api/gramsabhas/${meeting.id}/held`, Object.assign({ present: 40, women: 20 }, vote(30, 5)), frc), /at least 50/);
  await assert.rejects(api('POST', `/api/gramsabhas/${meeting.id}/held`, Object.assign({ present: 60, women: 10 }, vote(50, 5)), frc), /women/);
  await assert.rejects(api('POST', `/api/gramsabhas/${meeting.id}/held`, Object.assign({ present: 60, women: 25 }, vote(50, 5, false)), frc), /half of the claimants/);
  await assert.rejects(api('POST', `/api/gramsabhas/${meeting.id}/held`, Object.assign({ present: 60, women: 25 }, vote(50, 20)), frc), /More votes/);
  await api('POST', `/api/gramsabhas/${meeting.id}/held`, Object.assign({ present: 60, women: 25 }, vote(52, 3)), frc);
  c = store.findClaim(claimId);
  assert.strictEqual(c.stage, 5); assert.strictEqual(c.gramSabha.votesFor, 52);
  assert.ok(require('../lib/ledger').verifyClaim(store.db, c).ok, 'resolution sealed');
  console.log('✓ Gram Sabha quorum checks + resolution sealed: 52 for, 3 against');
  const sdlc = await login('9000000007'), com = await login('9000000004');
  await assert.rejects(api('POST', `/api/claims/${claimId}/decision`, { outcome: 'approve' }, com), /Sub-Divisional/);
  await api('POST', `/api/claims/${claimId}/decision`, { outcome: 'approve' }, sdlc);
  await assert.rejects(api('POST', `/api/claims/${claimId}/decision`, { outcome: 'approve' }, sdlc), /District Level/);
  assert.strictEqual(store.findClaim(claimId).stage, 6);

  // 7. Tampering is caught and blocks approval until restored
  await api('POST', `/api/demo/tamper/${claimId}`);
  let d = await api('GET', `/api/claims/${claimId}`, null, com);
  assert.strictEqual(d.claim.seal.ok, false);
  console.log('✓ tamper detected:', JSON.stringify(d.claim.seal.entries.find(e => !e.ok).changes));
  await assert.rejects(api('POST', `/api/claims/${claimId}/decision`, { outcome: 'approve' }, com), /locked/);
  await api('POST', `/api/claims/${claimId}/restore`, null, com);
  await api('POST', `/api/claims/${claimId}/decision`, { outcome: 'approve' }, com);
  c = store.findClaim(claimId);
  assert.strictEqual(c.status, 'titled');
  console.log('✓ title approved after restore');

  // 8. Sign-up is for families only; the admin creates officer accounts
  const fam2 = await api('POST', '/api/auth/signup', { role: 'officer', officerType: 'field', name: 'Sneaky', phone: '9111111112' });
  const fv = await api('POST', '/api/auth/verify', { phone: '9111111112', otp: fam2.demoOtp });
  assert.strictEqual(fv.user.role, 'user', 'sign-up can never create an officer');
  const admin = await login('9000000001');
  await assert.rejects(api('POST', '/api/admin/officers', { role: 'field', name: 'Fake', phone: '9111111113', officerId: 'TN-XX-9999', area: 'Kotagiri' }, admin), /not in the department list/);
  const made = await api('POST', '/api/admin/officers', { role: 'field', name: 'K. Meena', phone: '9111111111', officerId: 'TN-FD-3310', area: 'Kotagiri range' }, admin);
  await login('9111111111');
  await api('POST', `/api/admin/officers/${made.user.id}`, { action: 'deactivate' }, admin);
  await assert.rejects(login('9111111111'), /switched off/);
  console.log('✓ families sign up; admin creates officers (ID checked) and can switch them off');

  // 9. Other call types
  const em = await call('9000011111', ['a snake bit my son']);
  assert.ok(/108/.test(em.last.say));
  const st = await call(LAKSHMI, ['what happened to my claim', 'no']);
  console.log('✓ emergency + status calls:', st.log[1].slice(0, 80));

  const chain = require('../lib/ledger').verifyChain(store.db);
  assert.ok(chain.ok);
  console.log('✓ ledger chain intact,', chain.length, 'entries');
  console.log('\nALL TESTS PASSED');
  server.close();
  store.reset();
})().catch(e => { console.error('✗ FAILED:', e.message); process.exit(1); });

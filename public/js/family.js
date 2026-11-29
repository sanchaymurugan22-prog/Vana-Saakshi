/* Family portal: everything done on the phone line shows up here */

const KIND_STYLE = {
  claim: ['in', 'forest', 'Claim call'], witness: ['users', 'green', 'Witness'], callback: ['out', 'terracotta', 'Callback'],
  emergency: ['phone', 'red', 'Emergency'], status: ['in', 'forest', 'Status'], scheme: ['scheme', 'amber', 'Schemes'],
  complaint: ['shield', 'indigo', 'Complaint'], price: ['tag', 'terracotta', 'Prices'], health: ['health', 'red', 'Health'], unknown: ['in', 'neutral', 'Call']
};

async function loadFamily() {
  const [c, calls, alerts] = await Promise.all([api('GET', '/api/my/claims'), api('GET', '/api/my/calls'), api('GET', '/api/my/alerts')]);
  return { claims: c.claims, calls: calls.calls, alerts: alerts.alerts };
}

const TYPE = c => c.type === 'community' ? ['users', 'amber', 'Community rights', 'Form B'] : c.type === 'cfr' ? ['shield', 'indigo', 'Forest resource (CFR)', 'Form C'] : ['land', 'forest', 'Individual land', 'Form A'];

function claimPill(c) {
  if (!c.seal.ok) return pill('Record changed', 'red', 'x');
  if (c.status === 'titled') return pill('Title approved', 'green', 'check');
  if (c.status === 'rejected') return pill(c.appeal ? 'Appeal sent' : 'Not accepted', c.appeal ? 'amber' : 'red');
  if (c.stage === 2) { const n = Math.max(0, 2 - c.witnesses.length); return pill(`Needs ${n} witness${n === 1 ? '' : 'es'}`, 'amber', 'users'); }
  if (c.stage === 3) return c.fieldVisit.status === 'scheduled' ? pill('Visit ' + fmt.short(c.fieldVisit.date), 'terra', 'cal') : pill('Visit date soon', 'neutral', 'cal');
  if (c.stage === 4) return pill('Gram Sabha next', 'forest', 'vote');
  return pill('Day ' + c.days, 'neutral', 'clock');
}
const URGENCY = c => c.status === 'rejected' && !c.appeal ? 0 : c.status !== 'active' ? 9 : c.stage === 2 ? 1 : c.stage === 3 && c.fieldVisit.status === 'scheduled' ? 2 : 3 + (8 - c.stage) / 10;

function segbar(c) {
  return `<div class="segbar" aria-hidden="true">${VS.state.config.stages.map((s, i) => {
    let cls = i < c.stage ? 'done' : i === c.stage ? 'now' : '';
    if (c.status === 'titled') cls = 'done';
    if (c.status === 'rejected' && i === c.stage) cls = 'rej';
    return `<i class="${cls}"></i>`;
  }).join('')}</div>`;
}

function nextUp(claims) {
  const items = [];
  for (const c of claims) {
    if (c.status === 'rejected' && !c.appeal) items.push({ p: 0, k: 'Action needed', big: 'Appeal within 60 days', d: `${c.id} was not accepted: "${c.decision.reason}" We can draft the appeal for you.`, id: c.id, tone: 'red',
      facts: [['clock', 'Deadline', '60 days from ' + fmt.short(c.decision.at)], ['mic', 'We draft it', 'From your voice'], ['users', 'Help', 'Your FRC member']] });
    else if (c.status === 'active' && c.fieldVisit.status === 'scheduled') items.push({ p: 1, k: 'Next up · field visit', big: fmt.dt(c.fieldVisit.date), d: `Officers will walk your land for ${c.id} with you.`, id: c.id, when: c.fieldVisit.date,
      facts: [['map', 'Where', 'Your land, ' + c.form.village], ['users', 'Who comes', (c.fieldVisit.officer || 'Field officer') + ' + FRC'], ['doc', 'Bring', 'No papers needed']] });
    else if (c.status === 'active' && c.stage === 2) items.push({ p: 2, k: 'Action needed', big: `${2 - c.witnesses.length} more witness${2 - c.witnesses.length === 1 ? '' : 'es'}`, d: `Ask village elders to call and give witness for ${c.id}.`, id: c.id,
      facts: [['users', 'Who', 'Elders of ' + c.form.village], ['phone', 'Call', VS.state.config.tollFree], ['mic', 'They say', '"Witness for ' + c.id.slice(3) + '"']] });
    else if (c.status === 'active' && c.stage === 4) items.push({ p: 3, k: 'Next up', big: 'Gram Sabha vote', d: `${c.id} will be placed before the next village meeting.`, id: c.id,
      facts: [['vote', 'Where', c.form.village + ' Gram Sabha'], ['users', 'Needs', 'Half the village present'], ['phone', 'Date', 'We will call you']] });
    else if (c.status === 'active') items.push({ p: 4, k: 'Waiting', big: `${c.stageName} · day ${c.days}`, d: c.statusText, id: c.id,
      facts: [['clock', 'Waiting', c.days + ' days'], ['check', 'Usually', 'Within 30 days'], ['phone', 'Update', 'We will call you']] });
    else if (c.status === 'titled') items.push({ p: 5, k: 'Approved', big: 'Title approved', d: `${c.id}: your title will be given at the next Gram Sabha.`, id: c.id,
      facts: [['check', 'Status', 'Approved'], ['vote', 'Collect at', 'Next Gram Sabha'], ['doc', 'Receipt', 'In My claim']] });
  }
  return items.sort((a, b) => a.p - b.p || String(a.when || '').localeCompare(String(b.when || '')));
}

VS.route('/home', async (app) => {
  app.innerHTML = VS.familyShell('Home', '<p class="muted">Loading…</p>');
  const { claims, calls, alerts } = await loadFamily();
  const u = VS.state.user;
  const village = claims.length ? claims[0].form.village + ', ' + claims[0].form.district : (u.area || '');
  const active = claims.filter(c => c.status === 'active');
  const titled = claims.filter(c => c.status === 'titled').length;
  const ups = nextUp(claims);
  const up = ups[0];
  const needAction = claims.filter(c => (c.status === 'active' && c.stage === 2) || (c.status === 'rejected' && !c.appeal));
  const visits = claims.filter(c => c.status === 'active' && c.fieldVisit.status === 'scheduled').sort((a, b) => a.fieldVisit.date.localeCompare(b.fieldVisit.date));
  const nextVisit = visits[0];
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });

  const stat = (href, ic, tone, n, label, sub, accent) => `<a class="ov" href="${href}">
      <span class="ov-top"><span class="ic" style="background:${TONES[tone][1]}">${icon(ic, TONES[tone][0], 18)}</span><span class="ov-go" aria-hidden="true">→</span></span>
      <span class="ov-n" ${accent ? `style="color:${accent}"` : ''}>${n}</span>
      <span class="ov-l">${label}</span><span class="ov-s">${sub}</span></a>`;

  const stats = [
    stat('#/claim', 'land', 'forest', claims.length, claims.length === 1 ? 'Claim' : 'Claims', claims.length ? `${active.length} active${titled ? ' · ' + titled + ' title approved' : ''}` : 'Call to file your first'),
    stat(needAction.length ? `#/claim?id=${needAction[0].id}` : '#/claim', 'flag', needAction.length ? 'terracotta' : 'green', needAction.length, 'Needs your action', needAction.length ? `${needAction[0].id} · ${needAction[0].status === 'rejected' ? 'appeal' : 'witness needed'}` : 'Nothing right now', needAction.length ? '#B4471F' : null),
    stat(nextVisit ? `#/claim?id=${nextVisit.id}` : '#/claim', 'cal', 'amber', nextVisit ? fmt.short(nextVisit.fieldVisit.date) : '—', 'Next field visit', nextVisit ? `${nextVisit.id} · ${fmt.time(nextVisit.fieldVisit.date)}` : 'None scheduled'),
    stat('#/calls', 'in', 'neutral', calls.length, 'Calls saved', calls.length ? 'Last: ' + fmt.rel(calls[0].at).replace(' · ', ', ') : 'None yet')
  ].join('');

  const glance = claims.slice().sort((a, b) => URGENCY(a) - URGENCY(b)).slice(0, 5).map(c => {
    const lbl = c.status === 'titled' ? 'Title approved' : c.status === 'rejected' ? 'Not accepted' : c.stageName;
    return `<a class="gl" href="#/claim?id=${c.id}"><span class="gl-top"><b>${esc(c.id)}</b><span>${esc(lbl)}</span></span>${segbar(c)}</a>`;
  }).join('');

  const hero = up ? `<section class="hero ${up.tone === 'red' ? 'red' : ''}" aria-label="Next up">
      <div class="hero-main">
        <div><span class="k">${esc(up.k)} · ${esc(up.id)}</span>
          <span class="big" style="display:block;margin-top:10px">${esc(up.big)}</span>
          <span class="d" style="display:block;margin-top:8px">${esc(up.d)}</span></div>
        <div class="facts">${(up.facts || []).map(([i, k, v]) => `<span class="fact">${icon(i, '#E9B98F', 17, 2)}<span><span class="fk">${esc(k)}</span><span class="fv">${esc(v)}</span></span></span>`).join('')}</div>
        <span class="acts"><a class="btn light sm" href="#/claim?id=${up.id}">Open claim</a><button class="btn sm ghostd" id="hearup">${icon('speaker', '#F2EBDD', 14)}Hear it</button></span>
      </div>
      <div class="hero-side"><span class="k2">Your claims at a glance</span><div class="gls">${glance}</div><a href="#/claim" class="hero-link">All ${claims.length} claim${claims.length === 1 ? '' : 's'} →</a></div>
    </section>`
    : `<section class="hero" aria-label="Get started"><div class="hero-main"><div><span class="k">Get started</span><span class="big" style="display:block;margin-top:10px">File your land claim by voice</span>
      <span class="d" style="display:block;margin-top:8px">Call ${VS.state.config.tollFree} from this number and say "I want to claim my land". It shows up here right away.</span></div>
      <div class="facts"><span class="fact">${icon('phone', '#E9B98F', 17, 2)}<span><span class="fk">Call</span><span class="fv">${VS.state.config.tollFree}</span></span></span><span class="fact">${icon('clock', '#E9B98F', 17, 2)}<span><span class="fk">Takes</span><span class="fv">About 6 minutes</span></span></span><span class="fact">${icon('doc', '#E9B98F', 17, 2)}<span><span class="fk">Papers</span><span class="fv">None needed</span></span></span></div>
      <span class="acts"><a class="btn light sm" href="#/phone">Try the phone line</a></span></div></section>`;

  // latest updates: newest calls, max 4
  const updates = calls.slice(0, 6).map(cl => {
    const k = KIND_STYLE[cl.kind] || KIND_STYLE.unknown;
    const out = cl.direction === 'out';
    const tone = out ? 'terracotta' : k[1];
    return `<li><span class="ico" style="background:${TONES[tone][1]}">${icon(out ? 'out' : k[0], TONES[tone][0], 15, 2)}</span>
      <span class="ut"><b>${esc(callTitle(cl))}</b><span>${fmt.rel(cl.at)}${cl.claimId ? ' · ' + esc(cl.claimId) : ''}</span></span></li>`;
  }).join('');

  const quick = [
    ['phone', 'Call the line', VS.state.config.tollFree, '#/phone', 'forest'],
    ['scheme', 'Schemes', '3 you may get', '#/assistant?q=Which schemes can I get', 'amber'],
    ['health', 'Health help', 'Doctor, snakebite', '#/assistant?q=I need a doctor', 'red'],
    ['shield', 'Complaint', 'Report injustice', '#/phone', 'indigo'],
    ['tag', 'Forest prices', 'Ragi ₹38 ↑', '#/assistant?q=Ragi price today', 'terracotta']
  ];

  app.innerHTML = VS.familyShell('Home', `
    <div class="home2">
      <div class="h2-head center-head">
        ${title(`${fmt.greet()}, <em>${esc(u.name)}</em>`, `${esc(village)} · ${today}`)}
      </div>
      <div class="ov-row">${stats}</div>
      <div class="h2-main">
        ${hero}
        <section class="card upd" aria-label="Latest updates">
          <div class="sec-h"><h2>Latest updates</h2><a href="#/calls">All ${calls.length} →</a></div>
          ${updates ? `<ul>${updates}</ul>` : '<p class="small muted">No updates yet. Everything done on the phone line will show here.</p>'}
        </section>
      </div>
      <section aria-label="Quick actions">
        <div class="quick">${quick.map(([i, tt, d, h, tone]) => `<a class="qa" href="${h}"><span class="ic" style="background:${TONES[tone][1]}">${icon(i, TONES[tone][0], 19)}</span><span><b>${tt}</b><span class="d">${d}</span></span></a>`).join('')}</div>
      </section>
    </div>`, 'fill');

  const hu = $('#hearup', app); if (hu) hu.onclick = () => VS.voice.speak(`${up.big}. ${up.d}`);
}, { roles: ['user'] });

function callTitle(cl) {
  const me = (VS.state.user || {}).phone;
  if (cl.kind === 'witness' && cl.phone !== me) return `${cl.witnessName || 'An elder'} gave witness for you`;
  if (cl.kind === 'witness' && cl.phone === me) return 'You gave witness for ' + cl.claimId;
  if (cl.direction === 'out') return 'We called you: ' + (cl.summary || '').replace(/^Callback: /, '').replace(/ · confirmed$/, '');
  return cl.summary || 'Call';
}

VS.route('/claim', async (app, params) => {
  app.innerHTML = VS.familyShell('My claim', '<p class="muted">Loading…</p>');
  const { claims } = await api('GET', '/api/my/claims');
  if (!claims.length) {
    app.innerHTML = VS.familyShell('My claim', `${title('My <em>claim</em>')}<div class="card stack"><p class="serif" style="font-size:24px;margin:0">No claim on this number yet.</p><p class="muted" style="margin:0">Call ${VS.state.config.tollFree} and say "I want to claim my land". It takes about six minutes.</p><div><a class="btn accent" href="#/phone">Try the phone line</a></div></div>`);
    return;
  }
  const c = claims.find(x => x.id === params.id) || claims[claims.length - 1];
  const stages = VS.state.config.stages;
  const firstAt = i => c.history.find(h => h.stage === i);
  const lastAt = i => [...c.history].reverse().find(h => h.stage === i);
  const timeline = stages.map((n, i) => {
    let cls = i < c.stage ? 'done' : i === c.stage ? 'now' : 'next';
    if (c.status === 'titled') cls = 'done';
    if (c.status === 'rejected' && i === c.stage) cls = 'rej';
    // a finished step shows what finished it; the current step shows since when
    const done = i <= 1 ? firstAt(i) : firstAt(i + 1);
    let sub = '';
    if (cls === 'done' && done) sub = `${fmt.date(done.at)} · ${esc(done.note)}`;
    else if (cls === 'done' && i === 7 && lastAt(7)) sub = `${fmt.date(lastAt(7).at)} · ${esc(lastAt(7).note)}`;
    else if ((cls === 'now' || cls === 'rej') && lastAt(i)) sub = cls === 'rej' ? `${fmt.date(c.decision.at)} · ${esc(c.decision.reason)}` : `Since ${fmt.date(c.stageSince)} · ${c.days} day${c.days === 1 ? '' : 's'}`;
    if (i === 3 && c.fieldVisit.status === 'scheduled') sub = `${fmt.dt(c.fieldVisit.date)} · officers will walk your land with you`;
    if (cls === 'next' && !sub) sub = { 4: 'Village meeting votes on the claim', 5: 'Taluk officers review it', 6: 'Final decision', 7: 'Land title (patta)' }[i] || '';
    return `<li class="${cls}"><span class="d">${cls === 'done' ? '✓' : cls === 'rej' ? '✕' : ''}</span><span><span class="t">${n}</span><span class="s">${sub}</span></span></li>`;
  }).join('');
  const f = c.form, nb = f.neighbours || {};
  const indiv = !c.type || c.type === 'individual';
  const formRows = indiv
    ? [['Claimant', f.name], ['Husband / wife', f.spouse], ['Family', f.familySize + ' people'], ['Village', f.village + ', ' + f.district], ['Years farmed', f.years + ' years'], ['Crops', (f.crops || []).join(', ')], ['Neighbours N · E · S · W', [nb.north, nb.east, nb.south, nb.west].join(' · ')]]
    : [['Applicant', f.name], ['Members covered', f.familySize + ' people'], ['Village', f.village + ', ' + f.district], ['Years used', f.years + ' years'], ['Uses', (f.crops || []).join(', ')], ['Boundaries N · E · S · W', [nb.north, nb.east, nb.south, nb.west].join(' · ')]];
  const formEntry = c.seal.entries.find(e => e.type === 'form');
  app.innerHTML = VS.familyShell('My claim', `
    <div class="between" style="align-items:flex-end">
      ${title(`My claim · <em>${esc(c.id)}</em>`, `${TYPE(c)[2]} claim (${TYPE(c)[3]}) under the Forest Rights Act · filed ${c.filedVia === 'phone' ? 'by phone' : 'with the FRC'} on ${fmt.date(c.createdAt)}`)}
      <span style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn ghost sm" id="hear">${icon('speaker', '#1E3B2C', 15)}Hear status</button>
        <button class="btn primary sm" id="receipt">${icon('doc', '#FBF7EE', 15)}Receipt</button>
      </span>
    </div>
    ${claims.length > 1 ? `<nav class="chips" aria-label="Your claims">${claims.slice().sort((a, b) => URGENCY(a) - URGENCY(b)).map(x => `<a class="chip ${x.id === c.id ? 'on' : ''}" href="#/claim?id=${x.id}" style="text-decoration:none">${x.id} · ${TYPE(x)[3]} · ${x.status === 'titled' ? 'Title' : x.status === 'rejected' ? 'Rejected' : esc(x.stageName)}</a>`).join('')}</nav>` : ''}
    ${c.status === 'rejected' ? `<section class="card" style="border-color:#F1C3BB;background:#FFF6F3">
      <div class="row" style="gap:20px">
        <div class="stack" style="flex:1 1 320px;gap:10px"><span class="label" style="color:var(--red)">Not accepted · ${fmt.date(c.decision.at)}</span>
          <p class="serif" style="font-size:26px;margin:0">"${esc(c.decision.reason)}"</p>
          <p class="small muted" style="margin:0">You have 60 days to appeal to the ${esc(c.decision.by)}. We can help.</p></div>
        <div class="card flat" style="flex:1 1 380px;background:var(--card)"><span class="label">Appeal · drafted for you</span>
          <p style="font-size:14px;line-height:1.6;margin:8px 0 12px">I, ${esc(f.name)} of ${esc(f.village)}, appeal the rejection of claim ${esc(c.id)}. ${/boundary/i.test(c.decision.reason) ? 'I request a fresh field visit to walk the boundary again with my neighbours as witnesses.' : 'I request that my claim and evidence be reviewed again.'}</p>
          ${c.status === 'rejected' && !c.appeal ? `<button class="btn accent sm" id="appeal">Send appeal</button>` : pill('Appeal sent', 'green', 'check')}</div>
      </div></section>` : ''}
    <div class="row">
      <section class="card" style="flex:1 1 340px" aria-label="Progress">
        <div class="between" style="margin-bottom:16px"><span class="label">Progress</span>${pill(c.status === 'titled' ? 'Title approved' : c.status === 'rejected' ? 'Not accepted' : `Step ${c.stage + 1} of 8`, c.status === 'rejected' ? 'red' : c.status === 'titled' ? 'green' : 'terra')}</div>
        <ol class="vtl">${timeline}</ol>
        <div class="note">We call ${fmt.phone(c.claimantPhone)} at every step, in your language.</div>
      </section>
      <div class="stack" style="flex:2 1 560px;gap:22px;min-width:0">
        <section class="card" aria-label="Claim form">
          <div class="between"><span class="label">${TYPE(c)[3]} · filled from your call</span>${c.seal.ok ? pill('Sealed · unchanged', 'green', 'check') : pill('Changed after sealing', 'red', 'x')}</div>
          <div class="grid-kv" style="margin-top:6px">${formRows.map(([k, v]) => kv(k, esc(v))).join('')}</div>
          <div class="between small muted" style="margin-top:14px"><span>${icon('lock', '#6B6250', 14)} Seal ${formEntry ? formEntry.expected.slice(0, 6) + '…' + formEntry.expected.slice(-6) : ''} · ${c.seal.entries.length} sealed record${c.seal.entries.length > 1 ? 's' : ''}</span><span>Something wrong? Tell your FRC member.</span></div>
        </section>
        <section class="card" aria-label="Witness statements">
          <div class="between"><span class="label">Witness statements</span><span class="small muted">${c.witnesses.length >= 2 ? 'Officers re-check them during the visit' : `${2 - c.witnesses.length} more needed · ask elders to call ${VS.state.config.tollFree}`}</span></div>
          ${c.witnesses.length ? `<ul class="list">${c.witnesses.map(w => `<li><button class="playbtn" data-w="${w.id}" aria-label="Hear ${esc(w.name)}'s statement">${icon('play', '#FBF7EE', 13, 2, '#FBF7EE')}</button><span style="flex-grow:1"><b style="display:block;font-size:15px">Elder ${esc(w.name)}${w.age ? ', ' + esc(w.age) : ''}</b><span class="small muted">${esc(w.relation || '')} · ${fmt.date(w.at)}</span></span>${pill(w.score + '/' + w.total + ' match', w.score >= 4 ? 'green' : 'amber')}${w.inPerson === 'confirmed' ? pill('Confirmed in person', 'green', 'check') : ''}</li>`).join('')}</ul>` : '<p class="small muted">No witness statements yet.</p>'}
        </section>
        ${c.fieldVisit.status !== 'none' ? `<section class="card" aria-label="Field visit"><span class="label">Field visit</span>
          ${c.fieldVisit.status === 'scheduled' ? `<p style="margin:8px 0 0;font-size:15px"><b>${fmt.dt(c.fieldVisit.date)}</b> with ${esc(c.fieldVisit.officer)}. Please be at your land. No papers needed.</p>`
          : `<div class="grid-kv">${kv('Measured area', c.fieldVisit.areaAcres + ' acres')}${kv('Boundary points', c.fieldVisit.boundary.length)}${kv('Photos', c.fieldVisit.photos.length)}${kv('Officer', esc(c.fieldVisit.officer))}</div>`}</section>` : ''}
      </div>
    </div>`);
  $('#hear', app).onclick = () => VS.voice.speak(c.statusText);
  $$('[data-w]', app).forEach(b => b.onclick = () => {
    const w = c.witnesses.find(x => x.id === b.dataset.w);
    VS.voice.speak(`Statement by ${w.name}. ` + w.answers.map(a => a.said).join('. '));
  });
  const ap = $('#appeal', app);
  if (ap) ap.onclick = async () => { try { await api('POST', '/api/my/appeal', { claimId: c.id }); toast('Appeal sent. Your FRC member will call you.'); VS.render(); } catch (e) { toast(e.message, true); } };
  $('#receipt', app).onclick = () => modal(`<div id="receipt" class="stack" style="gap:12px">
      <div class="between"><span class="brand" style="font-size:24px"><img src="img/logo.svg" alt="" style="width:28px;height:28px"><span>Vana Saakshi<span class="dot">.</span></span></span>${pill(c.seal.ok ? 'SEALED' : 'CHANGED', c.seal.ok ? 'green' : 'red')}</div>
      <span class="label">Claim receipt · Forest Rights Act, 2006 · Form A</span>
      <p class="serif" style="font-size:40px;margin:0;line-height:1">${esc(c.id)}</p>
      <div>${formRows.map(([k, v]) => kv(k, esc(v))).join('')}${kv('Filed', fmt.dt(c.createdAt) + ' · ' + (c.filedVia === 'phone' ? 'by phone' : 'with FRC'))}${kv('Seal (SHA-256)', `<span class="mono">${formEntry ? formEntry.expected : ''}</span>`)}</div>
      <p class="small muted" style="margin:0">Anyone can check this seal with the district committee. If the record is changed, the seal no longer matches.</p></div>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn ghost" data-close>Close</button><button class="btn primary" onclick="window.print()">Print / Save PDF</button></div>`);
}, { roles: ['user'] });

VS.route('/calls', async (app, params) => {
  app.innerHTML = VS.familyShell('My calls', '<p class="muted">Loading…</p>');
  const { calls } = await api('GET', '/api/my/calls');
  const me = VS.state.user.phone;
  const filters = [['all', 'All calls'], ['mine', 'My calls'], ['witness', 'Witness calls'], ['callback', 'Callbacks'], ['emergency', 'Emergency']];
  let filter = params.f || 'all';
  const draw = () => {
    const list = calls.filter(c => filter === 'all' || (filter === 'mine' && c.phone === me && c.direction === 'in') || (filter === 'witness' && c.kind === 'witness' && c.phone !== me) || (filter === 'callback' && c.direction === 'out') || (filter === 'emergency' && c.kind === 'emergency'));
    app.innerHTML = VS.familyShell('My calls', `
      <div class="between" style="align-items:flex-end">${title('My <em>calls</em>', 'Everything done on the toll-free line is saved here. Tap a call to read it, or hear it.')}<span class="small" style="display:flex;gap:8px;align-items:center;color:var(--muted)">${icon('phone', '#1E3B2C', 17)}Toll-free <b style="color:var(--ink)">${VS.state.config.tollFree}</b></span></div>
      <div class="chips">${filters.map(([k, n]) => `<button class="chip ${k === filter ? 'on' : ''}" data-f="${k}">${n}${k === 'all' ? ' · ' + calls.length : ''}</button>`).join('')}</div>
      <section class="card" style="padding:4px 22px 8px">
        ${list.length ? `<ul class="list">${list.map(c => {
          const k = KIND_STYLE[c.kind] || KIND_STYLE.unknown;
          const typeLabel = c.direction === 'out' ? 'Callback' : (c.kind === 'witness' && c.phone !== me) ? 'Witness' : k[2];
          const tone = c.direction === 'out' ? 'terracotta' : k[1];
          return `<li style="flex-wrap:wrap;padding:16px 0">
            ${ico(c.direction === 'out' ? 'out' : k[0], tone, 20)}
            <span style="flex:1 1 300px;min-width:0"><span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:15px">${esc(callTitle(c))}</b>${pill(typeLabel, tone === 'terracotta' ? 'terra' : tone === 'forest' ? 'forest' : tone === 'neutral' ? 'neutral' : tone)}</span>
              <span class="small muted" style="display:block;margin-top:3px">${c.claimId ? esc(c.claimId) + ' · ' : ''}${c.direction === 'out' ? 'Vana Saakshi called ' + fmt.phone(c.phone) : 'From ' + fmt.phone(c.phone)}</span></span>
            <span class="small" style="flex:0 0 150px;color:var(--muted)">${fmt.rel(c.at)}</span>
            <button class="btn ghost sm" data-play="${c.id}">${icon('play', '#1E3B2C', 12, 2, '#1E3B2C')}${fmt.dur(c.durationSec)}</button>
            <button class="btn ghost sm" data-open="${c.id}">Read</button>
          </li>`;
        }).join('')}</ul>` : '<p class="muted" style="padding:16px 0">No calls here yet.</p>'}
      </section>`);
    $$('[data-f]', app).forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    $$('[data-play]', app).forEach(b => b.onclick = () => {
      const c = calls.find(x => x.id === b.dataset.play);
      const text = (c.transcript || []).filter(t => t.who === 'ai' || t.who === 'caller').map(t => t.text).join(' ... ') || c.summary;
      VS.voice.speak(text);
    });
    $$('[data-open]', app).forEach(b => b.onclick = () => {
      const c = calls.find(x => x.id === b.dataset.open);
      modal(`<div class="between"><h2 class="h">${esc(callTitle(c))}</h2><button class="btn ghost sm" data-close>Close</button></div>
        <p class="small muted" style="margin:0">${fmt.dt(c.at)} · ${fmt.dur(c.durationSec)} ${c.claimId ? '· ' + esc(c.claimId) : ''}</p>
        <div class="msgs" style="max-height:60vh">${(c.transcript || []).length ? c.transcript.map(t => t.who === 'ai' ? `<div class="msg-ai"><span class="b">AI</span><span class="x">${esc(t.text)}</span></div>` : t.who === 'caller' ? `<div class="msg-me">${esc(t.text)}</div>` : `<div class="ev ${t.type || ''}">${esc(t.text)}</div>`).join('') : `<p class="muted">${esc(c.summary)}</p>`}</div>`);
    });
  };
  draw();
}, { roles: ['user'] });

VS.route('/assistant', async (app, params) => {
  const u = VS.state.user;
  const msgs = [{ who: 'ai', text: `${fmt.greet()}, ${u.name}! I'm Saathi, your assistant. Ask me anything about your land claims, field visits, schemes, health help or forest prices. You can type, or tap the mic and speak.`, at: new Date().toISOString() }];
  let speakOn = true, busy = false, listening = false;
  const SUGGEST = ['When is the field visit?', 'What happened to my claim?', 'Which schemes can I get?', 'Ragi price today', 'I need a doctor'];
  const bubble = m => m.who === 'ai'
    ? `<div class="cm ai"><span class="av">${VS.botAvatar(22)}</span><div class="bb">${esc(m.text)}${m.link ? `<a href="${m.link}" class="bl">Open →</a>` : ''}<small>Saathi · ${fmt.time(m.at)}</small></div></div>`
    : `<div class="cm me"><div class="bb">${esc(m.text)}<small>You · ${fmt.time(m.at)}</small></div></div>`;
  app.innerHTML = VS.familyShell('Saathi AI', `
    <section class="chat-card" aria-label="Saathi AI assistant">
      <header class="chat-top">
        <span class="chat-av">${VS.botAvatar(30)}</span>
        <span class="chat-id"><b>Saathi</b><span><i class="dot"></i>AI assistant · speaks your language</span></span>
        <button class="chat-spk" id="spk" aria-pressed="true" title="Read replies aloud">${icon('speaker', '#1E3B2C', 18)}<span>Voice on</span></button>
      </header>
      <div class="chat-msgs" id="msgs" aria-live="polite">${msgs.map(bubble).join('')}</div>
      <div class="chat-sugg" id="sugg">${SUGGEST.map(q => `<button class="chip" data-q="${esc(q)}">${q}</button>`).join('')}</div>
      <form class="chat-bar" id="f">
        <button type="button" class="chat-mic" id="mic" aria-label="Speak" ${VS.voice.canListen() ? '' : 'disabled title="Speech is not available in this browser. Please type."'}>${icon('mic', '#FBF7EE', 20, 2)}</button>
        <input id="q" placeholder="Type a message…" autocomplete="off" aria-label="Your message">
        <button class="chat-send" aria-label="Send">${icon('send', '#FBF7EE', 18, 2)}</button>
      </form>
    </section>`, 'chat-page');
  const box = $('#msgs', app);
  const scroll = () => { box.scrollTop = box.scrollHeight; };
  const add = m => { msgs.push(m); box.insertAdjacentHTML('beforeend', bubble(m)); scroll(); };
  scroll();
  async function ask(q) {
    if (busy || !q.trim()) return;
    busy = true; $('#sugg', app).classList.add('hidden');
    add({ who: 'me', text: q.trim(), at: new Date().toISOString() });
    box.insertAdjacentHTML('beforeend', `<div class="cm ai" id="typing"><span class="av">${VS.botAvatar(22)}</span><div class="bb typing"><i></i><i></i><i></i></div></div>`); scroll();
    try {
      const r = await api('POST', '/api/assist', { text: q });
      await new Promise(res => setTimeout(res, 450));
      $('#typing', app) && $('#typing', app).remove();
      add({ who: 'ai', text: r.reply, link: r.link, at: new Date().toISOString() });
      if (speakOn) VS.voice.speak(r.reply);
    } catch (e) { $('#typing', app) && $('#typing', app).remove(); toast(e.message, true); }
    busy = false;
  }
  $('#f', app).onsubmit = e => { e.preventDefault(); const v = $('#q', app).value; $('#q', app).value = ''; ask(v); };
  $$('[data-q]', app).forEach(b => b.onclick = () => ask(b.dataset.q));
  $('#spk', app).onclick = () => { speakOn = !speakOn; if (!speakOn) speechSynthesis.cancel(); const b = $('#spk', app); b.setAttribute('aria-pressed', speakOn); b.querySelector('span').textContent = speakOn ? 'Voice on' : 'Voice off'; b.classList.toggle('off', !speakOn); };
  $('#mic', app).onclick = async () => {
    const b = $('#mic', app), inp = $('#q', app);
    if (listening) { VS.voice.stop(); return; }
    listening = true; b.classList.add('live'); inp.placeholder = 'Listening… speak now';
    const t = await VS.voice.listen({ onPartial: x => { inp.value = x; } });
    listening = false; b.classList.remove('live'); inp.placeholder = 'Type a message…';
    if (t && t.trim()) { inp.value = ''; ask(t); }
  };
  VS.cleanup = () => VS.voice.stop();
  if (params.q) ask(params.q); else $('#q', app).focus();
}, { roles: ['user'] });

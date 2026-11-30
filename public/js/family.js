/* Family portal: everything done on the phone line shows up here */

const langName = l => ({ ta: 'Tamil', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati', or: 'Odia' }[l] || l);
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
  if (c.stage === 4) return c.gsMeeting && c.gsMeeting.status === 'scheduled' ? pill('Gram Sabha ' + fmt.short(c.gsMeeting.date), 'terra', 'vote') : pill('Gram Sabha next', 'forest', 'vote');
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
    else if (c.status === 'active' && c.stage === 1) items.push({ p: 2, k: c.frcReturn ? 'Action needed' : 'Next up', big: c.frcReturn ? 'Correction needed' : 'FRC is checking', d: c.frcReturn ? c.frcReturn.note : `Your FRC member is checking ${c.id}. We will call you when it is accepted.`, id: c.id,
      facts: [['users', 'Who', 'Your FRC member'], ['clock', 'Usually', 'Within a week'], ['phone', 'Then', 'We call you']] });
    else if (c.status === 'active' && c.stage === 2 && c.witnesses.filter(w => !(w.frc && w.frc.decision === 'rejected')).length < 2) items.push({ p: 2, k: 'Action needed', big: `${2 - c.witnesses.length} more witness${2 - c.witnesses.length === 1 ? '' : 'es'}`, d: `Ask village elders to call and give witness for ${c.id}.`, id: c.id,
      facts: [['users', 'Who', 'Elders of ' + c.form.village], ['phone', 'Call', VS.state.config.tollFree], ['mic', 'They say', '"Witness for ' + c.id.slice(3) + '"']] });
    else if (c.status === 'active' && c.stage === 4 && c.gsMeeting && c.gsMeeting.status === 'scheduled') items.push({ p: 2, k: 'Be there', big: 'Gram Sabha ' + fmt.short(c.gsMeeting.date), d: `${c.id} will be read out and the village will vote. Come with your family and ask your neighbours to come.`, id: c.id,
      facts: [['cal', 'When', fmt.dt(c.gsMeeting.date)], ['map', 'Where', c.gsMeeting.place], ['users', 'Needs', `${Math.ceil(c.gsMeeting.adults / 2)} of ${c.gsMeeting.adults} adults`]] });
    else if (c.status === 'active' && c.stage === 4) items.push({ p: 3, k: 'Next up', big: 'Gram Sabha vote', d: `${c.id} will be placed before the next village meeting. Your FRC member is fixing the date with the Panchayat.`, id: c.id,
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
  const needAction = claims.filter(c => claimStatus(c).group === 'action');
  const visits = claims.filter(c => c.status === 'active' && c.fieldVisit.status === 'scheduled').sort((a, b) => a.fieldVisit.date.localeCompare(b.fieldVisit.date));
  const nextVisit = visits[0];
  const nextGs = claims.filter(c => c.status === 'active' && c.stage === 4 && c.gsMeeting && c.gsMeeting.status === 'scheduled').sort((a, b) => a.gsMeeting.date.localeCompare(b.gsMeeting.date))[0];
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });

  const stat = (href, ic, tone, n, label, sub, accent) => `<a class="ov" href="${href}">
      <span class="ov-top"><span class="ic" style="background:${TONES[tone][1]}">${icon(ic, TONES[tone][0], 18)}</span><span class="ov-go" aria-hidden="true">→</span></span>
      <span class="ov-n" ${accent ? `style="color:${accent}"` : ''}>${n}</span>
      <span class="ov-l">${label}</span><span class="ov-s">${sub}</span></a>`;

  const stats = [
    stat('#/claim', 'land', 'forest', claims.length, claims.length === 1 ? 'Claim' : 'Claims', claims.length ? `${active.length} active${titled ? ' · ' + titled + ' title approved' : ''}` : 'Call to file your first'),
    stat(needAction.length ? `#/claim?id=${needAction[0].id}` : '#/claim', 'flag', needAction.length ? 'terracotta' : 'green', needAction.length, 'Needs your action', needAction.length ? `${needAction[0].id} · ${needAction[0].status === 'rejected' ? 'appeal' : needAction[0].stage === 1 ? 'correction' : needAction[0].stage === 3 ? 'be at your land' : needAction[0].stage === 4 ? 'come to Gram Sabha' : 'witness needed'}` : 'Nothing right now', needAction.length ? '#B4471F' : null),
    nextGs && !nextVisit ? stat(`#/claim?id=${nextGs.id}`, 'vote', 'amber', fmt.short(nextGs.gsMeeting.date), 'Gram Sabha', `${fmt.time(nextGs.gsMeeting.date)} · ${nextGs.gsMeeting.place}`)
      : stat(nextVisit ? `#/claim?id=${nextVisit.id}` : '#/claim', 'cal', 'amber', nextVisit ? fmt.short(nextVisit.fieldVisit.date) : '—', 'Next field visit', nextVisit ? `${nextVisit.id} · ${fmt.time(nextVisit.fieldVisit.date)}` : 'None scheduled'),
    stat('#/calls', 'in', 'neutral', calls.length, 'Calls saved', calls.length ? 'Last: ' + fmt.rel(calls[0].at).replace(' · ', ', ') : 'None yet')
  ].join('');

  // the green box: an overview of the claims only
  const SHORT = ['Filed', 'FRC', 'Witnesses', 'Field visit', 'Gram Sabha', 'Sub-division', 'District', 'Title'];
  const sorted = claims.slice().sort((a, b) => URGENCY(a) - URGENCY(b));
  const groupCount = g => claims.filter(c => claimStatus(c).group === g).length;
  const chips = [['action', 'Need action'], ['progress', 'In progress'], ['approved', 'Approved'], ['rejected', 'Not accepted']]
    .filter(([g]) => groupCount(g)).map(([g, n]) => `<span class="cov-chip g-${g}"><i></i>${groupCount(g)} ${n.toLowerCase()}</span>`).join('');
  const roomy = true;
  const stepper = c => `<ol class="stp" aria-label="Progress: step ${c.stage + 1} of 8">${SHORT.map((s, i) => {
      let cls = i < c.stage ? 'done' : i === c.stage ? 'now' : '';
      if (c.status === 'titled') cls = 'done';
      if (c.status === 'rejected' && i === c.stage) cls = 'rej';
      return `<li class="cst ${cls}"><span class="sd">${cls === 'done' ? icon('check', '#16301F', 12, 3) : cls === 'rej' ? icon('x', '#fff', 11, 3) : ''}</span><span class="sl">${s}</span></li>`;
    }).join('')}</ol>`;
  const covCard = c => {
    const s = claimStatus(c), ty = TYPE(c);
    const where = c.status === 'titled' ? 'Title approved' : c.status === 'rejected' ? 'Decision: not accepted' : `Step ${c.stage + 1} of 8 · ${c.stageName}`;
    const since = c.status === 'active' ? `${c.days === 0 ? 'since today' : c.days === 1 ? 'for 1 day' : 'for ' + c.days + ' days'}` : fmt.date((c.decision && c.decision.at) || c.stageSince);
    return `<a class="cv" href="#/claim?id=${c.id}" aria-label="${c.id}, ${esc(s.label)}">
      <div class="cv-top"><div><span class="cv-id">${esc(c.id)}</span><span class="cv-type">${icon(ty[0], '#9FB5A6', 14, 2)}${ty[2]} · ${ty[3]}</span></div><span class="cvp t-${s.tone}"><i></i>${esc(s.label)}</span></div>
      ${stepper(c)}
      ${roomy ? `<div class="cv-kv"><span><em>Claimant</em>${esc(c.form.name)}</span><span><em>Village</em>${esc(c.form.village)}</span><span><em>${c.type && c.type !== 'individual' ? 'Members' : 'Family'}</em>${esc(c.form.familySize)} people</span><span><em>Filed</em>${fmt.date(c.createdAt)} · ${c.filedVia === 'phone' ? 'by phone' : 'FRC'}</span></div>` : ''}
      <div class="cv-foot"><span><b>${esc(where)}</b> ${since}</span><span class="cv-go">${icon('arrow', '#E9B98F', 16, 2)}</span></div>
    </a>`;
  };

  const hero = claims.length ? `<section class="hero cov" aria-label="Your claims">
      <div class="cov-head">
        <div><span class="k">Your claims</span><span class="cov-n">${claims.length} claim${claims.length === 1 ? '' : 's'}</span></div>
        <div class="cov-right"><div class="cov-chips">${chips}</div>
          ${claims.length > 2 ? `<div class="cov-nav"><button class="cov-arrow" id="cprev" aria-label="Previous claims">${icon('back', '#F2EBDD', 18, 2)}</button><button class="cov-arrow" id="cnext" aria-label="Next claims">${icon('arrow', '#F2EBDD', 18, 2)}</button></div>` : ''}</div>
      </div>
      <div class="cov-list ${claims.length === 1 ? 'one' : claims.length === 2 ? 'two' : 'slide'}" id="covs">${sorted.map(covCard).join('')}</div>
      ${claims.length > 2 ? `<div class="cov-dots" id="cdots">${sorted.map((c, i) => `<button data-dot="${i}" aria-label="Show ${c.id}" class="${i === 0 ? 'on' : ''}"></button>`).join('')}</div>` : ''}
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
        ${title(`${fmt.greet()}, <em>${esc(u.name)}</em>`, `${village ? esc(village) + ' · ' : ''}${today}`)}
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

  // horizontal slider for three or more claims
  const sl = $('#covs.slide', app);
  if (sl) {
    const cards = $$('.cv', sl);
    const step = () => cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : sl.clientWidth;
    const go = left => sl.scrollTo({ left: Math.max(0, Math.min(left, sl.scrollWidth - sl.clientWidth)), behavior: 'smooth' });
    $('#cprev', app).onclick = () => go(sl.scrollLeft - step());
    $('#cnext', app).onclick = () => go(sl.scrollLeft + step());
    const dots = $$('[data-dot]', app);
    dots.forEach(d => d.onclick = () => go(+d.dataset.dot * step()));
    const sync = () => {
      const i = Math.round(sl.scrollLeft / step());
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
      $('#cprev', app).disabled = sl.scrollLeft < 4;
      $('#cnext', app).disabled = sl.scrollLeft + sl.clientWidth > sl.scrollWidth - 4;
    };
    sl.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
    sync();
  }
}, { roles: ['user'] });

function callTitle(cl) {
  const me = (VS.state.user || {}).phone;
  if (cl.kind === 'witness' && cl.phone !== me) return `${cl.witnessName || 'An elder'} gave witness for you`;
  if (cl.kind === 'witness' && cl.phone === me) return 'You gave witness for ' + cl.claimId;
  if (cl.direction === 'out') return 'We called you: ' + (cl.summary || '').replace(/^Callback: /, '').replace(/ · confirmed$/, '');
  return cl.summary || 'Call';
}

// Status of a claim as one word + colour, used on tiles and filters
function claimStatus(c) {
  if (!c.seal.ok) return { key: 'changed', group: 'action', label: 'Record changed', tone: 'red' };
  if (c.status === 'titled') return { key: 'approved', group: 'approved', label: 'Title approved', tone: 'green' };
  if (c.status === 'rejected') return c.appeal ? { key: 'appeal', group: 'progress', label: 'Appeal sent', tone: 'amber' } : { key: 'rejected', group: 'rejected', label: 'Not accepted', tone: 'red' };
  if (c.stage === 1) return c.frcReturn ? { key: 'action', group: 'action', label: 'Correction needed', tone: 'terra' } : { key: 'progress', group: 'progress', label: 'FRC checking', tone: 'forest' };
  if (c.stage === 2) {
    const ok = c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length, wait = c.witnesses.filter(w => !w.frc).length;
    const n = Math.max(0, 2 - ok - wait);
    if (!n) return { key: 'progress', group: 'progress', label: 'FRC checking witnesses', tone: 'forest' };
    return { key: 'action', group: 'action', label: `Needs ${n} witness${n === 1 ? '' : 'es'}`, tone: 'terra' };
  }
  if (c.stage === 3 && c.fieldVisit.status === 'scheduled') return { key: 'action', group: 'action', label: 'Field visit ' + fmt.short(c.fieldVisit.date), tone: 'terra' };
  if (c.stage === 4 && c.gsMeeting && c.gsMeeting.status === 'scheduled') return { key: 'action', group: 'action', label: 'Gram Sabha ' + fmt.short(c.gsMeeting.date), tone: 'terra' };
  if (c.stage === 4) return { key: 'progress', group: 'progress', label: 'Gram Sabha date soon', tone: 'forest' };
  return { key: 'progress', group: 'progress', label: 'In progress', tone: 'forest' };
}
function claimNext(c) {
  if (!c.seal.ok) return 'The record was changed after sealing. Your FRC member has been told.';
  if (c.status === 'titled') return 'Collect your land title at the next Gram Sabha.';
  if (c.status === 'rejected') return c.appeal ? 'Your appeal is with the committee.' : 'You can appeal within 60 days. We draft it for you.';
  if (c.stage === 1) return c.frcReturn ? `Correction needed: ${c.frcReturn.note}` : 'Your FRC member is checking your claim. We will call you when it is accepted.';
  if (c.stage === 2) { const ok = c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length, wait = c.witnesses.filter(w => !w.frc).length, n = Math.max(0, 2 - ok - wait); return n ? `Ask ${n} village elder${n === 1 ? '' : 's'} to call ${VS.state.config.tollFree} and give witness.` : 'Your FRC member is checking the witness statements.'; }
  if (c.stage === 3 && c.fieldVisit.status === 'scheduled') return `Be at your land on ${fmt.dt(c.fieldVisit.date)}.`;
  if (c.stage === 3) return 'Officers will fix a date to visit your land. We will call you.';
  if (c.stage === 4 && c.gsMeeting && c.gsMeeting.status === 'scheduled') return `Come to the Gram Sabha on ${fmt.dt(c.gsMeeting.date)} at ${c.gsMeeting.place}.`;
  if (c.stage === 4) return 'Your FRC member is fixing the Gram Sabha date. We will call you.';
  return c.statusText || 'We will call you when there is news.';
}

function claimsList(app, claims, params) {
  const GROUPS = [['all', 'All claims'], ['action', 'Action needed'], ['progress', 'In progress'], ['approved', 'Approved'], ['rejected', 'Not accepted']];
  const FORMS = [['all', 'All forms'], ['A', 'Form A · Individual land'], ['B', 'Form B · Community rights'], ['C', 'Form C · Forest resource']];
  const SORTS = [['urgent', 'Most urgent first'], ['new', 'Newest first'], ['old', 'Oldest first']];
  const st = { q: params.q || '', group: params.s || 'all', form: 'all', sort: 'urgent', open: false };
  const formOf = c => TYPE(c)[3].slice(-1);
  const count = g => claims.filter(c => g === 'all' || claimStatus(c).group === g).length;
  const tile = c => {
    const s = claimStatus(c), ty = TYPE(c);
    return `<a class="ctile t-${s.tone}" href="#/claim?id=${c.id}" aria-label="${c.id}, ${esc(s.label)}">
      <div class="ctile-top"><span class="ctile-id">${esc(c.id)}</span><span class="spill ${s.tone}"><i></i>${esc(s.label)}</span></div>
      <div class="ctile-type">${icon(ty[0], '#6B6250', 15, 2)}${ty[2]} · ${ty[3]}</div>
      <div class="ctile-who">${esc(c.form.name)} · ${esc(c.form.village)}</div>
      ${segbar(c)}
      <div class="ctile-step"><b>${c.status === 'titled' ? 'Complete' : c.status === 'rejected' ? 'Decision made' : `Step ${c.stage + 1} of 8`}</b><span>${c.status === 'titled' ? 'Title' : esc(c.stageName)}${c.status === 'active' ? ' · day ' + c.days : ''}</span></div>
      <p class="ctile-next">${esc(claimNext(c))}</p>
      <div class="ctile-foot"><span>Filed ${fmt.date(c.createdAt)} ${c.filedVia === 'phone' ? 'by phone' : 'with FRC'}</span><span class="ctile-open">Open ${icon('arrow', '#1E3B2C', 15, 2)}</span></div>
    </a>`;
  };
  const results = () => {
    const q = st.q.trim().toUpperCase().replace(/\s/g, '');
    const qn = q.replace(/^VS-?/, '');
    let list = claims.filter(c => (st.group === 'all' || claimStatus(c).group === st.group) && (st.form === 'all' || formOf(c) === st.form)
      && (!q || c.id.replace('-', '').includes(q.replace('-', '')) || c.id.slice(3).includes(qn) || c.form.village.toUpperCase().includes(q)));
    list = list.sort((a, b) => st.sort === 'new' ? b.createdAt.localeCompare(a.createdAt) : st.sort === 'old' ? a.createdAt.localeCompare(b.createdAt) : URGENCY(a) - URGENCY(b));
    return list;
  };
  const activeCount = () => (st.group !== 'all') + (st.form !== 'all') + (st.sort !== 'urgent');
  const drawGrid = () => {
    const list = results();
    $('#cgrid', app).innerHTML = list.length ? list.map(tile).join('')
      : `<div class="card cempty"><b>No claims match${st.q ? ' "' + esc(st.q) + '"' : ''}.</b><span>Try another claim number, or clear the filters.</span><button class="btn ghost sm" id="clear">Clear search and filters</button></div>`;
    $('#ccount', app).textContent = `Showing ${list.length} of ${claims.length} claim${claims.length === 1 ? '' : 's'}`;
    const cl = $('#clear', app); if (cl) cl.onclick = () => { Object.assign(st, { q: '', group: 'all', form: 'all', sort: 'urgent' }); draw(); };
  };
  const draw = () => {
    app.innerHTML = VS.familyShell('My claims', `
      <div class="between" style="align-items:flex-end">${title('My <em>claims</em>', `${claims.length} claim${claims.length === 1 ? '' : 's'} on ${fmt.phone(VS.state.user.phone)} · tap a claim to see everything about it`)}
        <a class="btn accent" href="#/phone">${icon('phone', '#FBF7EE', 16, 2)}File a new claim</a></div>
      <div class="cbar">
        <label class="csearch">${icon('search', '#6B6250', 18, 2)}<input id="q" type="search" placeholder="Search by claim ID, e.g. VS-1001" value="${esc(st.q)}" aria-label="Search claims by claim ID">${st.q ? `<button type="button" class="csearch-x" id="qx" aria-label="Clear search">${icon('x', '#6B6250', 16, 2)}</button>` : ''}</label>
        <div class="fwrap">
          <button class="btn ghost cfilter ${activeCount() ? 'on' : ''}" id="fbtn" aria-expanded="${st.open}">${icon('filter', activeCount() ? '#FBF7EE' : '#1E3B2C', 17, 2)}<span class="cf-t">Filter</span>${activeCount() ? `<span class="fbadge">${activeCount()}</span>` : ''}</button>
          ${st.open ? `<div class="fpanel" role="dialog" aria-label="Filter claims">
            <span class="label">Status</span><div class="fopts">${GROUPS.map(([k, n]) => `<button class="fopt ${st.group === k ? 'on' : ''}" data-g="${k}">${n}<span>${count(k)}</span></button>`).join('')}</div>
            <span class="label">Form</span><div class="fopts">${FORMS.map(([k, n]) => `<button class="fopt ${st.form === k ? 'on' : ''}" data-fm="${k}">${n}</button>`).join('')}</div>
            <span class="label">Sort</span><div class="fopts">${SORTS.map(([k, n]) => `<button class="fopt ${st.sort === k ? 'on' : ''}" data-so="${k}">${n}</button>`).join('')}</div>
            <div class="between" style="margin-top:6px"><button class="btn ghost sm" id="freset">Reset</button><button class="btn primary sm" id="fdone">Done</button></div>
          </div>` : ''}
        </div>
      </div>
      <div class="cstatus">${GROUPS.map(([k, n]) => `<button class="cs ${st.group === k ? 'on' : ''} cs-${k}" data-g="${k}"><i></i>${n}<b>${count(k)}</b></button>`).join('')}</div>
      <p class="small muted" id="ccount" style="margin:0"></p>
      <div class="cgrid" id="cgrid"></div>`);
    drawGrid();
    const q = $('#q', app);
    q.oninput = () => { st.q = q.value; drawGrid(); const x = $('#qx', app); if (!!st.q !== !!x) { const pos = q.selectionStart; draw(); const nq = $('#q', app); nq.focus(); nq.setSelectionRange(pos, pos); } };
    const qx = $('#qx', app); if (qx) qx.onclick = () => { st.q = ''; draw(); $('#q', app).focus(); };
    $('#fbtn', app).onclick = () => { st.open = !st.open; draw(); };
    $$('[data-g]', app).forEach(b => b.onclick = () => { st.group = b.dataset.g; draw(); });
    $$('[data-fm]', app).forEach(b => b.onclick = () => { st.form = b.dataset.fm; draw(); });
    $$('[data-so]', app).forEach(b => b.onclick = () => { st.sort = b.dataset.so; draw(); });
    const fr = $('#freset', app); if (fr) fr.onclick = () => { Object.assign(st, { group: 'all', form: 'all', sort: 'urgent' }); draw(); };
    const fd = $('#fdone', app); if (fd) fd.onclick = () => { st.open = false; draw(); };
  };
  draw();
}

VS.route('/claim', async (app, params) => {
  app.innerHTML = VS.familyShell('My claims', '<p class="muted">Loading…</p>');
  const { claims } = await api('GET', '/api/my/claims');
  if (!claims.length) {
    app.innerHTML = VS.familyShell('My claims', `${title('My <em>claims</em>')}<div class="card stack"><p class="serif" style="font-size:24px;margin:0">No claim on this number yet.</p><p class="muted" style="margin:0">Call ${VS.state.config.tollFree} and say "I want to claim my land". It takes about six minutes.</p><div><a class="btn accent" href="#/phone">Try the phone line</a></div></div>`);
    return;
  }
  if (!params.id) return claimsList(app, claims, params);
  const c = claims.find(x => x.id === params.id);
  if (!c) { toast('Claim ' + params.id + ' was not found', true); return VS.go('#/claim'); }
  const rec = await api('GET', '/api/my/claims/' + encodeURIComponent(c.id) + '/record');
  const f = c.form, nb = f.neighbours || {};
  const indiv = !c.type || c.type === 'individual';
  const formRows = indiv
    ? [['Claimant', f.name], ['Husband / wife', f.spouse], ['Family', f.familySize + ' people'], ['Village', f.village + ', ' + f.district], ['Years farmed', f.years + ' years'], ['Crops', (f.crops || []).join(', ')], ['North', nb.north], ['East', nb.east], ['South', nb.south], ['West', nb.west]]
    : [['Applicant', f.name], ['Members covered', f.familySize + ' people'], ['Village', f.village + ', ' + f.district], ['Years used', f.years + ' years'], ['Uses', (f.crops || []).join(', ')], ['North', nb.north], ['East', nb.east], ['South', nb.south], ['West', nb.west]];
  const formEntry = c.seal.entries.find(e => e.type === 'form');
  const cs = claimStatus(c);
  const STATE = { done: ['Done', 'green'], current: ['Now', 'terra'], upcoming: ['Coming up', 'forest'], rejected: ['Not accepted', 'red'] };
  let sel = params.step != null ? Math.max(0, Math.min(7, +params.step)) : Math.min(c.stage, 7);
  const docName = `${rec.caseNo}-v${rec.version}_Vana-Saakshi-case-record`;
  const docHtml = VS.caseDocument(rec, c);

  const progress = rec.steps.map(s => `<li><button class="ps ${s.state} ${s.index === sel ? 'sel' : ''}" data-step="${s.index}" aria-pressed="${s.index === sel}">
      <span class="ps-dot">${s.state === 'done' ? icon('check', '#FBF7EE', 13, 3) : s.state === 'rejected' ? icon('x', '#fff', 12, 3) : s.index + 1}</span>
      <span class="ps-t"><b>${esc(s.name)}</b><span>${s.at ? fmt.date(s.at) : s.state === 'upcoming' ? 'Coming up' : ''}${s.calls.length ? ` · ${s.calls.length} call${s.calls.length > 1 ? 's' : ''}` : ''}</span></span>
      ${icon('arrow', s.index === sel ? '#B4471F' : '#B9AE96', 15, 2)}
    </button></li>`).join('');

  const stepHtml = i => {
    const s = rec.steps[i];
    const calls = s.calls.map(id => rec.calls.find(x => x.id === id)).filter(Boolean);
    const seals = s.seals.map(b => rec.seals.find(x => x.block === b)).filter(Boolean);
    return `<div class="between"><span class="label">Step ${i + 1} of 8</span><span class="spill ${STATE[s.state][1]}"><i></i>${STATE[s.state][0]}</span></div>
      <h2 class="sp-t">${esc(s.name)}</h2>
      ${s.at ? `<p class="sp-when">${icon('cal', '#8A7F68', 14, 2)}${s.state === 'current' ? 'Since ' : ''}${fmt.dt(s.at)}${s.by ? ' · ' + esc(s.by) : ''}</p>` : ''}
      <p class="sp-sum">${esc(s.summary)}</p>
      ${s.points.length ? `<ul class="sp-points">${s.points.map(x => `<li>${icon('check', '#1E7A46', 15, 2.2)}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
      ${i === 3 && (c.fieldVisit.photos || []).filter(Boolean).length ? `<h3 class="cd-h">Photos from the visit</h3><div class="fv-photos">${c.fieldVisit.photos.filter(Boolean).map((u, k) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="Open photo ${k + 1}"><img src="${esc(u)}" alt="Field visit photo ${k + 1}" loading="lazy"></a>`).join('')}</div>` : ''}
      ${calls.length ? `<h3 class="cd-h">Calls in this step</h3><div class="sp-calls">${calls.map(cl => `<a class="sp-call" href="#/call?id=${encodeURIComponent(cl.id)}&from=${c.id}">
          ${ico(cl.direction === 'out' ? 'out' : (KIND_STYLE[cl.kind] || KIND_STYLE.unknown)[0], cl.direction === 'out' ? 'terracotta' : 'forest', 18)}
          <span class="sp-call-m"><b>${esc(callTitle(cl))}</b><span>${fmt.dt(cl.at)} · ${fmt.dur(cl.durationSec)}${cl.language && cl.language !== 'en' ? ' · ' + langName(cl.language) : ''}${cl.docNo ? ' · ' + cl.docNo : ''}</span></span>
          <span class="sp-call-go">Open call ${icon('arrow', '#1E3B2C', 15, 2)}</span></a>`).join('')}</div>` : ''}
      ${seals.length ? `<h3 class="cd-h">Sealed in this step</h3><div class="sp-seals">${seals.map(x => `<div>${icon('lock', '#1E7A46', 15, 2)}<span><b>${esc(x.name)}</b><span class="mono">Block #${x.block} · ${x.contentHash.slice(0, 10)}…${x.contentHash.slice(-6)}</span></span>${pill('Sealed', 'green', 'check')}</div>`).join('')}</div>` : ''}
      ${s.next ? `<div class="sp-next">${icon('arrow', '#B4471F', 16, 2)}<span><b>What happens next</b>${esc(s.next)}</span></div>` : ''}
      <div class="sp-nav">
        ${i > 0 ? `<button class="btn ghost sm" data-go="${i - 1}">${icon('back', '#1E3B2C', 14, 2)}${esc(rec.steps[i - 1].name)}</button>` : '<span></span>'}
        ${i < 7 ? `<button class="btn ghost sm" data-go="${i + 1}">${esc(rec.steps[i + 1].name)}${icon('arrow', '#1E3B2C', 14, 2)}</button>` : ''}
      </div>`;
  };

  app.innerHTML = VS.familyShell('My claims', `
    <a class="backlink" href="#/claim">${icon('back', '#1E3B2C', 16, 2)}All claims${claims.length > 1 ? ' · ' + claims.length : ''}</a>
    <header class="cp-head">
      <div style="min-width:0">${title(`Claim <em>${esc(c.id)}</em> <span class="spill ${cs.tone} big"><i></i>${esc(cs.label)}</span>`, `${TYPE(c)[2]} claim (${TYPE(c)[3]}) under the Forest Rights Act · filed ${c.filedVia === 'phone' ? 'by phone' : 'with the FRC'} on ${fmt.date(c.createdAt)}`)}</div>
      <div class="cp-acts"><button class="btn ghost" id="hear">${icon('speaker', '#1E3B2C', 16)}Hear status</button><button class="btn primary" id="opendoc">${icon('doc', '#FBF7EE', 16, 2)}Case record</button></div>
    </header>
    ${c.status === 'rejected' ? `<section class="card cp-appeal">
        <div class="stack" style="flex:1 1 320px;gap:8px"><span class="label" style="color:var(--red)">Not accepted · ${fmt.date(c.decision.at)}</span>
          <p class="serif" style="font-size:26px;margin:0">"${esc(c.decision.reason)}"</p>
          <p class="small muted" style="margin:0">You have 60 days to appeal to the ${esc(c.decision.by)}. We can help.</p></div>
        <div class="card flat" style="flex:1 1 380px;background:var(--card)"><span class="label">Appeal · drafted for you</span>
          <p style="font-size:14px;line-height:1.6;margin:8px 0 12px">I, ${esc(f.name)} of ${esc(f.village)}, appeal the rejection of claim ${esc(c.id)}. ${/boundary/i.test(c.decision.reason) ? 'I request a fresh field visit to walk the boundary again with my neighbours as witnesses.' : 'I request that my claim and evidence be reviewed again.'}</p>
          ${!c.appeal ? `<button class="btn accent sm" id="appeal">Send appeal</button>` : pill('Appeal sent', 'green', 'check')}</div></section>` : ''}
    <section class="card cp-sum" aria-label="Case summary">
      <div class="cp-sum-l"><div class="between"><span class="label">Case summary</span><span class="ai-badge">${VS.botAvatar(16)}Prepared by Saathi AI</span></div><p class="cp-sum-p">${esc(rec.summary)}</p></div>
      <div class="cp-stats">
        <div><b>${c.status === 'titled' ? '8/8' : c.stage + 1 + '/8'}</b><span>${c.status === 'titled' ? 'Complete' : 'Step · ' + esc(c.stageName)}</span></div>
        <div><b>${rec.stats.days}</b><span>Day${rec.stats.days === 1 ? '' : 's'} since filing</span></div>
        <div><b>${c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length}/2</b><span>Witnesses confirmed</span></div>
        <div><b>${rec.stats.calls}</b><span>Call${rec.stats.calls === 1 ? '' : 's'} on record</span></div>
        <div><b>${rec.stats.sealed}</b><span>Sealed records</span></div>
      </div>
    </section>
    <div class="cp-grid">
      <div class="cp-col a">
        <section class="card cp-prog" aria-label="Progress">
          <div class="between"><span class="label">Progress</span><span class="small muted">Tap a step</span></div>
          <ol class="psteps">${progress}</ol>
          <div class="note small" style="margin-top:6px">We call ${fmt.phone(c.claimantPhone)} at every step, in your language.</div>
        </section>
      </div>
      <div class="cp-col b">
        <section class="card cp-step" id="stepbox" aria-live="polite">${stepHtml(sel)}</section>
        <section class="card cp-form" aria-label="Claim form">
          <div class="between"><span class="label">${TYPE(c)[3]} · filled from your call</span>${c.seal.ok ? pill('Sealed · unchanged', 'green', 'check') : pill('Changed after sealing', 'red', 'x')}</div>
          <div class="grid-kv cp-kv">${formRows.map(([k, v]) => kv(k, esc(v))).join('')}</div>
          <div class="between small muted" style="margin-top:12px"><span>${icon('lock', '#6B6250', 14)} Seal ${formEntry ? formEntry.expected.slice(0, 6) + '…' + formEntry.expected.slice(-6) : ''} · block #${formEntry ? formEntry.index : ''}</span><span>Something wrong? Tell your FRC member${rec.frc ? ', ' + esc(rec.frc) : ''}.</span></div>
        </section>
        <section class="card cp-wit" aria-label="Witness statements">
          <div class="between"><span class="label">Witness statements · ${c.witnesses.length} of 2</span><span class="small muted">${c.witnesses.length >= 2 ? 'Officers re-check them during the visit' : `Ask elders to call ${VS.state.config.tollFree}`}</span></div>
          ${c.witnesses.length ? `<ul class="list">${c.witnesses.map(w => `<li><button class="playbtn" data-w="${w.id}" aria-label="Hear ${esc(w.name)}'s statement">${icon('play', '#FBF7EE', 13, 2, '#FBF7EE')}</button><span class="fw-t"><b style="display:block;font-size:15px">Elder ${esc(w.name)}${w.age ? ', ' + esc(w.age) : ''}</b><span class="small muted">${esc(w.relation || '')} · ${fmt.date(w.at)}</span></span><span class="fw-p">${pill(w.score + ' of ' + w.total + ' match', w.score === w.total ? 'green' : 'amber')}${w.frc ? (w.frc.decision === 'accepted' ? pill('Confirmed by FRC', 'green', 'check') : pill('Not accepted', 'red', 'x')) : pill('FRC checking', 'neutral', 'clock')}${w.inPerson === 'confirmed' ? pill('Confirmed in person', 'green', 'check') : ''}</span></li>`).join('')}</ul>`
          : `<div class="wit-empty">${[0, 1].map(k => `<div><span class="wit-slot">${icon('users', '#B9AE96', 20, 2)}</span><span><b>Witness ${k + 1}</b><span>${c.stage < 2 ? 'After the FRC accepts your claim' : 'Waiting for an elder to call'}</span></span></div>`).join('')}</div>`}
        </section>
      </div>
      <div class="cp-col c">
        <aside class="card cp-doc" id="docbox" aria-label="Case record">
          <div class="between"><span class="label">Case record</span>${rec.sealOk ? pill('Sealed · original', 'green', 'check') : pill('Changed after sealing', 'red', 'x')}</div>
          <button class="cd-thumb cp-thumb" id="preview" aria-label="Open the case record"><iframe tabindex="-1" title="Case record thumbnail" id="thumb"></iframe><span class="cd-thumb-h">${icon('eye', '#FBF7EE', 16, 2)}Preview</span></button>
          <div class="cp-ver">${icon('clock', '#1E3B2C', 15, 2)}<span><b>Version ${rec.version}</b> · updated ${fmt.rel(rec.updatedAt).replace(' · ', ', ')}</span></div>
          <p class="small muted" style="margin:0">This record updates by itself every time your case moves: each step, call, witness and decision is added and sealed.</p>
          <div class="cd-ids">
            <div><span>Record no.</span><b class="mono">${esc(rec.caseNo)}</b></div>
            <div><span>Verification code</span><b class="mono">${esc(rec.code)}</b></div>
            <div class="full"><span>Fingerprint (SHA-256)</span><b class="mono fp">${esc(rec.fingerprint)}</b></div>
          </div>
          <div class="cd-acts"><button class="btn primary" id="dl">${icon('download', '#FBF7EE', 16, 2)}Download</button><button class="btn ghost" id="pdf">${icon('doc', '#1E3B2C', 16, 2)}Save as PDF</button></div>
          <a class="cd-check" href="#/check">${icon('shield', '#1E3B2C', 16, 2)}<span><b>Check if a record is original</b><span>Anyone can verify this document</span></span>${icon('arrow', '#1E3B2C', 16, 2)}</a>
        </aside>
      </div>
    </div>`);

  const wireStep = () => {
    $$('[data-go]', app).forEach(b => b.onclick = () => pick(+b.dataset.go, true));
  };
  const pick = (i, scroll) => {
    sel = i;
    $('#stepbox', app).innerHTML = stepHtml(i);
    $$('.ps', app).forEach(b => { const on = +b.dataset.step === i; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); b.querySelector('svg:last-child').setAttribute('stroke', on ? '#B4471F' : '#B9AE96'); });
    history.replaceState(null, '', `#/claim?id=${c.id}&step=${i}`);
    wireStep();
    if (scroll && matchMedia('(max-width: 900px)').matches) $('#stepbox', app).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $$('.ps', app).forEach(b => b.onclick = () => pick(+b.dataset.step, true));
  wireStep();
  $('#thumb', app).srcdoc = docHtml;
  $('#preview', app).onclick = () => VS.openDocument(docHtml, docName);
  $('#opendoc', app).onclick = () => VS.openDocument(docHtml, docName);
  $('#dl', app).onclick = () => { VS.downloadFile(docName + '.html', docHtml); toast('Case record downloaded.'); };
  $('#pdf', app).onclick = () => VS.printDocument(docHtml);
  $('#hear', app).onclick = () => VS.voice.speak(c.statusText);
  $$('[data-w]', app).forEach(b => b.onclick = () => {
    const w = c.witnesses.find(x => x.id === b.dataset.w);
    VS.voice.speak(`Statement by ${w.name}. ` + w.answers.map(a => a.said).join('. '));
  });
  const ap = $('#appeal', app);
  if (ap) ap.onclick = async () => { try { await api('POST', '/api/my/appeal', { claimId: c.id }); toast('Appeal sent. Your FRC member will call you.'); VS.render(); } catch (e) { toast(e.message, true); } };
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
      <div class="between" style="align-items:flex-end">${title('My <em>calls</em>', 'Everything done on the toll-free line is saved and sealed here. Tap a call to see its report, listen to it, or download its record.')}<span class="small" style="display:flex;gap:8px;align-items:center;color:var(--muted)">${icon('phone', '#1E3B2C', 17)}Toll-free <b style="color:var(--ink)">${VS.state.config.tollFree}</b></span></div>
      <div class="chips">${filters.map(([k, n]) => `<button class="chip ${k === filter ? 'on' : ''}" data-f="${k}">${n}${k === 'all' ? ' · ' + calls.length : ''}</button>`).join('')}</div>
      <section class="call-wrap">
        ${list.length ? `<div class="call-list">${list.map(c => {
          const k = KIND_STYLE[c.kind] || KIND_STYLE.unknown;
          const typeLabel = c.direction === 'out' ? 'Callback' : (c.kind === 'witness' && c.phone !== me) ? 'Witness' : k[2];
          const tone = c.direction === 'out' ? 'terracotta' : k[1];
          return `<a class="call-tile" href="#/call?id=${encodeURIComponent(c.id)}">
            ${ico(c.direction === 'out' ? 'out' : k[0], tone, 20)}
            <span class="ct-main"><span class="ct-top"><b>${esc(callTitle(c))}</b>${pill(typeLabel, tone === 'terracotta' ? 'terra' : tone === 'forest' ? 'forest' : tone === 'neutral' ? 'neutral' : tone)}</span>
              <span class="ct-sub">${c.claimId ? esc(c.claimId) + ' · ' : ''}${c.direction === 'out' ? 'Vana Saakshi called ' + fmt.phone(c.phone) : 'From ' + fmt.phone(c.phone)}${c.language && c.language !== 'en' ? ' · Spoke in ' + langName(c.language) : ''}</span></span>
            <span class="ct-right"><span class="ct-when">${fmt.rel(c.at)}</span><span class="ct-meta">${icon('clock', '#8A7F68', 13, 2)}${fmt.dur(c.durationSec)}${c.sealed ? `<span class="ct-seal">${icon('lock', '#1E7A46', 13, 2)}Sealed</span>` : ''}</span></span>
            <span class="ct-go">${icon('arrow', '#1E3B2C', 18, 2)}</span>
          </a>`;
        }).join('')}</div>` : '<p class="muted" style="padding:16px 0">No calls here yet.</p>'}
      </section>`);
    $$('[data-f]', app).forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
  };
  draw();
}, { roles: ['user'] });

// ---------- Profile: everything we hold about the family member
VS.route('/profile', async (app) => {
  app.innerHTML = VS.familyShell('Profile', '<p class="muted">Loading…</p>');
  const d = await api('GET', '/api/my/profile');
  const u = d.user, fam = d.family;
  const langNames = d.languages.map(l => langName(l) === 'en' ? 'English' : langName(l)).map(x => x === 'en' ? 'English' : x);
  const appLang = (VS.LANGS.find(l => l[0] === VS.state.lang) || VS.LANGS[0]);
  const row = (k, v, ic) => `<div class="pf-row">${ic ? `<span class="pf-ic">${icon(ic, '#1E3B2C', 17, 2)}</span>` : ''}<span class="pf-k">${esc(k)}</span><span class="pf-v">${v}</span></div>`;
  const nb = fam && fam.neighbours ? fam.neighbours : {};
  app.innerHTML = VS.familyShell('Profile', `
    <section class="pf-hero" aria-label="Your profile">
      <span class="pf-av">${esc((u.name || '?')[0])}</span>
      <div class="pf-who">
        <span class="k">Family member</span>
        <h1>${esc(u.name)}</h1>
        <div class="pf-tags">
          <span>${icon('phone', '#E9B98F', 15, 2)}${fmt.phone(u.phone)}</span>
          ${d.village ? `<span>${icon('map', '#E9B98F', 15, 2)}${esc(d.village)}, ${esc(d.district)}</span>` : ''}
          ${langNames.length ? `<span>${icon('globe', '#E9B98F', 15, 2)}Speaks ${esc(langNames.join(', '))}</span>` : ''}
          <span>${icon('check', '#9FD3B4', 15, 2.4)}Account active</span>
        </div>
      </div>
      <div class="pf-hstats">
        <a href="#/claim"><b>${d.stats.claims}</b><span>Claim${d.stats.claims === 1 ? '' : 's'}</span></a>
        <a href="#/calls"><b>${d.stats.calls}</b><span>Call${d.stats.calls === 1 ? '' : 's'}</span></a>
        <a href="#/claim"><b>${d.stats.sealed}</b><span>Sealed records</span></a>
      </div>
    </section>
    <div class="pf-grid">
      <section class="card pf-card" aria-label="Personal details">
        <span class="label">Personal details</span>
        ${row('Full name', esc(u.name), 'users')}
        ${row('Mobile number', fmt.phone(u.phone), 'phone')}
        ${row('Village', esc(d.village || '—'), 'map')}
        ${row('District', esc(d.district || '—'), 'land')}
        ${row('Account type', 'Family', 'home')}
        ${row('Registered', `${u.createdBy === 'phone line' ? 'Automatically, by calling ' + VS.state.config.tollFree : 'In the app'}${u.createdAt ? ' · ' + fmt.date(u.createdAt) : ''}`, 'cal')}
      </section>
      <section class="card pf-card" aria-label="Family and land">
        <div class="between"><span class="label">Family and land</span>${fam ? `<a class="small" href="#/claim?id=${fam.from}" style="font-weight:600">From ${esc(fam.from)} →</a>` : ''}</div>
        ${fam ? `
          ${row(fam.spouse && fam.spouse !== 'None' ? 'Husband / wife' : 'Married', esc(fam.spouse && fam.spouse !== 'None' ? fam.spouse : 'No'), 'users')}
          ${row('Family size', esc(fam.familySize) + ' people', 'home')}
          ${row('Years on the land', esc(fam.years) + ' years', 'clock')}
          ${row('Crops', esc((fam.crops || []).join(', ')), 'leaf')}
          ${row('Boundaries', [['N', nb.north], ['E', nb.east], ['S', nb.south], ['W', nb.west]].map(([k, v]) => k + ' ' + esc(String(v || '').replace(/^(The|A|An)\b/, m => m.toLowerCase()))).join(' · '), 'map')}`
        : `<p class="small muted" style="margin:10px 0 0">Your family and land details will appear here after you file a claim by phone.</p>`}
      </section>
      <div class="pf-stack">
      <section class="card pf-card" aria-label="Your FRC member">
        <span class="label">Your FRC member</span>
        ${d.frc ? `<div class="pf-frc"><span class="avatar" style="width:52px;height:52px;font-size:24px">${esc(d.frc.name[0])}</span><span><b>${esc(d.frc.name)}</b><span>Forest Rights Committee · ${esc(d.frc.area)}</span></span></div>
          <p class="small muted" style="margin:0">Your FRC member sees your claims and helps with witnesses, the field visit and the Gram Sabha.</p>
          <a class="btn ghost" href="tel:+91${d.frc.phone}">${icon('phone', '#1E3B2C', 16, 2)}Call ${esc(d.frc.name)} · ${fmt.phone(d.frc.phone)}</a>`
        : '<p class="small muted" style="margin:10px 0 0">You will see your FRC member here after your first claim.</p>'}
      </section>
      <section class="card pf-card" aria-label="My claims">
        <div class="between"><span class="label">My claims</span><a class="small" href="#/claim" style="font-weight:600">All →</a></div>
        ${d.claims.length ? `<div class="pf-claims">${d.claims.slice(0, 4).map(c => `<a href="#/claim?id=${c.id}"><span class="mono"><b>${esc(c.id)}</b></span><span>${c.status === 'titled' ? 'Title approved' : c.status === 'rejected' ? 'Not accepted' : 'Step ' + (c.stage + 1) + ' of 8 · ' + esc(c.stageName)}</span>${icon('arrow', '#1E3B2C', 15, 2)}</a>`).join('')}</div>` : '<p class="small muted" style="margin:10px 0 0">No claims yet.</p>'}
        ${row('Last call', d.stats.lastCallAt ? fmt.dt(d.stats.lastCallAt) : '—', 'in')}
      </section>
      </div>
      <section class="card pf-card pf-wide" aria-label="App settings">
        <span class="label">App settings</span>
        <div class="pf-row"><span class="pf-ic">${icon('globe', '#1E3B2C', 17, 2)}</span><span class="pf-k">App language</span>
          <span class="pf-v"><button class="pf-langbtn" data-lang-pick aria-label="Change app language"><b>${esc(appLang[2])}</b>${appLang[0] !== 'en' ? `<span>${appLang[1]}</span>` : ''}<em>Change</em>${icon('chevron', '#B4471F', 14, 2.4)}</button></span></div>
        ${row('Callbacks', 'We call ' + fmt.phone(u.phone) + ' at every step', 'out')}
        ${row('Toll-free line', VS.state.config.tollFree, 'phone')}
      </section>
      <section class="card pf-card pf-privacy" aria-label="Your data">
        <span class="label">Your data</span>
        <p class="small" style="margin:0;line-height:1.6">Your details come from your own calls to the toll-free line. Every claim and call is sealed, so nobody can change them without it showing. To correct anything, tell your FRC member or call ${VS.state.config.tollFree}.</p>
        <button class="btn ghost" data-signout>${icon('logout', '#1E3B2C', 16, 2)}Sign out</button>
      </section>
    </div>`);
}, { roles: ['user'] });

// ---------- Saathi AI: chat like a modern AI assistant, with past chats on the left
VS.route('/assistant', async (app, params) => {
  const u = VS.state.user;
  const KEY = 'vs.chats.' + u.phone;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(chats.slice(0, 40))); } catch (e) { /* storage full */ } };
  let chats = load();
  let cur = null;               // current chat object or null for a new chat
  let speakOn = true, busy = false, listening = false;
  const SUGGEST = [['cal', 'When is the field visit?'], ['land', 'What happened to my claims?'], ['scheme', 'Which schemes can I get?'], ['tag', 'Ragi price today'], ['users', 'Do I need witnesses?'], ['health', 'I need a doctor']];

  const group = c => { const d = (Date.now() - new Date(c.at).getTime()) / 864e5; return d < 1 && new Date(c.at).toDateString() === new Date().toDateString() ? 'Today' : d < 2 ? 'Yesterday' : d < 7 ? 'Previous 7 days' : 'Older'; };
  const bubble = m => m.who === 'ai'
    ? `<div class="sa-msg ai"><span class="av">${VS.botAvatar(20)}</span><div class="tx">${esc(m.text)}${m.link ? ` <a href="${m.link}" class="bl">Open →</a>` : ''}</div></div>`
    : `<div class="sa-msg me"><div class="tx">${esc(m.text)}</div></div>`;
  const composer = (big) => `<form class="sa-comp ${big ? 'big' : ''}" id="f">
      <textarea id="q" rows="1" placeholder="${big ? 'Ask Saathi anything…' : 'Reply to Saathi…'}" aria-label="Message Saathi"></textarea>
      <div class="sa-comp-row">
        <span class="small muted">${VS.voice.canListen() ? 'Type, or tap the mic to speak' : 'Type your message'}</span>
        <span style="display:flex;gap:8px">
          <button type="button" class="sa-mic" id="mic" aria-label="Speak" ${VS.voice.canListen() ? '' : 'disabled'}>${icon('mic', '#FBF7EE', 19, 2)}</button>
          <button class="sa-send" id="send" aria-label="Send" disabled>${icon('send', '#FBF7EE', 17, 2)}</button>
        </span>
      </div></form>`;

  function sidebar() {
    const groups = {};
    chats.forEach(c => { (groups[group(c)] = groups[group(c)] || []).push(c); });
    return `<button class="sa-new" id="newchat">${icon('bot', '#FBF7EE', 18, 2)}New chat</button>
      <div class="sa-hist">${chats.length ? ['Today', 'Yesterday', 'Previous 7 days', 'Older'].filter(g => groups[g]).map(g => `<span class="sa-g">${g}</span>${groups[g].map(c => `<div class="sa-item ${cur && cur.id === c.id ? 'on' : ''}"><button data-open="${c.id}" title="${esc(c.title)}">${esc(c.title)}</button><button class="sa-del" data-del="${c.id}" aria-label="Delete chat">${icon('x', '#8A7F68', 15, 1.8)}</button></div>`).join('')}`).join('')
        : '<p class="small muted" style="padding:4px 10px">Your chats with Saathi will appear here.</p>'}</div>
      <div class="sa-me"><span class="avatar" style="width:34px;height:34px;font-size:17px">${esc(u.name[0])}</span><span><b>${esc(u.name)}</b><span>Chats are saved on this device</span></span></div>`;
  }

  function main() {
    if (!cur || !cur.msgs.length) {
      return `<div class="sa-empty">
        <span class="sa-hero-av">${VS.botAvatar(44)}</span>
        <h1 class="title sa-hello">${fmt.greet()}, <em>${esc(u.name)}</em></h1>
        <p class="sa-sub">I'm <b>Saathi</b>, your assistant. How can I help you today?</p>
        ${composer(true)}
        <div class="sa-sugg">${SUGGEST.map(([i, q]) => `<button class="sa-chip" data-q="${esc(q)}">${icon(i, '#1E3B2C', 15, 2)}${q}</button>`).join('')}</div>
      </div>`;
    }
    return `<div class="sa-thread" id="msgs" aria-live="polite"><div class="sa-col">${cur.msgs.map(bubble).join('')}</div></div>
      <div class="sa-bottom"><div class="sa-col">${composer(false)}<p class="sa-note">Saathi can make mistakes. For decisions, your FRC member and officers have the final say.</p></div></div>`;
  }

  function draw() {
    app.innerHTML = VS.familyShell('Saathi AI', `<div class="sa">
      <aside class="sa-side" aria-label="Past chats">${sidebar()}</aside>
      <div class="sa-side-bg" data-closeside></div>
      <section class="sa-main" aria-label="Chat with Saathi">
        <div class="sa-top">
          <button class="sa-chats" id="openside">${icon('list', '#1E3B2C', 18, 2)}<span>Chats</span></button>
          <span class="sa-title">${cur && cur.msgs.length ? esc(cur.title) : ''}</span>
          <button class="chat-spk ${speakOn ? '' : 'off'}" id="spk" aria-pressed="${speakOn}" title="Read replies aloud">${icon('speaker', '#1E3B2C', 17)}<span>${speakOn ? 'Voice on' : 'Voice off'}</span></button>
        </div>
        ${main()}
      </section></div>`, 'chat-page');
    wire();
    const m = $('#msgs', app); if (m) m.scrollTop = m.scrollHeight;
    const q = $('#q', app); if (q && matchMedia('(min-width: 901px)').matches) q.focus();
  }

  function wire() {
    const q = $('#q', app), send = $('#send', app);
    if (q) {
      const grow = () => { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 180) + 'px'; send.disabled = !q.value.trim(); };
      q.oninput = grow;
      q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#f', app).requestSubmit(); } };
      $('#f', app).onsubmit = e => { e.preventDefault(); const v = q.value; q.value = ''; grow(); ask(v); };
    }
    $$('[data-q]', app).forEach(b => b.onclick = () => ask(b.dataset.q));
    $('#newchat', app).onclick = () => { cur = null; app.querySelector('.sa').classList.remove('side-open'); draw(); };
    $$('[data-open]', app).forEach(b => b.onclick = () => { cur = chats.find(c => c.id === b.dataset.open); draw(); });
    $$('[data-del]', app).forEach(b => b.onclick = e => { e.stopPropagation(); chats = chats.filter(c => c.id !== b.dataset.del); if (cur && cur.id === b.dataset.del) cur = null; persist(); draw(); });
    $('#openside', app).onclick = () => app.querySelector('.sa').classList.add('side-open');
    $('[data-closeside]', app).onclick = () => app.querySelector('.sa').classList.remove('side-open');
    $('#spk', app).onclick = () => { speakOn = !speakOn; if (!speakOn) speechSynthesis.cancel(); const b = $('#spk', app); b.classList.toggle('off', !speakOn); b.setAttribute('aria-pressed', speakOn); b.querySelector('span').textContent = speakOn ? 'Voice on' : 'Voice off'; };
    const mic = $('#mic', app);
    if (mic) mic.onclick = async () => {
      if (listening) { VS.voice.stop(); return; }
      listening = true; mic.classList.add('live'); q.placeholder = 'Listening… speak now';
      const tx = await VS.voice.listen({ onPartial: x => { q.value = x; q.oninput(); } });
      listening = false; mic.classList.remove('live'); q.placeholder = 'Ask Saathi anything…';
      if (tx && tx.trim()) { q.value = ''; q.oninput(); ask(tx); }
    };
  }

  async function ask(text) {
    text = String(text || '').trim();
    if (busy || !text) return;
    busy = true;
    if (!cur) { cur = { id: 'c' + Date.now().toString(36), title: text.length > 42 ? text.slice(0, 40) + '…' : text, at: new Date().toISOString(), msgs: [] }; chats.unshift(cur); }
    const first = !cur.msgs.length;
    cur.msgs.push({ who: 'me', text, at: new Date().toISOString() });
    cur.at = new Date().toISOString();
    chats = [cur].concat(chats.filter(c => c.id !== cur.id));
    persist();
    if (first) draw(); else { $('.sa-col', app).insertAdjacentHTML('beforeend', bubble(cur.msgs[cur.msgs.length - 1])); }
    const box = $('#msgs', app), col = $('.sa-col', app);
    col.insertAdjacentHTML('beforeend', `<div class="sa-msg ai" id="typing"><span class="av">${VS.botAvatar(20)}</span><div class="tx typing"><i></i><i></i><i></i></div></div>`);
    box.scrollTop = box.scrollHeight;
    try {
      const r = await api('POST', '/api/assist', { text });
      await new Promise(res => setTimeout(res, 450));
      const m = { who: 'ai', text: r.reply, link: r.link, at: new Date().toISOString() };
      cur.msgs.push(m); persist();
      $('#typing', app) && $('#typing', app).remove();
      col.insertAdjacentHTML('beforeend', bubble(m));
      box.scrollTop = box.scrollHeight;
      if (speakOn) VS.voice.speak(r.reply);
      if (first) { const side = $('.sa-side', app); if (side) { side.innerHTML = sidebar(); wire(); } }
    } catch (e) { $('#typing', app) && $('#typing', app).remove(); toast(e.message, true); }
    busy = false;
    const q = $('#q', app); if (q && matchMedia('(min-width: 901px)').matches) q.focus();
  }

  VS.cleanup = () => VS.voice.stop();
  draw();
  if (params.q) ask(params.q);
}, { roles: ['user'] });

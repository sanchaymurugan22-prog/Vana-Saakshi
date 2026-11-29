/* Officer roles: FRC member, Field officer, Committee officer, Admin */

const stagePill = c => {
  if (c.status === 'rejected') return pill(c.appeal ? 'Appeal filed' : 'Rejected', c.appeal ? 'amber' : 'red');
  if (c.status === 'titled') return pill('Title approved', 'green', 'check');
  const tone = { 2: 'amber', 3: 'terra', 4: 'forest', 5: 'neutral', 6: 'neutral' }[c.stage] || 'neutral';
  let label = c.stageName;
  if (c.stage === 2) label = 'Needs witnesses';
  if (c.stage === 3) label = c.visit && c.visit.status === 'scheduled' ? 'Visit · ' + fmt.short(c.visit.date) : 'Needs visit date';
  if (c.stage === 4) label = 'Ready for Gram Sabha';
  return pill(label, tone);
};
const witnessPill = c => c.witnesses.length
  ? pill(`${c.witnesses.length} · ${c.witnesses.map(w => w.score + '/' + w.total).join(', ')}`, c.witnesses.some(w => w.flags.length || w.score < 3) ? 'amber' : 'green', c.witnesses.some(w => w.flags.length) ? 'flag' : null)
  : pill('0 witnesses', 'amber');
const sealPill = ok => ok ? pill('Verified', 'green', 'check') : pill('Tampered', 'red', 'x');
const statBox = (n, l, cls = '', color) => `<div class="${cls}"><span class="label">${l}</span><p class="n" ${color ? `style="color:${color}"` : ''}>${n}</p></div>`;

// mini SVG map of a boundary
function boundarySVG(points, opts = {}) {
  const pts = points || [];
  const W = 760, H = 520;
  let body = `<rect width="${W}" height="${H}" fill="#DCD3BC"/><g stroke="#C8BB9B" stroke-width="1">${[1, 2, 3].map(i => `<path d="M0 ${i * H / 4}H${W}M${i * W / 4} 0V${H}"/>`).join('')}</g>
    <path d="M0 ${H - 90} C 140 ${H - 130}, 260 ${H - 40}, 420 ${H - 80} S 660 ${H - 140}, ${W} ${H - 110} L${W} ${H} L0 ${H} Z" fill="#C7D3C4"/>
    <g fill="#4F6E5C" opacity=".5"><circle cx="${W - 140}" cy="90" r="34"/><circle cx="${W - 90}" cy="140" r="28"/><circle cx="${W - 60}" cy="70" r="22"/><circle cx="80" cy="80" r="26"/></g>`;
  if (pts.length) {
    const lats = pts.map(p => p[0]), lngs = pts.map(p => p[1]);
    const minLa = Math.min(...lats), maxLa = Math.max(...lats), minLn = Math.min(...lngs), maxLn = Math.max(...lngs);
    const cos = Math.cos((minLa + maxLa) / 2 * Math.PI / 180);
    const spanX = Math.max((maxLn - minLn) * cos, 0.0004), spanY = Math.max(maxLa - minLa, 0.0004);
    const s = Math.min((W - 160) / spanX, (H - 140) / spanY);
    const cx = (minLn + maxLn) / 2, cy = (minLa + maxLa) / 2;
    const xy = pts.map(([la, ln]) => [W / 2 + (ln - cx) * cos * s, H / 2 - (la - cy) * s]);
    const poly = xy.map(p => p.join(',')).join(' ');
    const closed = opts.closed !== false && pts.length >= 3;
    body += closed ? `<polygon points="${poly}" fill="#1E3B2C" fill-opacity=".16" stroke="#1E3B2C" stroke-width="3" stroke-linejoin="round"/>` : `<polyline points="${poly}" fill="none" stroke="#1E3B2C" stroke-width="3" stroke-linejoin="round"/>`;
    body += xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#1E3B2C"/>`).join('');
    const [lx, ly] = xy[xy.length - 1];
    if (opts.live) body += `<circle cx="${lx}" cy="${ly}" r="20" fill="#B4471F" fill-opacity=".22"/><circle cx="${lx}" cy="${ly}" r="9" fill="#B4471F" stroke="#FBF7EE" stroke-width="3"/>`;
    if (closed && opts.acres) body += `<text x="${W / 2}" y="${H / 2 + 10}" text-anchor="middle" font-family="Instrument Serif, Georgia, serif" font-size="34" fill="#1E3B2C">${opts.acres} acres</text>`;
  } else {
    body += `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-family="Inter, sans-serif" font-size="18" fill="#6B6250">Walk the edge of the field to draw the boundary</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Boundary map">${body}</svg>`;
}
VS.boundarySVG = boundarySVG;

function areaAcres(points) {
  if (!points || points.length < 3) return 0;
  const lat0 = points.reduce((s, p) => s + p[0], 0) / points.length * Math.PI / 180, R = 6371000;
  const xy = points.map(([la, ln]) => [R * ln * Math.PI / 180 * Math.cos(lat0), R * la * Math.PI / 180]);
  let a = 0; for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; a += x1 * y2 - x2 * y1; }
  return Math.round(Math.abs(a) / 2 / 4046.86 * 10) / 10;
}
function metres(a, b) { const R = 6371000, r = Math.PI / 180; const dLa = (b[0] - a[0]) * r, dLn = (b[1] - a[1]) * r; const x = dLn * Math.cos((a[0] + b[0]) / 2 * r); return Math.sqrt(x * x + dLa * dLa) * R; }

function claimModal(c) {
  const f = c.form, nb = f.neighbours || {};
  modal(`<div class="between"><h2 class="h">${esc(c.id)} · ${esc(f.name)}</h2><button class="btn ghost sm" data-close>Close</button></div>
    ${VS.stepper(c)}
    <div class="grid-kv">${kv('Family', esc(f.name) + (f.spouse ? ' · ' + esc(f.spouse) : '') + ' · ' + f.familySize + ' people')}${kv('Village', esc(f.village))}${kv('Years farmed', f.years)}${kv('Crops', esc((f.crops || []).join(', ')))}${kv('Neighbours N·E·S·W', esc([nb.north, nb.east, nb.south, nb.west].join(' · ')))}${kv('Phone', fmt.phone(c.claimantPhone))}</div>
    <span class="label">Witnesses</span>
    ${c.witnesses.length ? c.witnesses.map(w => `<div class="mrow"><span class="gr"><span class="v">${esc(w.name)} · ${w.score}/${w.total}</span><span class="k">${esc(w.relation || '')}${w.flags && w.flags.length ? ' · ⚑ ' + w.flags.map(esc).join(', ') : ''}</span></span>${w.inPerson === 'confirmed' ? pill('In person ✓', 'green') : ''}</div>`).join('') : '<p class="small muted">None yet</p>'}
    <span class="label">History</span>
    <div>${c.history.slice().reverse().map(h => `<div class="mrow"><span class="gr"><span class="v" style="font-size:14px">${esc(h.note)}</span><span class="k">${fmt.dt(h.at)} · ${esc(h.by)}</span></span></div>`).join('')}</div>`);
}

function nextSunday() {
  const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); d.setHours(10, 0, 0, 0); return d;
}

// ---------------- FRC member
VS.route('/frc', async (app) => {
  app.innerHTML = VS.officerShell('Village claims', '<p class="muted">Loading…</p>');
  const { claims } = await api('GET', '/api/claims');
  const u = VS.state.user;
  const weekAgo = Date.now() - 7 * 864e5;
  const fresh = claims.filter(c => new Date(c.createdAt).getTime() > weekAgo);
  const ready = claims.filter(c => c.stage === 4 && c.status === 'active');
  const sorted = claims.slice().sort((a, b) => (a.status !== 'active') - (b.status !== 'active') || a.stage - b.stage || b.createdAt.localeCompare(a.createdAt));
  const activity = [];
  claims.forEach(c => {
    activity.push({ at: c.createdAt, text: `New claim ${c.id} (${c.name}) · ${c.filedVia === 'phone' ? 'by phone' : 'by FRC'}` });
  });
  const det = await Promise.all(claims.filter(c => c.witnesses.length).slice(0, 12).map(c => api('GET', '/api/claims/' + c.id).then(r => r.claim)));
  det.forEach(c => c.witnesses.forEach(w => activity.push({ at: w.at, text: `Witness ${w.name} for ${c.id} · ${w.score}/${w.total}` })));
  activity.sort((a, b) => b.at.localeCompare(a.at));
  app.innerHTML = VS.officerShell('Village claims', `
    <div class="between" style="align-items:flex-end">${title(`${esc(u.area)} village <em>claims</em>`, 'Forest Rights Committee · claims from the phone line arrive here automatically')}
      <a class="btn accent" href="#/phone?tab=family">${icon('phone', '#FBF7EE', 16)}File for a family</a></div>
    <div class="stats">${statBox(fresh.length, 'New this week')}${statBox(claims.filter(c => c.stage === 2 && c.status === 'active').length, 'Need witnesses')}${statBox(claims.filter(c => c.stage === 3 && c.status === 'active').length, 'Field visits')}${statBox(ready.length, 'Ready for Gram Sabha')}</div>
    <div class="row">
      <div class="tablewrap" style="flex:3 1 640px;min-width:0"><table class="t"><thead><tr><th>CLAIM</th><th>FAMILY</th><th>FILED VIA</th><th>WITNESSES</th><th>STAGE</th><th></th></tr></thead><tbody>
        ${sorted.map(c => `<tr class="click ${new Date(c.createdAt).getTime() > Date.now() - 864e5 ? 'new' : ''}" data-id="${c.id}">
          <td class="mono"><b>${c.id}</b></td><td><span class="nm">${esc(c.name)}</span><span class="small muted" style="display:block">${c.familySize} people</span></td>
          <td>${c.filedVia === 'phone' ? pill('Phone call', 'forest', 'in') : pill('Filed by FRC', 'neutral', 'users')}</td>
          <td>${witnessPill(c)}</td><td>${stagePill(c)}</td>
          <td style="text-align:right">${c.status === 'active' && c.stage === 2 ? `<button class="btn ghost sm" data-remind="${c.id}">Remind family</button>` : c.status === 'active' && c.stage === 4 ? `<button class="btn primary sm" data-gs="${c.id}">Record Gram Sabha</button>` : `<button class="btn ghost sm" data-open="${c.id}">Open</button>`}</td></tr>`).join('') || `<tr><td colspan="6" class="muted" style="padding:22px 14px">No claims yet. When a family calls the toll-free line, their claim appears here automatically.</td></tr>`}
      </tbody></table></div>
      <aside class="stack" style="flex:1 1 280px;gap:18px">
        <div class="card dark stack" style="gap:10px">
          <span class="label" style="color:#E9B98F">Next Gram Sabha</span>
          <span class="serif" style="font-size:28px;line-height:1.1">${nextSunday().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, 10 am</span>
          <span class="small" style="color:#C9D5CC">${esc(u.area)} school · ${ready.length} claim${ready.length === 1 ? '' : 's'} on the agenda</span>
          <span class="small" style="color:#9FB5A6">Quorum: at least half of adult members, and one-third of those present must be women</span>
          ${ready.length ? `<button class="btn light" data-gs="${ready[0].id}">Record decision · ${ready[0].id}</button>` : ''}
        </div>
        <div class="card"><span class="label">Latest activity</span>
          <ul class="list" style="margin-top:6px">${activity.slice(0, 6).map(a => `<li style="font-size:14px;align-items:flex-start;padding:9px 0"><span><span style="display:block">${esc(a.text)}</span><span class="small muted">${fmt.rel(a.at)}</span></span></li>`).join('') || '<li class="small muted" style="padding:9px 0">Nothing yet.</li>'}</ul></div>
      </aside>
    </div>`);
  $$('tr[data-id]', app).forEach(r => r.onclick = async e => { if (e.target.closest('button')) return; const { claim } = await api('GET', '/api/claims/' + r.dataset.id); claimModal(claim); });
  $$('[data-open]', app).forEach(b => b.onclick = async () => { const { claim } = await api('GET', '/api/claims/' + b.dataset.open); claimModal(claim); });
  $$('[data-remind]', app).forEach(b => b.onclick = async () => { try { await api('POST', `/api/claims/${b.dataset.remind}/remind`); toast('The family will get a call to remind them'); } catch (e) { toast(e.message, true); } });
  $$('[data-gs]', app).forEach(b => b.onclick = () => gramSabhaModal(claims.find(c => c.id === b.dataset.gs)));
}, { roles: ['frc'] });

function gramSabhaModal(c) {
  let decision = 'approved';
  modal(`<div class="between"><h2 class="h">Gram Sabha decision · ${esc(c.id)}</h2><button class="btn ghost sm" data-close>Close</button></div>
    <p class="small muted" style="margin:0">${esc(c.name)} · ${c.witnesses.length} witnesses · field report done${c.visit.areaAcres ? ' · ' + c.visit.areaAcres + ' acres' : ''}</p>
    <form id="gs" class="stack">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <button type="button" class="choice on" data-d="approved"><span class="dot"></span><span><b>Approved</b><span class="d">Send to sub-division</span></span></button>
        <button type="button" class="choice" data-d="rejected"><span class="dot"></span><span><b>Not approved</b><span class="d">Family is called with the reason</span></span></button></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="field"><label for="pr">Members present</label><div class="input"><input id="pr" type="number" min="1" value="52"></div></div>
        <div class="field"><label for="wo">Women present</label><div class="input"><input id="wo" type="number" min="0" value="21"></div></div></div>
      <div class="field hidden" id="rw"><label for="rs">Reason</label><textarea class="ta" id="rs" placeholder="The family will hear this on their callback"></textarea></div>
      <div id="err" class="error hidden"></div>
      <button class="btn primary lg">Save decision &amp; call the family</button>
    </form>`, (m, close) => {
    $$('[data-d]', m).forEach(b => b.onclick = () => { decision = b.dataset.d; $$('[data-d]', m).forEach(x => x.classList.toggle('on', x === b)); $('#rw', m).classList.toggle('hidden', decision === 'approved'); });
    $('#gs', m).onsubmit = async e => {
      e.preventDefault();
      try {
        await api('POST', `/api/claims/${c.id}/gramsabha`, { decision, present: +$('#pr', m).value, women: +$('#wo', m).value, reason: $('#rs', m).value });
        close(); toast('Saved. The family is being called now.'); VS.render();
      } catch (err) { $('#err', m).textContent = err.message; $('#err', m).classList.remove('hidden'); }
    };
  });
}

// ---------------- Field officer
VS.route('/field', async (app) => {
  app.innerHTML = VS.officerShell('My visits', '<p class="muted">Loading…</p>');
  const { claims } = await api('GET', '/api/claims');
  const todo = claims.filter(c => c.stage === 3 && c.status === 'active').sort((a, b) => (a.visit.date || 'z').localeCompare(b.visit.date || 'z'));
  const done = claims.filter(c => c.visit.status === 'done').sort((a, b) => b.stageSince.localeCompare(a.stageSince)).slice(0, 6);
  app.innerHTML = VS.officerShell('My visits', `
    ${title('Field <em>visits</em>', 'Visit the land with the family and FRC, walk the boundary, and check the witnesses in person')}
    <div class="stats">${statBox(todo.filter(c => c.visit.status !== 'scheduled').length, 'Need a date', '', '#B4471F')}${statBox(todo.filter(c => c.visit.status === 'scheduled').length, 'Scheduled')}${statBox(done.length, 'Reports done')}</div>
    <div class="tablewrap"><table class="t"><thead><tr><th>CLAIM</th><th>FAMILY</th><th>VILLAGE</th><th>WITNESSES</th><th>VISIT</th><th></th></tr></thead><tbody>
      ${todo.length ? todo.map(c => `<tr class="click" data-go="${c.id}"><td class="mono"><b>${c.id}</b></td><td><span class="nm">${esc(c.name)}</span></td><td>${esc(c.village)}</td><td>${witnessPill(c)}</td>
        <td>${c.visit.status === 'scheduled' ? pill(fmt.dt(c.visit.date), 'terra', 'cal') : pill('Needs a date', 'amber')}</td>
        <td style="text-align:right"><a class="btn ${c.visit.status === 'scheduled' ? 'primary' : 'accent'} sm" href="#/field/${c.id}">${c.visit.status === 'scheduled' ? 'Start visit' : 'Fix date'}</a></td></tr>`).join('') : '<tr><td colspan="6" class="muted">No visits waiting. Claims appear here once two witnesses have called.</td></tr>'}
    </tbody></table></div>
    ${done.length ? `<h2 class="h">Recent reports</h2><div class="tablewrap"><table class="t"><tbody>${done.map(c => `<tr><td class="mono"><b>${c.id}</b></td><td><span class="nm">${esc(c.name)}</span></td><td>${esc(c.village)}</td><td>${c.visit.areaAcres} acres</td><td>${stagePill(c)}</td></tr>`).join('')}</tbody></table></div>` : ''}`);
  $$('tr[data-go]', app).forEach(r => r.onclick = e => { if (!e.target.closest('a')) VS.go('#/field/' + r.dataset.go); });
}, { roles: ['field'] });

const VILLAGE_GPS = { Sholur: [11.3862, 76.6489], Kotagiri: [11.4216, 76.8613], Masinagudi: [11.5704, 76.6416] };

VS.route('/field/:id', async (app, params, id) => {
  const { claim: c } = await api('GET', '/api/claims/' + id);
  const st = { points: [], watch: null, demo: null, acc: null, checks: {}, photos: (c.fieldVisit.photos || []).slice(), family: true };
  c.witnesses.forEach(w => { st.checks[w.id] = w.inPerson || null; });

  const schedule = () => {
    const d = new Date(Date.now() + 864e5); d.setHours(10, 0, 0, 0);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    app.innerHTML = VS.officerShell('My visits', `
      <a href="#/field" class="small">← All visits</a>
      ${title(`Fix a visit · <em>${esc(c.id)} ${esc(c.form.name)}</em>`, `${esc(c.form.village)} · ${c.witnesses.length} witnesses (${c.witnesses.map(w => w.name + ' ' + w.score + '/' + w.total).join(', ')})`)}
      <div class="row"><section class="card stack" style="flex:1 1 420px;max-width:560px">
        <div class="field"><label for="dt">Visit date and time</label><div class="input"><input id="dt" type="datetime-local" value="${local}"></div></div>
        <div class="note">When you save, Vana Saakshi <b>calls the family automatically</b> with the date, in their language, and tells the neighbours too. No SMS reading needed.</div>
        <button class="btn accent lg" id="save">${icon('out', '#FBF7EE', 17)}Fix date &amp; call the family</button>
      </section>
      <section class="card" style="flex:1 1 320px"><span class="label">Claim</span>${kv('Neighbours N·E·S·W', esc(Object.values(c.form.neighbours || {}).join(' · ')))}${kv('Years farmed', c.form.years)}${kv('Crops', esc((c.form.crops || []).join(', ')))}</section></div>`);
    $('#save', app).onclick = async () => {
      try { await api('POST', `/api/claims/${c.id}/visit`, { date: new Date($('#dt', app).value).toISOString() }); toast('Visit fixed · the family is being called now'); VS.render(); } catch (e) { toast(e.message, true); }
    };
  };
  if (c.stage !== 3 || c.status !== 'active') {
    app.innerHTML = VS.officerShell('My visits', `<a href="#/field" class="small">← All visits</a>${title(`${esc(c.id)} · <em>${esc(c.form.name)}</em>`, 'This claim is not waiting for a visit.')}<div class="card">${VS.stepper(c)}</div>`);
    return;
  }
  if (c.fieldVisit.status !== 'scheduled') return schedule();

  const draw = () => {
    const acres = areaAcres(st.points);
    app.innerHTML = VS.officerShell('My visits', `
      <a href="#/field" class="small">← All visits</a>
      <div class="between" style="align-items:flex-end">${title(`Field visit · <em>${esc(c.id)} ${esc(c.form.name)}</em>`, `${fmt.dt(c.fieldVisit.date)} · ${esc(c.form.village)} · with the FRC member and family`)}${pill(st.watch ? 'GPS walk in progress' : st.demo ? 'Demo walk in progress' : 'Visit open', 'terra', 'clock')}</div>
      <div class="row" style="align-items:stretch">
        <section class="card" style="flex:3 1 520px;padding:0;overflow:hidden;display:flex;flex-direction:column">
          <div class="map" id="map">${boundarySVG(st.points, { live: Boolean(st.watch || st.demo), acres, closed: !(st.watch || st.demo) })}
            <span class="gps"><span style="width:8px;height:8px;border-radius:4px;background:${st.acc !== null && st.acc < 10 ? '#1E7A46' : '#8A5A12'}"></span>${st.acc !== null ? 'GPS accurate to ' + Math.round(st.acc) + ' m' : st.demo ? 'Demo walk' : 'GPS ready'}</span></div>
          <div class="mapstats">
            <div><span class="label">Points</span><p class="n">${st.points.length}</p></div>
            <div><span class="label">Area</span><p class="n">${acres || '—'}${acres ? ' ac' : ''}</p></div>
            <div style="flex:2;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              ${st.watch || st.demo ? `<button class="btn primary" id="stop">${icon('stop', '#FBF7EE', 15)}Stop &amp; close boundary</button>`
              : `<button class="btn primary" id="gps">${icon('map', '#FBF7EE', 16)}Start GPS walk</button><button class="btn ghost" id="demo">Demo walk</button>${st.points.length ? '<button class="btn ghost sm" id="clear">Clear</button>' : ''}`}
            </div>
          </div>
        </section>
        <aside class="card stack" style="flex:2 1 360px;gap:4px">
          <span class="label">Visit checklist</span>
          ${checkRow('done', '1. Family present', `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fam" ${st.family ? 'checked' : ''}> ${esc(c.form.name)} is here</label>`)}
          ${checkRow('done', '2. Neighbours informed', 'By automatic call when the date was fixed')}
          ${checkRow(st.points.length >= 3 && !(st.watch || st.demo) ? 'done' : 'now', '3. Walk the boundary', st.points.length ? `${st.points.length} points · ${acres || 0} acres` : 'Walk slowly along the edge of the field')}
          ${checkRow(st.photos.length ? 'done' : 'todo', '4. Photos of the land', `<label class="btn ghost sm" style="margin-top:6px">${icon('camera', '#1E3B2C', 15)}Add photo<input type="file" accept="image/*" capture="environment" id="ph" class="hidden"></label><div class="photos">${st.photos.map(p => `<img src="${String(p).startsWith('data:') ? p : '/uploads/' + esc(p)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span')))">`).join('')}</div>`)}
          ${checkRow(c.witnesses.every(w => st.checks[w.id]) ? 'done' : 'now', '5. Check witnesses in person', 'Ask the same questions face to face' + c.witnesses.map(w => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><span style="flex-grow:1;font-size:14px;color:var(--ink)"><b>${esc(w.name)}</b> · phone ${w.score}/${w.total}${w.flags.length ? ' · ⚑' : ''}</span>
              <button class="btn sm ${st.checks[w.id] === 'confirmed' ? 'primary' : 'ghost'}" data-wc="${w.id}" data-v="confirmed">Confirm</button><button class="btn sm ${st.checks[w.id] === 'doubt' ? 'danger' : 'ghost'}" data-wc="${w.id}" data-v="doubt">Doubt</button></div>`).join(''))}
          <div class="field" style="margin-top:10px"><label for="rep">Notes for the report</label><textarea class="ta" id="rep" placeholder="e.g. Stone wall on the east side matches the witness.">${esc(st.report || '')}</textarea></div>
          <button class="btn accent lg" id="submit" style="margin-top:10px" ${st.points.length >= 3 && !(st.watch || st.demo) ? '' : 'disabled'}>Submit field report → FRC</button>
          <span class="small muted" style="text-align:center">The family gets an automatic call when you submit</span>
        </aside>
      </div>`);
    wire();
  };
  const checkRow = (state, t, d) => `<div style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid #E8DEC9">${state === 'done' ? icon('check', '#1E7A46', 20, 2.2) : state === 'now' ? '<span style="width:20px;height:20px;border-radius:10px;background:#B4471F;box-shadow:0 0 0 4px rgba(180,71,31,.18);flex-shrink:0"></span>' : '<span style="width:20px;height:20px;border-radius:10px;border:2px dashed #B9A883;flex-shrink:0"></span>'}<span style="flex-grow:1;min-width:0"><b style="display:block;font-size:15px">${t}</b><span class="small muted" style="display:block;margin-top:2px">${d}</span></span></div>`;
  const keepReport = () => { const r = $('#rep', app); if (r) st.report = r.value; const f = $('#fam', app); if (f) st.family = f.checked; };
  const wire = () => {
    const g = $('#gps', app); if (g) g.onclick = () => {
      if (!navigator.geolocation) return toast('GPS is not available on this device. Use Demo walk.', true);
      keepReport(); st.points = [];
      st.watch = navigator.geolocation.watchPosition(pos => {
        const p = [+pos.coords.latitude.toFixed(6), +pos.coords.longitude.toFixed(6)];
        st.acc = pos.coords.accuracy;
        const last = st.points[st.points.length - 1];
        if (!last || metres(last, p) > 3) { st.points.push(p); keepReport(); draw(); }
      }, err => { toast('GPS: ' + err.message + '. Use Demo walk instead.', true); stop(); }, { enableHighAccuracy: true, maximumAge: 0 });
      draw();
    };
    const d = $('#demo', app); if (d) d.onclick = () => {
      keepReport(); st.points = []; st.acc = 4;
      const [lat, lng] = VILLAGE_GPS[c.form.village] || VILLAGE_GPS.Sholur;
      const target = demoPlot(lat + 0.003, lng - 0.002, 2.4, 18);
      let i = 0;
      st.demo = setInterval(() => { if (i >= target.length) return stop(); st.points.push(target[i++]); keepReport(); draw(); }, 280);
      draw();
    };
    const s = $('#stop', app); if (s) s.onclick = stop;
    const cl = $('#clear', app); if (cl) cl.onclick = () => { keepReport(); st.points = []; draw(); };
    $$('[data-wc]', app).forEach(b => b.onclick = () => { keepReport(); st.checks[b.dataset.wc] = b.dataset.v; draw(); });
    const ph = $('#ph', app); if (ph) ph.onchange = () => {
      const file = ph.files[0]; if (!file) return;
      keepReport();
      const img = new Image(); const rd = new FileReader();
      rd.onload = () => { img.onload = async () => {
        const cv = document.createElement('canvas'); const sc = Math.min(1, 1280 / Math.max(img.width, img.height));
        cv.width = img.width * sc; cv.height = img.height * sc; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        try { const r = await api('POST', `/api/claims/${c.id}/photo`, { dataUrl: cv.toDataURL('image/jpeg', 0.8) }); st.photos = r.photos; draw(); toast('Photo saved'); } catch (e) { toast(e.message, true); }
      }; img.src = rd.result; };
      rd.readAsDataURL(file);
    };
    const sub = $('#submit', app); if (sub) sub.onclick = async () => {
      keepReport();
      if (c.witnesses.some(w => !st.checks[w.id]) && !confirm('Some witnesses are not checked in person yet. Submit anyway?')) return;
      sub.disabled = true;
      try {
        const r = await api('POST', `/api/claims/${c.id}/report`, { boundary: st.points, report: st.report || '', witnessChecks: st.checks });
        toast(`Report submitted · ${r.claim.fieldVisit.areaAcres} acres · the family is being called`);
        VS.go('#/field');
      } catch (e) { toast(e.message, true); sub.disabled = false; }
    };
  };
  const stop = () => {
    if (st.watch !== null && st.watch !== undefined) navigator.geolocation.clearWatch(st.watch);
    clearInterval(st.demo); st.watch = null; st.demo = null; keepReport(); draw();
  };
  VS.cleanup = () => { if (st.watch) navigator.geolocation.clearWatch(st.watch); clearInterval(st.demo); };
  draw();
}, { roles: ['field'] });

function demoPlot(lat, lng, acres, n) {
  const radius = Math.sqrt(acres * 4046.86 / Math.PI); const pts = []; let s = 7;
  const rand = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, r = radius * (0.82 + rand() * 0.3);
    pts.push([+(lat + r * Math.sin(t) / 111320).toFixed(6), +(lng + r * Math.cos(t) * 1.25 / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(6)]);
  }
  return pts;
}

// ---------------- Committee officer
VS.route('/committee', async (app, params) => {
  app.innerHTML = VS.officerShell('All claims', '<p class="muted">Loading…</p>');
  const { claims, stages } = await api('GET', '/api/claims');
  let filter = params.f || 'queue';
  const draw = () => {
    const queue = claims.filter(c => [5, 6].includes(c.stage) && c.status === 'active');
    const list = claims.filter(c => filter === 'all' || (filter === 'queue' && [5, 6].includes(c.stage) && c.status === 'active') || (filter === 'tampered' && !c.sealOk) || (filter === 'flags' && c.witnesses.some(w => w.flags.length)) || (filter === 'closed' && c.status !== 'active') || String(c.stage) === filter && c.status === 'active')
      .sort((a, b) => a.sealOk - b.sealOk || b.days - a.days);
    const avg = queue.length ? Math.round(queue.reduce((s, c) => s + c.days, 0) / queue.length) : 0;
    const tampered = claims.filter(c => !c.sealOk);
    const chips = [['queue', 'Review queue · ' + queue.length], ['all', 'All · ' + claims.length], ['tampered', 'Tampered · ' + tampered.length], ['flags', 'Witness flags'], ['3', 'Field visit'], ['4', 'Gram Sabha'], ['closed', 'Closed']];
    app.innerHTML = VS.officerShell('All claims', `
      <div class="between" style="align-items:flex-end">${title('Claims in <em>Nilgiris</em>', 'Sub-divisional and district committee · seals are re-checked every time this page loads')}<span class="small muted">${fmt.dt(new Date().toISOString())}</span></div>
      <div class="stats">${statBox(queue.length, 'Waiting for committee')}${statBox(avg + ' days', 'Average wait')}${statBox(`${claims.length - tampered.length} / ${claims.length}`, 'Seals verified', '', '#1E7A46')}${statBox(tampered.length, 'Tampering alerts', tampered.length ? 'alert' : '', tampered.length ? '#B42318' : null)}</div>
      <div class="chips">${chips.map(([k, n]) => `<button class="chip ${k === filter ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div>
      <div class="tablewrap"><table class="t"><thead><tr><th>CLAIM</th><th>CLAIMANT</th><th>STAGE</th><th>DAYS</th><th>WITNESS MATCH</th><th>FIELD REPORT</th><th>SEAL</th></tr></thead><tbody>
        ${list.length ? list.map(c => `<tr class="click ${c.sealOk ? '' : 'bad'}" data-id="${c.id}"><td class="mono"><b>${c.id}</b></td><td><span class="nm">${esc(c.name)}</span><span class="small muted" style="display:block">${esc(c.village)}</span></td>
          <td>${stagePill(c)}</td><td><b style="color:${c.days > 30 ? '#B4471F' : 'inherit'}">${c.days}</b></td><td>${witnessPill(c)}</td>
          <td>${c.visit.status === 'done' ? pill(c.visit.areaAcres + ' ac', 'green', 'check') : c.visit.status === 'scheduled' ? pill(fmt.short(c.visit.date), 'terra', 'cal') : pill('—', 'neutral')}</td><td>${sealPill(c.sealOk)}</td></tr>`).join('') : '<tr><td colspan="7" class="muted">Nothing here.</td></tr>'}
      </tbody></table></div>
      <p class="small muted" style="margin:0">Witness flags come from the phone line checks and in-person checks. The AI only flags — officers decide.</p>`);
    $$('[data-f]', app).forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    $$('tr[data-id]', app).forEach(r => r.onclick = () => VS.go('#/review/' + r.dataset.id));
  };
  draw();
}, { roles: ['committee'] });

VS.route('/review/:id', async (app, params, id) => {
  app.innerHTML = VS.officerShell('All claims', '<p class="muted">Loading…</p>');
  const { claim: c } = await api('GET', '/api/claims/' + id);
  const f = c.form, nb = f.neighbours || {};
  const changes = c.seal.entries.filter(e => !e.ok).flatMap(e => e.changes);
  const changed = k => changes.find(x => x.field === 'form.' + k);
  const formKV = (label, key, v) => { const ch = changed(key); return kv(label, ch ? `<s style="color:#6B6250">${esc(ch.sealed)}</s> → <span style="color:#B42318">${esc(ch.now)}</span>` : esc(v), Boolean(ch)); };
  const canDecide = [5, 6].includes(c.stage) && c.status === 'active';
  const gs = c.gramSabha;
  app.innerHTML = VS.officerShell('All claims', `
    <a href="#/committee" class="small">← All claims</a>
    <div class="between" style="align-items:flex-end">${title(`${esc(c.id)} · ${esc(f.name)}, <em>${esc(f.village)}</em>`, `Filed ${c.filedVia === 'phone' ? 'by phone' : 'by FRC'} ${fmt.date(c.createdAt)} · now: ${esc(c.stageName)}${c.status === 'active' ? ' · day ' + c.days : ''}`)}${stagePill(c)}</div>
    ${!c.seal.ok ? `<div role="alert" class="card" style="background:#FBE4E0;border-color:#F1C3BB;box-shadow:none;display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between">
      <span style="display:flex;gap:12px;align-items:flex-start">${icon('x', '#B42318', 22, 2.2)}<span><b style="display:block;color:#B42318">This record was changed after it was sealed</b><span class="small" style="color:var(--muted)">${changes.map(ch => `"${esc(ch.field.replace('form.', ''))}" now reads <b>${esc(ch.now)}</b>; the sealed record says <b>${esc(ch.sealed)}</b>.`).join(' ')} Approval is locked.</span></span></span>
      <button class="btn danger" id="restore">Restore sealed version</button></div>` : ''}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:18px">
      <section class="card"><div class="between"><span class="label">Form A</span>${c.seal.ok ? pill('Sealed', 'green', 'check') : pill('Changed', 'red', 'x')}</div>
        ${formKV('Claimant', 'name', f.name)}${kv('Husband / wife · family', esc(f.spouse) + ' · ' + f.familySize + ' people')}${formKV('Years farmed', 'years', f.years)}${kv('Crops', esc((f.crops || []).join(', ')))}${kv('Neighbours N·E·S·W', esc([nb.north, nb.east, nb.south, nb.west].join(' · ')))}</section>
      <section class="card"><span class="label">Witnesses · phone + in person</span>
        ${c.witnesses.map(w => `<details style="border-bottom:1px solid #E8DEC9;padding:10px 0"><summary style="cursor:pointer;display:flex;gap:8px;align-items:center;flex-wrap:wrap;list-style:none"><b style="flex-grow:1">${esc(w.name)}${w.age ? ', ' + esc(w.age) : ''}</b>${pill(w.score + '/' + w.total, w.score >= 4 ? 'green' : 'amber')}${w.inPerson ? pill(w.inPerson === 'confirmed' ? 'In person ✓' : 'Doubted', w.inPerson === 'confirmed' ? 'green' : 'red') : pill('Not checked', 'neutral')}</summary>
          <p class="small muted" style="margin:6px 0">${esc(w.relation || '')} · ${esc(w.village || '')} · ${fmt.phone(w.phone)}</p>
          ${(w.answers || []).map(a => `<div class="mrow"><span class="gr"><span class="k">${esc(a.q)}</span><span class="v" style="font-size:14px">${esc(a.said)}</span></span>${a.match ? icon('check', '#1E7A46', 15, 2.2) : icon('x', '#B42318', 15, 2.2)}</div>`).join('')}
          ${(w.flags || []).length ? `<p class="small" style="color:#8A5A12;margin:8px 0 0">⚑ ${w.flags.map(esc).join(' · ')}</p>` : ''}</details>`).join('') || '<p class="small muted">No witnesses yet.</p>'}
        ${c.witnesses.length && c.witnesses.every(w => !(w.flags || []).length) ? '<p class="small muted" style="margin:10px 0 0">No red flags: different phones and households, all from the village.</p>' : ''}</section>
      <section class="card" style="padding:0;overflow:hidden"><div style="padding:18px 20px 8px"><span class="label">Field report${c.fieldVisit.officer ? ' · ' + esc(c.fieldVisit.officer) : ''}</span></div>
        ${c.fieldVisit.status === 'done' ? `<div class="map" style="min-height:170px">${boundarySVG(c.fieldVisit.boundary, { acres: c.fieldVisit.areaAcres })}</div>
          <div style="padding:6px 20px 16px">${kv('Boundary walked', c.fieldVisit.areaAcres + ' acres · ' + c.fieldVisit.boundary.length + ' GPS points')}${kv('Photos', c.fieldVisit.photos.length + ' geo-tagged')}${gs ? kv('Gram Sabha', `${gs.decision === 'approved' ? 'Approved' : 'Not approved'} ${fmt.date(gs.date)} · ${gs.present} present (${gs.women} women) · quorum met`) : ''}</div>`
        : `<p class="small muted" style="padding:0 20px 16px">${c.fieldVisit.status === 'scheduled' ? 'Visit fixed for ' + fmt.dt(c.fieldVisit.date) : 'No field visit yet.'}</p>`}</section>
    </div>
    <div class="row" style="align-items:stretch">
      <section class="card stack" style="flex:1 1 380px;gap:10px"><span class="label">Ledger chain (SHA-256)</span>
        ${c.chain.map(e => `<span style="display:flex;justify-content:space-between;gap:10px" class="mono ${e.claimId === c.id ? '' : 'muted'}"><span>#${e.index} · ${esc(e.claimId)} · ${esc(e.type)} · ${e.ok ? e.expected.slice(0, 6) + '…' + e.expected.slice(-4) : `expected ${e.expected.slice(0, 6)}… found ${e.found.slice(0, 6)}…`}</span><span style="color:${e.ok ? '#1E7A46' : '#B42318'}">${e.ok ? '✓' : '✗'}</span></span>`).join('')}
        <span class="small muted">Each record's hash is chained to the one before it, so no record can be changed quietly.</span></section>
      <section class="card stack" style="flex:1 1 440px;gap:12px"><span class="label">Decision${c.stage === 5 ? ' · sub-divisional committee' : c.stage === 6 ? ' · district committee' : ''}</span>
        ${canDecide ? `<div style="display:flex;flex-wrap:wrap;gap:10px">
            ${c.seal.ok ? `<button class="btn primary" data-dec="approve">${icon('check', '#FBF7EE', 16)}${c.stage === 5 ? 'Pass to district' : 'Approve title'}</button>` : `<span class="btn" style="background:#D8CCB4;color:#6B6250;cursor:not-allowed">${icon('lock', '#6B6250', 15)}Approve · locked</span>`}
            <button class="btn ghost" data-dec="sendback">Send back for re-visit</button><button class="btn ghost" data-dec="reject">Reject with reason</button></div>
          <textarea class="ta" id="reason" placeholder="Reason (needed to send back or reject). The family hears it on their callback."></textarea>
          <span class="small muted">Whatever you decide, the family gets an automatic call explaining it in their language.</span>`
        : `<p style="margin:0">${c.status === 'titled' ? 'Approved — title to be issued.' : c.status === 'rejected' ? 'Rejected: ' + esc(c.decision.reason) + (c.appeal ? ' · Appeal filed ' + fmt.date(c.appeal.at) : '') : 'This claim is at the ' + esc(c.stageName) + ' stage. The committee decides after the Gram Sabha.'}</p>`}
      </section>
    </div>
    ${VS.state.config.demo ? `<div class="between" style="border-top:1px dashed var(--dash);padding-top:14px"><span class="small muted">Demo only: pretend someone edited this record directly in the database, to show the seal catching it.</span><button class="btn ghost sm" id="tamper">Simulate tampering</button></div>` : ''}`);
  const r = $('#restore', app); if (r) r.onclick = async () => { await api('POST', `/api/claims/${c.id}/restore`); toast('Sealed version restored · logged in the audit log'); VS.render(); };
  const t = $('#tamper', app); if (t) t.onclick = async () => { const x = await api('POST', `/api/demo/tamper/${c.id}`); toast(`Database edited: years ${x.from} → ${x.to}. Reloading…`); setTimeout(VS.render, 700); };
  $$('[data-dec]', app).forEach(b => b.onclick = async () => {
    try { await api('POST', `/api/claims/${c.id}/decision`, { outcome: b.dataset.dec, reason: $('#reason', app).value }); toast('Decision saved · the family is being called now'); VS.render(); }
    catch (e) { toast(e.message, true); }
  });
}, { roles: ['committee', 'admin'] });

// ---------------- Admin: creates officer accounts (no public officer sign-up)
VS.route('/admin', async (app) => {
  app.innerHTML = VS.officerShell('Officers', '<p class="muted">Loading…</p>');
  const { officers, families, claims } = await api('GET', '/api/admin/officers');
  const active = officers.filter(o => o.status === 'active');
  const roleName = { frc: 'FRC member', field: 'Field officer', committee: 'Committee officer' };
  const roleTone = { frc: 'neutral', field: 'forest', committee: 'terra' };
  let role = 'frc';
  app.innerHTML = VS.officerShell('Officers', `
    ${title('District <em>officers</em>', 'Officers can\'t register themselves. You create their accounts and give them their sign-in number.')}
    <div class="stats">${statBox(active.length, 'Active officers')}${statBox(active.filter(o => o.role === 'frc').length, 'FRC members')}${statBox(families, 'Families on the line')}${statBox(claims, 'Claims in district')}</div>
    <div class="row">
      <section class="card stack" style="flex:1 1 360px;max-width:460px" aria-label="Add an officer">
        <h2 class="h">Add an officer</h2>
        <form id="add" class="stack" novalidate>
          <div class="field"><span class="lbl">Officer type</span><div class="stack" style="gap:6px" role="radiogroup">
            ${[['frc', 'FRC member', 'Village Forest Rights Committee'], ['field', 'Field officer', 'Forest or revenue, does field visits'], ['committee', 'Committee officer', 'Sub-divisional or district committee']].map(([k, n, d]) => `<button type="button" class="choice ${k === role ? 'on' : ''}" data-role="${k}" role="radio" aria-checked="${k === role}"><span class="dot"></span><span><b>${n}</b><span class="d">${d}</span></span></button>`).join('')}</div></div>
          <div class="field"><label for="nm">Full name</label><div class="input"><input id="nm" placeholder="e.g. K. Meena"></div></div>
          <div class="field"><label for="ph">Mobile number (their sign-in)</label><div class="input"><span class="pre">+91</span><input id="ph" type="tel" inputmode="numeric" maxlength="11"></div></div>
          <div class="field"><label for="oid">Officer ID</label><div class="input"><input id="oid" placeholder="e.g. TN-FD-3310"></div><span class="hint">Checked against the department list automatically.</span></div>
          <div class="field"><label for="ar">Working area</label><div class="input"><input id="ar" placeholder="Village for FRC, e.g. Sholur"></div></div>
          <label class="small hidden" id="ovw" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="ov"> Create anyway. I have checked this officer's proof offline.</label>
          <div id="err" class="error hidden" role="alert"></div>
          <button class="btn primary lg">Create account</button>
        </form>
      </section>
      <div class="tablewrap" style="flex:2 1 560px;min-width:0"><table class="t" style="min-width:600px"><thead><tr><th>NAME</th><th>ROLE · AREA</th><th>OFFICER ID</th><th>STATUS</th><th></th></tr></thead><tbody>
        ${officers.map(o => `<tr><td><span class="nm">${esc(o.name)}</span><span class="small muted">${fmt.phone(o.phone)}</span></td><td>${pill(roleName[o.role], roleTone[o.role])}<span class="small muted" style="display:block;margin-top:4px">${esc(o.area)}</span></td><td class="mono">${esc(o.officerId)}${o.idFound ? '' : '<br>' + pill('Not in list', 'amber')}</td>
          <td>${o.status === 'active' ? pill('Active', 'green') : pill(o.status === 'pending' ? 'Not active' : 'Switched off', 'red')}</td>
          <td style="text-align:right">${o.status === 'active' ? `<button class="btn ghost sm" data-a="deactivate" data-id="${o.id}">Switch off</button>` : `<button class="btn primary sm" data-a="activate" data-id="${o.id}">Activate</button>`}</td></tr>`).join('')}
      </tbody></table></div>
    </div>`);
  $$('[data-role]', app).forEach(b => b.onclick = () => { role = b.dataset.role; $$('[data-role]', app).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
  $('#add', app).onsubmit = async e => {
    e.preventDefault();
    const err = $('#err', app);
    try {
      const r = await api('POST', '/api/admin/officers', { role, name: $('#nm', app).value, phone: $('#ph', app).value, officerId: $('#oid', app).value, area: $('#ar', app).value, override: $('#ov', app).checked });
      toast(`${r.user.name} can now sign in with ${fmt.phone(r.user.phone)}`);
      VS.render();
    } catch (x) {
      err.textContent = x.message; err.classList.remove('hidden');
      if (/department list/.test(x.message)) $('#ovw', app).classList.remove('hidden');
    }
  };
  $$('[data-a]', app).forEach(b => b.onclick = async () => {
    try { await api('POST', `/api/admin/officers/${b.dataset.id}`, { action: b.dataset.a }); toast(b.dataset.a === 'activate' ? 'Officer can sign in again' : 'Switched off · signed out everywhere'); VS.render(); } catch (e) { toast(e.message, true); }
  });
}, { roles: ['admin'] });

VS.route('/audit', async (app) => {
  const active = VS.state.user.role === 'admin' ? 'Audit log' : 'Audit log';
  app.innerHTML = VS.officerShell(active, '<p class="muted">Loading…</p>');
  const { audit, chain } = await api('GET', '/api/audit');
  app.innerHTML = VS.officerShell(active, `
    ${title('Audit <em>log</em>', 'Every officer action, restore and tampering attempt is recorded here')}
    <div class="card" style="display:flex;gap:12px;align-items:center">${chain.ok ? icon('check', '#1E7A46', 22, 2.2) : icon('x', '#B42318', 22, 2.2)}<span><b>Ledger chain ${chain.ok ? 'intact' : 'broken'}</b><span class="small muted" style="display:block">${chain.length} sealed records · SHA-256 hash chain${chain.ok ? '' : ' · broken at #' + chain.brokenAt.join(', #')}</span></span></div>
    <div class="tablewrap"><table class="t"><thead><tr><th>WHEN</th><th>WHO</th><th>ACTION</th><th>CLAIM</th><th>DETAIL</th></tr></thead><tbody>
      ${audit.length ? audit.map(a => `<tr class="${/DEMO|tamper/i.test(a.action) ? 'bad' : ''}"><td class="small">${fmt.dt(a.at)}</td><td>${esc(a.by)}</td><td>${esc(a.action)}</td><td class="mono">${a.claimId ? `<a href="#/review/${a.claimId}">${esc(a.claimId)}</a>` : ''}</td><td class="small">${esc(a.detail)}</td></tr>`).join('') : '<tr><td colspan="5" class="muted">No actions yet.</td></tr>'}
    </tbody></table></div>`);
}, { roles: ['committee', 'admin'] });

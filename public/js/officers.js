/* Officer roles: FRC member, Field officer, Committee officer, Admin */

const stagePill = c => {
  if (c.status === 'rejected') return pill(c.appeal ? 'Appeal filed' : 'Rejected', c.appeal ? 'amber' : 'red');
  if (c.status === 'titled') return pill('Title approved', 'green', 'check');
  const tone = { 2: 'amber', 3: 'terra', 4: 'forest', 5: 'neutral', 6: 'neutral' }[c.stage] || 'neutral';
  let label = c.stageName;
  if (c.stage === 1) return c.frcReturn ? pill('Sent back to family', 'amber') : pill('Needs your review', 'terra', 'flag');
  if (c.stage === 2 && c.witnesses.some(w => !w.frc)) return pill('Check witnesses', 'terra', 'flag');
  if (c.stage === 2) label = 'Needs witnesses';
  if (c.stage === 3) label = c.visit && c.visit.status === 'scheduled' ? 'Visit · ' + fmt.short(c.visit.date) : 'Needs visit date';
  if (c.stage === 4) label = c.gsMeeting && c.gsMeeting.status === 'scheduled' ? 'Gram Sabha · ' + fmt.short(c.gsMeeting.date) : 'Fix Gram Sabha';
  return pill(label, tone);
};
const witnessPill = c => c.stage < 2 && c.status === 'active' && !c.witnesses.length ? '<span class="small muted">After your check</span>' : c.witnesses.length
  ? pill(`${c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length} of 2 confirmed · ${c.witnesses.map(w => w.score + '/' + w.total).join(', ')}`, c.witnesses.some(w => w.flags.length || w.score < 3) ? 'amber' : 'green', c.witnesses.some(w => w.flags.length) ? 'flag' : null)
  : pill('0 witnesses', 'amber');
const sealPill = ok => ok ? pill('Verified', 'green', 'check') : pill('Tampered', 'red', 'x');
const statBox = (n, l, cls = '', color) => `<div class="${cls}"><span class="label">${l}</span><p class="n" ${color ? `style="color:${color}"` : ''}>${n}</p></div>`;

// mini SVG map of a boundary
// ---------- Real map (Google-style): street map or satellite with labels, zoom and drag,
// with the GPS boundary drawn on top
const TILE = {
  map: (z, x, y) => `https://${'abcd'[(x + y) % 4]}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}@2x.png`,
  sat: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
  roads: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${y}/${x}`,
  places: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`
};
const TILE_CREDIT = { sat: 'Imagery © Esri, Maxar, Earthstar Geographics · Labels © Esri', map: '© OpenStreetMap contributors © CARTO' };
VS.mapLayer = () => { try { return localStorage.getItem('vs.mapLayer') === 'map' ? 'map' : 'sat'; } catch (e) { return 'sat'; } };
const merc = (lat, lng, z) => {
  const n = 256 * Math.pow(2, z), s = Math.sin(lat * Math.PI / 180);
  return [(lng + 180) / 360 * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
};
const unmerc = (x, y, z) => {
  const n = 256 * Math.pow(2, z);
  return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180];
};
VS._maps = {};
let mapSeq = 0;
const MW = 760, MH = 520;

// fits the view: the boundary if there is one, otherwise the village
function mapView(pts, opts) {
  let cLat, cLng, z;
  if (pts.length) {
    const lats = pts.map(p => p[0]), lngs = pts.map(p => p[1]);
    cLat = (Math.min(...lats) + Math.max(...lats)) / 2; cLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
    z = 19;
    while (z > 14) {
      const a = merc(Math.max(...lats), Math.min(...lngs), z), b = merc(Math.min(...lats), Math.max(...lngs), z);
      if (b[0] - a[0] <= MW - 420 && b[1] - a[1] <= MH - 300) break;
      z--;
    }
    if (pts.length < 3) z = Math.min(z, 18);
  } else { [cLat, cLng] = opts.center || [11.4833, 76.6560]; z = 16; }
  return { cLat, cLng, z: Math.min(z, 18) };
}

function mapSvg(pts, opts, view, layer, mid) {
  const { cLat, cLng, z } = view;
  const [cx, cy] = merc(cLat, cLng, z);
  const ox = cx - MW / 2, oy = cy - MH / 2;
  const tile = (fn, cls) => {
    let out = '';
    for (let tx = Math.floor(ox / 256) - 1; tx <= Math.floor((ox + MW) / 256) + 1; tx++) {
      for (let ty = Math.floor(oy / 256) - 1; ty <= Math.floor((oy + MH) / 256) + 1; ty++) {
        if (ty < 0 || ty >= Math.pow(2, z)) continue;
        out += `<image class="${cls}" data-z="${z}" data-x="${tx}" data-y="${ty}" href="${fn(z, tx, ty)}" x="${(tx * 256 - ox).toFixed(1)}" y="${(ty * 256 - oy).toFixed(1)}" width="256.6" height="256.6" preserveAspectRatio="none"/>`;
      }
    }
    return out;
  };
  let body = `<rect width="${MW}" height="${MH}" fill="${layer === 'sat' ? '#3B4A36' : '#F1EEE8'}"/>
    <g class="rtiles">${tile(TILE[layer], 'rt')}</g>
    <g class="rlabels" ${layer === 'sat' ? '' : 'style="display:none"'}>${layer === 'sat' ? tile(TILE.roads, 'rl') + tile(TILE.places, 'rl') : ''}</g>`;
  if (pts.length) {
    const xy = pts.map(([la, ln]) => { const [x, y] = merc(la, ln, z); return [+(x - ox).toFixed(1), +(y - oy).toFixed(1)]; });
    const poly = xy.map(p => p.join(',')).join(' ');
    const closed = opts.closed !== false && pts.length >= 3;
    body += closed
      ? `<polygon points="${poly}" fill="#F2C46D" fill-opacity=".25" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round" stroke-opacity=".9"/><polygon points="${poly}" fill="none" stroke="#E8833A" stroke-width="3.5" stroke-linejoin="round"/>`
      : `<polyline points="${poly}" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" stroke-opacity=".9"/><polyline points="${poly}" fill="none" stroke="#E8833A" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    body += xy.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#FFFFFF" stroke="#B4471F" stroke-width="2"/>`).join('');
    const [lx, ly] = xy[xy.length - 1];
    if (opts.live) body += `<circle cx="${lx}" cy="${ly}" r="22" fill="#1A73E8" fill-opacity=".2"/><circle cx="${lx}" cy="${ly}" r="9" fill="#1A73E8" stroke="#FFFFFF" stroke-width="3"/>`;
    if (closed && opts.acres) {
      const mx = xy.reduce((s, p) => s + p[0], 0) / xy.length, my = xy.reduce((s, p) => s + p[1], 0) / xy.length;
      body += `<g transform="translate(${mx.toFixed(1)},${my.toFixed(1)})"><rect x="-62" y="-20" width="124" height="40" rx="20" fill="#16301F" fill-opacity=".88"/><text y="7" text-anchor="middle" font-family="Inter, sans-serif" font-size="18" font-weight="700" fill="#FBF7EE">${opts.acres} acres</text></g>`;
    }
  } else if (!opts.quiet) {
    // a red pin on the village, like a map search result
    body += `<g transform="translate(${MW / 2},${MH / 2})"><path d="M0 0C-4 -10 -14 -16 -14 -28A14 14 0 1 1 14 -28C14 -16 4 -10 0 0Z" fill="#EA4335" stroke="#B3261E" stroke-width="1.5"/><circle cy="-28" r="5" fill="#7A1A14"/></g>
      <g transform="translate(${MW / 2},${MH / 2 + 34})"><rect x="-190" y="-18" width="380" height="36" rx="18" fill="#16301F" fill-opacity=".86"/><text y="5" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" fill="#FBF7EE">Walk the edge of the field to draw the boundary</text></g>`;
  }
  return `<svg class="rmap" data-mid="${mid}" data-layer="${layer}" viewBox="0 0 ${MW} ${MH}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Map of the land boundary">${body}</svg>`;
}

function boundarySVG(points, opts = {}) {
  const pts = points || [];
  const layer = opts.layer || VS.mapLayer();
  const mid = 'm' + (++mapSeq);
  const view = mapView(pts, opts);
  VS._maps[mid] = { pts, opts, view, layer };
  const mpp = 156543.03392 * Math.cos(view.cLat * Math.PI / 180) / Math.pow(2, view.z);
  return `<div class="map-offline" hidden>${icon('globe', '#6B6250', 18, 2)}Map needs an internet connection. The boundary is still saved.</div>
    ${mapSvg(pts, opts, view, layer, mid)}
    <div class="map-layers" role="group" aria-label="Map type"><button type="button" data-maplayer="map" class="${layer === 'map' ? 'on' : ''}">Map</button><button type="button" data-maplayer="sat" class="${layer === 'sat' ? 'on' : ''}">Satellite</button></div>
    <div class="map-zoom" role="group" aria-label="Zoom"><button type="button" data-mapzoom="1" aria-label="Zoom in">+</button><button type="button" data-mapzoom="-1" aria-label="Zoom out">−</button>${pts.length ? `<button type="button" data-mapfit aria-label="Show the whole boundary">${icon('land', '#3C4043', 16, 2)}</button>` : ''}</div>
    <div class="map-scale" data-mpp="${mpp.toFixed(4)}"><i></i><b></b></div>
    <div class="map-north" aria-hidden="true"><svg viewBox="-20 -20 40 40" width="38" height="38"><path d="M0 -13L6 4L0 0L-6 4Z" fill="#B4471F"/><text y="15" text-anchor="middle" font-family="Inter, sans-serif" font-size="9" font-weight="700" fill="#1B1A15">N</text></svg></div>
    <span class="map-credit">${TILE_CREDIT[layer]}</span>`;
}

// redraws one map after zoom, drag or a change of map type
function redrawMap(box, change) {
  const svg = box.querySelector('svg.rmap'); if (!svg) return;
  const m = VS._maps[svg.dataset.mid]; if (!m) return;
  Object.assign(m, change);
  if (m.view.z > 19) m.view.z = 19;
  if (m.view.z < 3) m.view.z = 3;
  svg.outerHTML = mapSvg(m.pts, m.opts, m.view, m.layer, svg.dataset.mid);
  const sc = box.querySelector('.map-scale');
  if (sc) { sc.dataset.mpp = (156543.03392 * Math.cos(m.view.cLat * Math.PI / 180) / Math.pow(2, m.view.z)).toFixed(4); delete sc.dataset.done; fitMapScale(sc); }
  const cr = box.querySelector('.map-credit'); if (cr) cr.textContent = TILE_CREDIT[m.layer];
  box.querySelectorAll('[data-maplayer]').forEach(x => x.classList.toggle('on', x.dataset.maplayer === m.layer));
}
document.addEventListener('click', e => {
  const box = e.target.closest('.map'); if (!box) return;
  const svg = box.querySelector('svg.rmap'); const m = svg && VS._maps[svg.dataset.mid]; if (!m) return;
  const lb = e.target.closest('[data-maplayer]'), zb = e.target.closest('[data-mapzoom]'), fb = e.target.closest('[data-mapfit]');
  if (lb) { try { localStorage.setItem('vs.mapLayer', lb.dataset.maplayer); } catch (x) { /* ignore */ } redrawMap(box, { layer: lb.dataset.maplayer }); }
  if (zb) redrawMap(box, { view: Object.assign({}, m.view, { z: m.view.z + Number(zb.dataset.mapzoom) }) });
  if (fb) redrawMap(box, { view: mapView(m.pts, m.opts) });
});
// drag to move the map
document.addEventListener('pointerdown', e => {
  const svg = e.target.closest && e.target.closest('svg.rmap'); if (!svg) return;
  const box = svg.closest('.map'), m = VS._maps[svg.dataset.mid]; if (!m) return;
  const r = box.getBoundingClientRect(), k = Math.max(r.width / MW, r.height / MH);
  const sx = e.clientX, sy = e.clientY;
  let dx = 0, dy = 0;
  svg.setPointerCapture && svg.setPointerCapture(e.pointerId);
  box.classList.add('dragging');
  const move = ev => { dx = ev.clientX - sx; dy = ev.clientY - sy; svg.style.transform = `translate(${dx}px, ${dy}px)`; };
  const up = () => {
    svg.removeEventListener('pointermove', move); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up);
    box.classList.remove('dragging');
    if (Math.abs(dx) + Math.abs(dy) < 4) { svg.style.transform = ''; return; }
    const [cx, cy] = merc(m.view.cLat, m.view.cLng, m.view.z);
    const [lat, lng] = unmerc(cx - dx / k, cy - dy / k, m.view.z);
    redrawMap(box, { view: Object.assign({}, m.view, { cLat: lat, cLng: lng }) });
  };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
});
// if map tiles fail to load (no internet), say so instead of showing a blank box
document.addEventListener('error', e => {
  if (!(e.target instanceof SVGImageElement) || !e.target.classList.contains('rt')) return;
  const box = e.target.closest('.map'); const n = box && box.querySelector('.map-offline'); if (n) n.hidden = false;
}, true);
// size the scale bar to what is actually visible (the map image is cropped to fit its box)
function fitMapScale(el) {
  const box = el.closest('.map'), svg = box && box.querySelector('svg.rmap'); if (!svg) return;
  const r = box.getBoundingClientRect(); if (!r.width) return;
  const k = Math.max(r.width / 760, r.height / 520);
  const mpp = +el.dataset.mpp / k;
  const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(m => m / mpp >= 60) || 1000;
  const w = (nice / mpp).toFixed(1) + 'px', label = nice + ' m';
  if (el.dataset.done === w) return; // already sized: never write twice (no loops)
  el.dataset.done = w;
  el.querySelector('i').style.width = w;
  el.querySelector('b').textContent = label;
}
// size any new scale bar once, after the map is on screen
new MutationObserver(muts => {
  if (!muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.classList.contains('map-scale') || n.querySelector && n.querySelector('.map-scale'))))) return;
  requestAnimationFrame(() => document.querySelectorAll('.map-scale').forEach(fitMapScale));
}).observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener('resize', () => document.querySelectorAll('.map-scale').forEach(fitMapScale));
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

// ---------------- One claim, in full: for the FRC member (and other officers)
const OFF_KIND = { claim: 'Claim call', witness: 'Witness call', callback: 'Update call', status: 'Status call', scheme: 'Schemes', price: 'Prices', health: 'Health', complaint: 'Complaint', emergency: 'Emergency', unknown: 'Call' };
function officerCallModal(cl, docNo) {
  modal(`<div class="between"><h2 class="h" style="margin:0">${esc(cl.summary || 'Call')}</h2><button class="btn ghost sm" data-close>Close</button></div>
    <p class="small muted" style="margin:4px 0 10px">${fmt.dt(cl.at)} · ${fmt.dur(cl.durationSec)} · ${fmt.phone(cl.phone)}${cl.language && cl.language !== 'en' ? ' · ' + ({ ta: 'Tamil', hi: 'Hindi', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam' }[cl.language] || cl.language) : ''}${docNo ? ' · sealed as ' + esc(docNo) : ''}</p>
    <div class="msgs" style="max-height:62vh">${(cl.transcript || []).map(x => x.who === 'ai' ? `<div class="msg-ai"><span class="b">AI</span><span class="x">${esc(x.text)}</span></div>` : x.who === 'caller' ? `<div class="msg-me">${esc(x.text)}</div>` : `<div class="ev ${x.type || ''}">${esc(x.text)}</div>`).join('')}</div>`);
}

VS.route('/case/:id', async (app, params, id) => {
  const u = VS.state.user;
  const back = u.role === 'frc' ? ['#/frc', 'Village claims'] : u.role === 'field' ? ['#/field', 'Field visits'] : u.role === 'admin' ? ['#/admin', 'Admin'] : ['#/committee', 'Review queue'];
  app.innerHTML = VS.officerShell(back[1], '<p class="muted">Loading…</p>');
  const rec = await api('GET', '/api/claims/' + encodeURIComponent(id) + '/record');
  const c = rec.claim, f = c.form, nb = f.neighbours || {};
  const need = Math.max(0, 2 - c.witnesses.length);
  const STATE = { done: ['Done', 'green'], current: ['Now', 'terra'], upcoming: ['Coming up', 'forest'], rejected: ['Not accepted', 'red'] };
  const isField = u.role === 'field' && c.status === 'active' && c.stage === 3;
  const fvSched = c.fieldVisit.status === 'scheduled';
  const statusPill = isField ? (fvSched ? ['Visit ' + fmt.short(c.fieldVisit.date), 'terra'] : ['Needs a visit date', 'terra']) : c.status === 'titled' ? ['Title approved', 'green'] : c.status === 'rejected' ? ['Not accepted', 'red'] : !rec.sealOk ? ['Record changed', 'red'] : c.stage === 1 ? [c.frcReturn ? 'Sent back to family' : 'Needs your review', 'terra'] : c.stage === 2 && c.witnesses.some(w => !w.frc) ? ['Check witnesses', 'terra'] : c.stage === 2 ? [`Needs ${need} witness${need === 1 ? '' : 'es'}`, 'terra'] : c.stage === 4 ? (c.gsMeeting && c.gsMeeting.status === 'scheduled' ? ['Gram Sabha ' + fmt.short(c.gsMeeting.date), 'terra'] : ['Gram Sabha date needed', 'terra']) : ['In progress', 'forest'];
  const isFrc = u.role === 'frc' && c.status === 'active';
  const okW = c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length;
  const waitW = c.witnesses.filter(w => !w.frc).length;
  const offNext = s => {
    if (s.state !== 'current') return s.next && s.state !== 'upcoming' ? s.next : '';
    if (s.index === 1) return c.frcReturn ? `You sent it back: "${c.frcReturn.note}". When the family has corrected it, accept the claim below.` : 'Check the claim form below. If it is right, accept it: the family is called and asked to bring two witnesses. If something is wrong, send it back with what to correct.';
    if (s.index === 2 && waitW) return `${waitW} witness statement${waitW > 1 ? 's are' : ' is'} waiting for you. Compare the answers with the claim and confirm or reject each one below. When 2 are confirmed, this step is done.`;
    if (s.index === 2) return `${Math.max(0, 2 - okW)} more confirmed witness${2 - okW === 1 ? '' : 'es'} needed. Elders call ${VS.state.config.tollFree} and say "witness for ${c.id.slice(3)}". You can remind the family: they get a call.`;
    if (s.index === 3 && isField) return fvSched ? `The visit is fixed for ${fmt.dt(c.fieldVisit.date)}. On the day, open the field visit to walk the boundary with GPS, take photos and check both witnesses in person.` : 'Pick a date and time for the visit below. The family is called straight away with the date, and the neighbours are told too.';
    if (s.index === 3) return c.fieldVisit.status === 'scheduled' ? `Field visit on ${fmt.dt(c.fieldVisit.date)} with ${c.fieldVisit.officer}. Please be there with the family.` : 'The field officer will fix a date to walk the land with the family.';
    if (s.index === 4) {
      const m = c.gsMeeting;
      if (m && m.status === 'scheduled') return `On the agenda of the ${m.village} Gram Sabha on ${fmt.dt(m.date)}, at ${m.place}.${u.role === 'frc' ? ' On the day, open the meeting to record who came and the vote.' : ''}`;
      if (m && m.status === 'adjourned') return u.role === 'frc' ? `The Gram Sabha on ${fmt.date(m.date)} was adjourned for lack of quorum. Fix a new date with the Gram Panchayat secretary.` : 'The last Gram Sabha was adjourned. The FRC member is fixing a new date.';
      return u.role === 'frc' ? 'Fix the Gram Sabha date with the Gram Panchayat secretary and put this claim on the agenda. The family and the witnesses are told straight away.' : 'The FRC member is fixing the Gram Sabha date with the Gram Panchayat.';
    }
    return 'With the committee. The family is called as soon as they decide.';
  };
  let sel = params.step != null ? Math.max(0, Math.min(7, +params.step)) : Math.min(c.stage, 7);
  const docName = `${rec.caseNo}-v${rec.version}_Vana-Saakshi-case-record`;
  const docHtml = VS.caseDocument(rec, c);
  const formEntry = c.seal.entries.find(e => e.type === 'form');

  const stepHtml = i => {
    const s = rec.steps[i];
    const calls = s.calls.map(cid => rec.calls.find(x => x.id === cid)).filter(Boolean);
    const seals = s.seals.map(b => rec.seals.find(x => x.block === b)).filter(Boolean);
    const next = offNext(s);
    return `<div class="between"><span class="label">Step ${i + 1} of 8</span><span class="spill ${STATE[s.state][1]}"><i></i>${STATE[s.state][0]}</span></div>
      <h2 class="sp-t">${esc(s.name)}</h2>
      ${s.at ? `<p class="sp-when">${icon('cal', '#8A7F68', 14, 2)}${s.state === 'current' ? 'Since ' : ''}${fmt.dt(s.at)}${s.by ? ' · ' + esc(s.by) : ''}</p>` : ''}
      <p class="sp-sum">${esc(s.summary)}</p>
      ${s.points.length ? `<ul class="sp-points">${s.points.map(x => `<li>${icon('check', '#1E7A46', 15, 2.2)}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
      ${i === 3 && (c.fieldVisit.photos || []).filter(Boolean).length ? `<h3 class="cd-h">Photos from the visit</h3><div class="fv-photos">${c.fieldVisit.photos.filter(Boolean).map((u, k) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="Open photo ${k + 1}"><img src="${esc(u)}" alt="Field visit photo ${k + 1}" loading="lazy"></a>`).join('')}</div>` : ''}
      ${calls.length ? `<h3 class="cd-h">Calls in this step</h3><div class="sp-calls">${calls.map(cl => `<button class="sp-call" data-call="${cl.id}">
          ${ico(cl.direction === 'out' ? 'out' : cl.kind === 'witness' ? 'users' : 'in', cl.direction === 'out' ? 'terracotta' : 'forest', 18)}
          <span class="sp-call-m"><b>${esc(cl.summary)}</b><span>${fmt.dt(cl.at)} · ${fmt.dur(cl.durationSec)} · ${esc(OFF_KIND[cl.kind] || 'Call')}${cl.docNo ? ' · ' + cl.docNo : ''}</span></span>
          <span class="sp-call-go">Read call ${icon('arrow', '#1E3B2C', 15, 2)}</span></button>`).join('')}</div>` : ''}
      ${seals.length && ['sdlc', 'dlc', 'admin'].includes(u.role) ? `<h3 class="cd-h">Sealed in this step</h3><div class="sp-seals">${seals.map(x => `<div>${icon('lock', '#1E7A46', 15, 2)}<span><b>${esc(x.name)}</b><span class="mono">Block #${x.block} · ${x.contentHash.slice(0, 10)}…${x.contentHash.slice(-6)}</span></span>${pill('Sealed', 'green', 'check')}</div>`).join('')}</div>` : ''}
      ${next && !(s.state === 'current' && ['frc', 'field'].includes(u.role)) ? `<div class="sp-next">${icon('arrow', '#B4471F', 16, 2)}<span><b>${s.state === 'current' ? 'What to do now' : 'Next'}</b>${esc(next)}</span></div>` : ''}
      ${i === 4 && s.state === 'current' && c.status === 'active' && u.role === 'frc' ? (c.gsMeeting && c.gsMeeting.status === 'scheduled'
        ? `<div class="sp-act"><span class="sp-act-ic">${icon('vote', '#1E3B2C', 20, 2)}</span><span class="sp-act-t"><b>Gram Sabha on ${esc(fmt.dt(c.gsMeeting.date))}</b><span>${esc(c.gsMeeting.place)} · secretary ${esc(c.gsMeeting.secretary)} · quorum ${Math.ceil(c.gsMeeting.adults / 2)} of ${c.gsMeeting.adults}</span></span><a class="btn primary" href="#/gramsabha/${c.gsMeeting.id}">${icon('vote', '#FBF7EE', 16, 2)}Open Gram Sabha</a></div>`
        : `<div class="sp-act"><span class="sp-act-ic">${icon('cal', '#B4471F', 20, 2)}</span><span class="sp-act-t"><b>Gram Sabha date not fixed</b><span>Agree it with the Gram Panchayat secretary. ${esc(f.name)} and the witnesses are told straight away.</span></span><a class="btn accent" href="#/gramsabha/new?c=${c.id}">${icon('cal', '#FBF7EE', 16, 2)}Fix Gram Sabha date</a></div>`) : ''}
      <div class="sp-nav">
        ${i > 0 ? `<button class="btn ghost sm" data-go="${i - 1}">${icon('back', '#1E3B2C', 14, 2)}${esc(rec.steps[i - 1].name)}</button>` : '<span></span>'}
        ${i < 7 ? `<button class="btn ghost sm" data-go="${i + 1}">${esc(rec.steps[i + 1].name)}${icon('arrow', '#1E3B2C', 14, 2)}</button>` : ''}
      </div>`;
  };

  const progress = rec.steps.map(s => `<li><button class="ps ${s.state} ${s.index === sel ? 'sel' : ''}" data-step="${s.index}" aria-pressed="${s.index === sel}">
      <span class="ps-dot">${s.state === 'done' ? icon('check', '#FBF7EE', 13, 3) : s.state === 'rejected' ? icon('x', '#fff', 12, 3) : s.index + 1}</span>
      <span class="ps-t"><b>${esc(s.name)}</b><span>${s.at ? fmt.date(s.at) : 'Coming up'}${s.calls.length ? ` · ${s.calls.length} call${s.calls.length > 1 ? 's' : ''}` : ''}</span></span>
      ${icon('arrow', s.index === sel ? '#B4471F' : '#B9AE96', 15, 2)}</button></li>`).join('');

  const CLAIM_SAYS = { years: ['Years farmed', f.years + ' years'], crops: ['Crops', (f.crops || []).join(', ')], north: ['North side', nb.north], east: ['East side', nb.east], south: ['South side', nb.south], west: ['West side', nb.west] };
  const witnessHtml = c.witnesses.length ? c.witnesses.map(w => `<div class="ow">
      <div class="ow-head"><span class="ow-who"><b>${esc(w.name)}${w.age ? ', ' + esc(w.age) : ''}</b><span>${esc(w.relation || 'Elder')}</span><span>${esc(w.village || f.village)} · ${fmt.phone(w.phone)} · ${fmt.dt(w.at)}</span></span>
        <span class="ow-pills">${pill(w.score + ' of ' + w.total + ' match', w.score === w.total ? 'green' : w.score >= w.total - 1 ? 'amber' : 'red')}${w.inPerson === 'confirmed' ? pill('Confirmed in person', 'green', 'check') : ''}</span></div>
      ${(w.flags || []).length ? `<div class="ow-flag">${icon('flag', '#8A5A12', 15, 2)}${w.flags.map(esc).join(' · ')}</div>` : ''}
      <table class="ow-t"><thead><tr><th>Question</th><th>${esc(w.name)} said</th><th>Claim form says</th><th></th></tr></thead><tbody>${(w.answers || []).map(a => `<tr class="${a.match ? '' : 'diff'}"><td>${esc((CLAIM_SAYS[a.key] || [a.q])[0])}</td><td>"${esc(a.said)}"</td><td>${esc((CLAIM_SAYS[a.key] || ['', '—'])[1])}</td><td>${a.match ? `<span class="ok">${icon('check', '#1E7A46', 14, 2.4)}Matches</span>` : `<span class="no">${icon('x', '#B42318', 14, 2.4)}Differs</span>`}</td></tr>`).join('')}</tbody></table>
      ${w.frc ? `<div class="ow-dec ${w.frc.decision}">${icon(w.frc.decision === 'accepted' ? 'check' : 'x', w.frc.decision === 'accepted' ? '#1E7A46' : '#B42318', 16, 2.4)}<span><b>${w.frc.decision === 'accepted' ? 'Confirmed' : 'Not accepted'} by ${esc(w.frc.by)}</b> · ${fmt.dt(w.frc.at)}${w.frc.note ? ' · "' + esc(w.frc.note) + '"' : ''}</span>${icon('lock', '#8A7F68', 14, 2)}</div>`
        : isFrc && c.stage === 2 ? `<div class="ow-act"><span>Your decision on this statement</span><button class="btn ghost sm" data-wrej="${w.id}">${icon('x', '#B42318', 14, 2.4)}Reject</button><button class="btn primary sm" data-wok="${w.id}">${icon('check', '#FBF7EE', 14, 2.4)}Confirm witness</button></div>`
        : `<div class="ow-dec wait">${icon('clock', '#8A5A12', 15, 2)}<span>Waiting for the FRC member to check</span></div>`}
    </div>`).join('')
    : `<div class="wit-empty">${[0, 1].map(k => `<div><span class="wit-slot">${icon('users', '#B9AE96', 20, 2)}</span><span><b>Witness ${k + 1}</b><span>${c.stage < 2 ? 'After you accept the claim' : 'No elder has called yet'}</span></span></div>`).join('')}</div>`;

  const acts = [
    c.status === 'active' && c.stage === 2 && u.role === 'frc' && c.witnesses.filter(w => !(w.frc && w.frc.decision === 'rejected')).length < 2 ? `<button class="btn ghost" id="remind">${icon('out', '#1E3B2C', 16, 2)}Remind family</button>` : '',
    c.gramSabha && c.gramSabha.meetingId && u.role !== 'field' ? `<a class="btn ghost" href="#/gramsabha/${c.gramSabha.meetingId}">${icon('vote', '#1E3B2C', 16, 2)}Gram Sabha record</a>` : '',
    ['sdlc', 'dlc'].includes(u.role) ? `<a class="btn ghost" href="#/review/${c.id}">${icon('shield', '#1E3B2C', 16, 2)}Review &amp; decide</a>` : '',
    isField && fvSched ? `<a class="btn accent" href="#/field/${c.id}">${icon('map', '#FBF7EE', 16, 2)}Start field visit</a>` : '',
    ['sdlc', 'dlc', 'admin'].includes(u.role) && `<button class="btn primary" id="opendoc">${icon('doc', '#FBF7EE', 16, 2)}Case record</button>`
  ].filter(Boolean).join('');

  app.innerHTML = VS.officerShell(back[1], `
    <a class="backlink" href="${back[0]}">${icon('back', '#1E3B2C', 16, 2)}${back[1]}</a>
    <header class="cp-head">
      <div style="min-width:0">${title(`Claim <em>${esc(c.id)}</em> <span class="spill ${statusPill[1]} big"><i></i>${esc(statusPill[0])}</span>`, `${esc(f.name)} · ${esc(f.village)}, ${esc(f.district)} · ${c.type === 'community' ? 'Community rights (Form B)' : c.type === 'cfr' ? 'Forest resource (Form C)' : 'Individual land (Form A)'} · filed ${c.filedVia === 'phone' ? 'by phone' : 'by FRC'} on ${fmt.date(c.createdAt)}`)}</div>
      <div class="cp-acts">${acts}</div>
    </header>
    <section class="card of-task" data-roles="frc field" aria-label="What to do now">
      <div class="of-task-l"><span class="label" style="color:var(--terra)">What to do now</span><p>${esc(c.status !== 'active' ? 'Nothing to do on this claim.' : offNext(rec.steps[Math.min(c.stage, 7)]) || 'Nothing for you right now. You will see this claim again when it needs you.')}</p></div>
      <div class="of-task-s">${u.role === 'field'
        ? `<div><b>${c.fieldVisit.status === 'scheduled' ? fmt.short(c.fieldVisit.date) + ', ' + fmt.time(c.fieldVisit.date) : 'Not fixed'}</b><span>Visit</span></div><div><b>${esc(f.village)}</b><span>Village</span></div><div><b>${okW}/2</b><span>Witnesses to re-check</span></div>`
        : c.stage === 4 && c.status === 'active' ? `<div><b>${c.gsMeeting && c.gsMeeting.status === 'scheduled' ? fmt.short(c.gsMeeting.date) + ', ' + fmt.time(c.gsMeeting.date) : 'Not fixed'}</b><span>Gram Sabha</span></div><div><b>${c.fieldVisit.areaAcres || '—'} ac</b><span>Land measured</span></div><div><b>${okW}/2</b><span>Witnesses confirmed</span></div>`
        : `<div><b>${c.status === 'titled' ? '8/8' : c.stage + 1 + '/8'}</b><span>${esc(c.stageName)}</span></div><div><b>${c.days}</b><span>Day${c.days === 1 ? '' : 's'} at this step</span></div><div><b>${okW}/2</b><span>Witnesses confirmed</span></div>`}</div>
    </section>
    <section class="card cp-sum" data-roles="sdlc dlc admin" aria-label="Case summary">
      <div class="cp-sum-l"><div class="between"><span class="label">Case summary</span><span class="ai-badge">${VS.botAvatar(16)}Prepared by Saathi AI</span></div><p class="cp-sum-p">${esc(rec.summary)}</p></div>
      <div class="cp-stats">
        <div><b>${c.status === 'titled' ? '8/8' : c.stage + 1 + '/8'}</b><span>${c.status === 'titled' ? 'Complete' : 'Step · ' + esc(c.stageName)}</span></div>
        <div><b>${c.days}</b><span>Day${c.days === 1 ? '' : 's'} at this step</span></div>
        <div><b>${c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').length}/2</b><span>Witnesses confirmed</span></div>
        <div><b>${rec.stats.calls}</b><span>Call${rec.stats.calls === 1 ? '' : 's'} on record</span></div>
        <div><b>${rec.stats.sealed}</b><span>Sealed records</span></div>
      </div>
    </section>
    <div class="cp-grid">
      <div class="cp-col a">
                <section class="card of-people" data-roles="field" aria-label="People at the visit">
          <span class="label">People at the visit</span>
          <div class="ofp">
            <div class="ofp-r"><span class="avatar" style="width:40px;height:40px;font-size:18px">${esc(f.name[0])}</span><span class="ofp-t"><b>${esc(f.name)}</b><span>Claimant · ${f.familySize} people</span></span><a class="ofp-call" href="tel:+91${c.claimantPhone}" aria-label="Call ${esc(f.name)}">${icon('phone', '#1E3B2C', 16, 2)}</a></div>
            ${rec.frcUser ? `<div class="ofp-r"><span class="avatar" style="width:40px;height:40px;font-size:18px;background:var(--terra)">${esc(rec.frcUser.name[0])}</span><span class="ofp-t"><b>${esc(rec.frcUser.name)}</b><span>FRC member · ${esc(f.village)}</span></span><a class="ofp-call" href="tel:+91${rec.frcUser.phone}" aria-label="Call ${esc(rec.frcUser.name)}">${icon('phone', '#1E3B2C', 16, 2)}</a></div>` : ''}
            ${c.witnesses.filter(w => w.frc && w.frc.decision === 'accepted').map(w => { const diff = (w.answers || []).filter(a => !a.match); return `<div class="ofp-r"><span class="avatar" style="width:40px;height:40px;font-size:18px;background:#5B6B4E">${esc(w.name[0])}</span><span class="ofp-t"><b>${esc(w.name)}${w.age ? ', ' + esc(w.age) : ''}</b><span>Witness · ${w.score}/${w.total} match${diff.length ? ' · ask again: ' + diff.map(a => ({ years: 'years', crops: 'crops', north: 'north side', east: 'east side', south: 'south side', west: 'west side' }[a.key] || a.key)).join(', ') : ''}</span></span><a class="ofp-call" href="tel:+91${w.phone}" aria-label="Call ${esc(w.name)}">${icon('phone', '#1E3B2C', 16, 2)}</a></div>`; }).join('')}
          </div>
        </section>
        <section class="card cp-prog" data-roles="frc sdlc dlc admin" aria-label="Progress">
          <div class="between"><span class="label">Progress</span><span class="small muted">Tap a step</span></div>
          <ol class="psteps">${progress}</ol>
        </section>
        <section class="card of-fam" data-roles="frc sdlc dlc admin" aria-label="The family">
          <span class="label">The family</span>
          <div class="pf-frc"><span class="avatar" style="width:48px;height:48px;font-size:22px">${esc(f.name[0])}</span><span><b>${esc(f.name)}</b><span>${f.spouse && f.spouse !== 'None' ? 'With ' + esc(f.spouse) + ' · ' : ''}${f.familySize} people</span></span></div>
          <div class="of-kv"><span>Phone</span><b>${fmt.phone(c.claimantPhone)}</b></div>
          <div class="of-kv"><span>Village</span><b>${esc(f.village)}</b></div>
          <div class="of-kv"><span>Registered</span><b>${rec.family && rec.family.createdBy === 'phone line' ? 'By phone call' : 'In the app'}</b></div>
          <a class="btn ghost" href="tel:+91${c.claimantPhone}" style="margin-top:6px">${icon('phone', '#1E3B2C', 16, 2)}Call ${esc(f.name)}</a>
        </section>
      </div>
      <div class="cp-col b">
        <section class="card cp-step" data-roles="frc sdlc dlc admin" id="stepbox" aria-live="polite">${stepHtml(sel)}</section>
        ${isField ? (() => {
          const d0 = fvSched ? new Date(c.fieldVisit.date) : (() => { const d = new Date(Date.now() + 864e5); d.setHours(10, 0, 0, 0); return d; })();
          const local = new Date(d0.getTime() - d0.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
          const people = [nb.north, nb.east, nb.south, nb.west].filter(x => x && !/forest|road|stream|river|footpath|estate/i.test(x));
          return `<section class="card frc-rev fv-panel" id="visitbox" aria-label="Field visit">
          <div class="between"><span class="label" style="color:var(--terra)">Your visit · step 4 of 8</span>${fvSched ? pill('Fixed · ' + fmt.dt(c.fieldVisit.date), 'green', 'check') : pill('Needs a date', 'terra', 'clock')}</div>
          <h2 class="sp-t" style="font-size:28px">${fvSched ? 'Visit is fixed' : 'Fix the visit date'}</h2>
          <div class="fv-grid">
            <div class="fv-left">
              <div class="field"><label for="vdt">Visit date and time</label><div class="input"><input id="vdt" type="datetime-local" value="${local}"></div></div>
              <div class="note small">When you save, Vana Saakshi <b>calls ${esc(f.name)} automatically</b> with the date, in Tamil, and sends an SMS. No papers are needed, just the family at the land.</div>
              <div class="frc-btns" style="justify-content:flex-start">${fvSched ? `<button class="btn ghost" id="vsave">${icon('cal', '#1E3B2C', 16, 2)}Change date &amp; call again</button><a class="btn accent" href="#/field/${c.id}">${icon('map', '#FBF7EE', 16, 2)}Start field visit</a>` : `<button class="btn accent" id="vsave">${icon('out', '#FBF7EE', 16, 2)}Fix date &amp; call the family</button>`}</div>
            </div>
          </div>
        </section>`; })() : ''}
        ${isFrc && c.stage === 1 ? `<section class="card frc-rev" aria-label="Your check">
          <div class="between"><span class="label" style="color:var(--terra)">Your check · step 2 of 8</span>${c.frcReturn ? pill('Sent back · ' + fmt.date(c.frcReturn.at), 'amber') : pill('Waiting for you', 'terra', 'clock')}</div>
          <h2 class="sp-t" style="font-size:28px">Is this claim right?</h2>
          <p class="small muted" style="margin:0 0 6px">Saathi checked these for you. Read the form below, then decide.</p>
          <ul class="frc-checks">${[
            ['All 10 questions answered and read back to the family', ['name', 'familySize', 'village', 'years'].every(k => f[k]) && (f.crops || []).length],
            [`Village is ${esc(f.village)}, in your area`, true],
            ['All four boundaries named', ['north', 'east', 'south', 'west'].every(k => nb[k])],
            [`On the land before 13 Dec 2005, the Forest Rights Act cut-off (${f.years} years)`, f.years >= new Date().getFullYear() - 2005],
            ['Form sealed and unchanged since filing', c.seal.ok]
          ].map(([l, ok]) => `<li class="${ok ? 'ok' : 'no'}">${icon(ok ? 'check' : 'x', ok ? '#1E7A46' : '#B42318', 15, 2.6)}<span>${l}</span></li>`).join('')}</ul>
          <div class="frc-btns"><button class="btn ghost" id="sendback">${icon('back', '#1E3B2C', 16, 2)}Send back for correction</button><button class="btn primary" id="accept">${icon('check', '#FBF7EE', 16, 2.4)}Accept claim</button></div>
          <p class="small muted" style="margin:0">Your decision is sealed in the ledger, and ${esc(f.name)} gets a call straight away.</p>
        </section>` : ''}
        <section class="card of-land" data-roles="field" aria-label="Land to walk">
          <div class="between"><span class="label">Land to walk</span><span class="small muted">From the sealed claim form</span></div>
          <div class="of-compass">
            <div class="n"><span>North</span><b>${esc(nb.north)}</b></div>
            <div class="w"><span>West</span><b>${esc(nb.west)}</b></div>
            <div class="mid">${icon('land', '#1E3B2C', 22, 2)}<b>${esc(f.name)}'s land</b><span>${esc(f.village)}</span></div>
            <div class="e"><span>East</span><b>${esc(nb.east)}</b></div>
            <div class="s"><span>South</span><b>${esc(nb.south)}</b></div>
          </div>
          <div class="grid-kv cp-kv">${kv('Years farmed', f.years + ' years')}${kv('Crops', esc((f.crops || []).join(', ')))}${kv('Village', esc(f.village + ', ' + f.district))}</div>
        </section>
        <section class="card cp-form" data-roles="frc sdlc dlc admin" aria-label="Claim form">
          <div class="between"><span class="label">Claim form · filled from the call</span>${c.seal.ok ? pill('Sealed · unchanged', 'green', 'check') : pill('Changed after sealing', 'red', 'x')}</div>
          <div class="grid-kv cp-kv">${[['Claimant', f.name], ['Husband / wife', f.spouse], ['Family', f.familySize + ' people'], ['Village', f.village + ', ' + f.district], ['Years farmed', f.years + ' years'], ['Crops', (f.crops || []).join(', ')], ['North', nb.north], ['East', nb.east], ['South', nb.south], ['West', nb.west]].map(([k, v]) => kv(k, esc(v))).join('')}</div>
          <div class="small muted" style="margin-top:12px">${icon('lock', '#6B6250', 14)} Seal ${formEntry ? formEntry.expected.slice(0, 6) + '…' + formEntry.expected.slice(-6) + ' · block #' + formEntry.index : ''}</div>
        </section>
        <section class="card cp-wit" data-roles="frc sdlc dlc admin" aria-label="Witness statements">
          <div class="between"><span class="label">Witness statements · ${okW} of 2 confirmed</span><span class="small muted">${c.stage < 2 ? 'Elders can call after you accept the claim' : 'Answers are compared with the claim form'}</span></div>
          ${witnessHtml}
        </section>
        ${c.fieldVisit.status !== 'none' ? `<section class="card" data-roles="frc sdlc dlc admin"><span class="label">Field visit</span><div class="grid-kv cp-kv">${c.fieldVisit.status === 'scheduled' ? kv('Date', fmt.dt(c.fieldVisit.date)) + kv('Officer', esc(c.fieldVisit.officer)) + kv('Status', 'Scheduled') : kv('Measured', c.fieldVisit.areaAcres + ' acres') + kv('Boundary points', c.fieldVisit.boundary.length) + kv('Photos', c.fieldVisit.photos.length) + kv('Officer', esc(c.fieldVisit.officer)) + kv('Done', fmt.date(c.fieldVisit.doneAt))}</div>${c.fieldVisit.report ? `<p class="small" style="margin:10px 0 0">${esc(c.fieldVisit.report)}</p>` : ''}</section>` : ''}
      </div>
      <div class="cp-col c" data-roles="sdlc dlc admin">
        <aside class="card cp-doc" aria-label="Case record">
          <div class="between"><span class="label">Case record</span>${rec.sealOk ? pill('Sealed · original', 'green', 'check') : pill('Changed after sealing', 'red', 'x')}</div>
          <button class="cd-thumb cp-thumb" id="preview" aria-label="Open the case record"><iframe tabindex="-1" title="Case record thumbnail" id="thumb"></iframe><span class="cd-thumb-h">${icon('eye', '#FBF7EE', 16, 2)}Preview</span></button>
          <div class="cp-ver">${icon('clock', '#1E3B2C', 15, 2)}<span><b>Version ${rec.version}</b> · updates by itself as the case moves</span></div>
          <div class="cd-ids">
            <div><span>Record no.</span><b class="mono">${esc(rec.caseNo)}</b></div>
            <div><span>Verification code</span><b class="mono">${esc(rec.code)}</b></div>
            <div class="full"><span>Ledger</span><b>${rec.stats.sealed} sealed records · chain ${rec.chainOk ? 'intact' : 'broken'}</b></div>
          </div>
          <div class="cd-acts"><button class="btn primary" id="dl">${icon('download', '#FBF7EE', 16, 2)}Download</button><button class="btn ghost" id="pdf">${icon('doc', '#1E3B2C', 16, 2)}Save as PDF</button></div>
          <a class="cd-check" href="#/check">${icon('shield', '#1E3B2C', 16, 2)}<span><b>Check a record</b><span>Is a copy original or changed?</span></span>${icon('arrow', '#1E3B2C', 16, 2)}</a>
        </aside>
      </div>
    </div>`);

  $$('[data-roles]', app).forEach(el => { if (!el.dataset.roles.split(' ').includes(u.role)) el.remove(); });
  const grid = $('.cp-grid', app); if (grid && !$('.cp-col.c', app)) grid.classList.add('two', 'r-' + u.role);
  const wire = () => {
    $$('[data-go]', app).forEach(b => b.onclick = () => pick(+b.dataset.go, true));
    $$('[data-call]', app).forEach(b => b.onclick = () => { const cl = (c.calls || []).find(x => x.id === b.dataset.call); const r = rec.calls.find(x => x.id === b.dataset.call); if (cl) officerCallModal(cl, r && r.docNo); });
  };
  const pick = (i, scroll) => {
    sel = i;
    if (!$('#stepbox', app)) return;
    $('#stepbox', app).innerHTML = stepHtml(i);
    $$('.ps', app).forEach(b => { const on = +b.dataset.step === i; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); b.querySelector('svg:last-child').setAttribute('stroke', on ? '#B4471F' : '#B9AE96'); });
    history.replaceState(null, '', `#/case/${c.id}?step=${i}`);
    wire();
    if (scroll && matchMedia('(max-width: 900px)').matches) $('#stepbox', app).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $$('.ps', app).forEach(b => b.onclick = () => pick(+b.dataset.step, true));
  wire();
  if ($('#thumb', app)) $('#thumb', app).srcdoc = docHtml;
  if ($('#preview', app)) $('#preview', app).onclick = () => VS.openDocument(docHtml, docName);
  if ($('#opendoc', app)) $('#opendoc', app).onclick = () => VS.openDocument(docHtml, docName);
  if ($('#dl', app)) $('#dl', app).onclick = () => { VS.downloadFile(docName + '.html', docHtml); toast('Case record downloaded.'); };
  if ($('#pdf', app)) $('#pdf', app).onclick = () => VS.printDocument(docHtml);
  const done = (msg) => { toast(msg); VS.render(); };
  const vs = $('#vsave', app);
  if (vs) vs.onclick = async () => {
    const v = $('#vdt', app).value;
    if (!v) return toast('Please pick a date and time', true);
    try { await api('POST', `/api/claims/${c.id}/visit`, { date: new Date(v).toISOString() }); done(`Visit ${fvSched ? 'moved' : 'fixed'} for ${fmt.dt(new Date(v).toISOString())}. ${f.name} is being called now.`); } catch (e) { toast(e.message, true); }
  };
  const ac = $('#accept', app);
  if (ac) ac.onclick = () => modal(`<h2 class="h" style="margin:0">Accept claim ${esc(c.id)}?</h2>
      <p class="small muted" style="margin:6px 0 12px">${esc(f.name)} will get a call: the claim is accepted, and two village elders should now call to give witness.</p>
      <div class="field"><label for="an">Note (optional)</label><textarea class="ta" id="an" placeholder="e.g. Form complete, boundaries match the village map"></textarea></div>
      <div class="frc-btns" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn primary" id="go">${icon('check', '#FBF7EE', 16, 2.4)}Accept and call the family</button></div>`, (m, close) => {
      $('#go', m).onclick = async () => { try { await api('POST', `/api/claims/${c.id}/frc-review`, { decision: 'accept', note: $('#an', m).value }); close(); done('Claim accepted. ' + f.name + ' is being called now.'); } catch (e) { toast(e.message, true); } };
    });
  const sb = $('#sendback', app);
  if (sb) sb.onclick = () => modal(`<h2 class="h" style="margin:0">Send ${esc(c.id)} back</h2>
      <p class="small muted" style="margin:6px 0 12px">${esc(f.name)} will hear this on a call. Say clearly what needs to be corrected.</p>
      <div class="field"><label for="rn">What needs to be corrected?</label><textarea class="ta" id="rn" placeholder="e.g. The east boundary is not clear. Please name the neighbour or landmark."></textarea></div>
      <div class="frc-btns" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn accent" id="go">Send back and call the family</button></div>`, (m, close) => {
      $('#go', m).onclick = async () => { try { await api('POST', `/api/claims/${c.id}/frc-review`, { decision: 'return', note: $('#rn', m).value }); close(); done('Sent back. ' + f.name + ' is being called with your note.'); } catch (e) { toast(e.message, true); } };
    });
  $$('[data-wok]', app).forEach(b => b.onclick = async () => {
    const w = c.witnesses.find(x => x.id === b.dataset.wok);
    try { const r = await api('POST', `/api/claims/${c.id}/witness/${w.id}/review`, { decision: 'accept' }); done(r.claim.stage === 3 ? `${w.name} confirmed. Witness step complete: ${f.name} is being called.` : `${w.name} confirmed · ${r.claim.witnesses.filter(x => x.frc && x.frc.decision === 'accepted').length} of 2`); } catch (e) { toast(e.message, true); }
  });
  $$('[data-wrej]', app).forEach(b => b.onclick = () => {
    const w = c.witnesses.find(x => x.id === b.dataset.wrej);
    modal(`<h2 class="h" style="margin:0">Reject ${esc(w.name)}'s statement?</h2>
      <p class="small muted" style="margin:6px 0 12px">${esc(f.name)} will be called and asked to bring another elder.</p>
      <div class="field"><label for="wr">Reason</label><textarea class="ta" id="wr" placeholder="e.g. The witness is a relative of the family"></textarea></div>
      <div class="frc-btns" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn accent" id="go">Reject statement</button></div>`, (m, close) => {
      $('#go', m).onclick = async () => { try { await api('POST', `/api/claims/${c.id}/witness/${w.id}/review`, { decision: 'reject', note: $('#wr', m).value }); close(); done(`${w.name}'s statement rejected. ${f.name} is being called.`); } catch (e) { toast(e.message, true); } };
    });
  });
  const rm = $('#remind', app); if (rm) rm.onclick = async () => { try { await api('POST', `/api/claims/${c.id}/remind`); toast('The family will get a call to remind them'); } catch (e) { toast(e.message, true); } };
}, { roles: ['frc', 'field', 'sdlc', 'dlc', 'admin'] });

// ---------------- FRC member
VS.route('/frc', async (app) => {
  app.innerHTML = VS.officerShell('Village claims', '<p class="muted">Loading…</p>');
  const [{ claims }, gsData] = await Promise.all([api('GET', '/api/claims'), api('GET', '/api/gramsabhas')]);
  const u = VS.state.user;
  const nextGs = gsData.meetings.filter(m => m.status === 'scheduled').sort((a, b) => a.date.localeCompare(b.date))[0];
  const weekAgo = Date.now() - 7 * 864e5;
  const fresh = claims.filter(c => new Date(c.createdAt).getTime() > weekAgo);
  const ready = claims.filter(c => c.stage === 4 && c.status === 'active');
  const sorted = claims.slice().sort((a, b) => (a.status !== 'active') - (b.status !== 'active') || a.stage - b.stage || b.createdAt.localeCompare(a.createdAt));
  const activity = [];
  claims.forEach(c => { if (c.frcReturn) activity.push({ at: c.frcReturn.at, text: `${c.id} sent back for correction` }); c.witnesses.filter(w => w.frc).forEach(w => activity.push({ at: w.frc.at, text: `You ${w.frc.decision === 'accepted' ? 'confirmed' : 'rejected'} witness ${w.name} for ${c.id}` })); });
  claims.forEach(c => {
    activity.push({ at: c.createdAt, text: `New claim ${c.id} (${c.name}) · ${c.filedVia === 'phone' ? 'by phone' : 'by FRC'}` });
  });
  const det = await Promise.all(claims.slice(0, 12).map(c => api('GET', '/api/claims/' + c.id).then(r => r.claim)));
  det.forEach(c => c.witnesses.forEach(w => activity.push({ at: w.at, text: `Witness ${w.name} for ${c.id} · ${w.score}/${w.total}` })));
  det.forEach(c => (c.frcChecks || []).filter(x => x.kind === 'claim').forEach(x => activity.push({ at: x.at, text: `You ${x.decision === 'accepted' ? 'accepted' : 'sent back'} claim ${c.id}` })));
  activity.sort((a, b) => b.at.localeCompare(a.at));
  app.innerHTML = VS.officerShell('Village claims', `
    <div class="between" style="align-items:flex-end">${title(`${esc(u.area)} village <em>claims</em>`, 'Forest Rights Committee · claims from the phone line arrive here automatically')}
      <a class="btn accent" href="#/phone?tab=family">${icon('phone', '#FBF7EE', 16)}File for a family</a></div>
    <div class="stats">${statBox(claims.filter(c => c.status === 'active' && ((c.stage === 1 && !c.frcReturn) || (c.stage === 2 && c.witnesses.some(w => !w.frc)))).length, 'Need your review', '', '#B4471F')}${statBox(claims.filter(c => c.stage === 2 && c.status === 'active').length, 'At witness step')}${statBox(claims.filter(c => c.stage === 3 && c.status === 'active').length, 'Field visits')}${statBox(ready.length, 'Ready for Gram Sabha')}</div>
    <div class="row">
      <div class="tablewrap" style="flex:3 1 640px;min-width:0"><table class="t"><thead><tr><th>CLAIM</th><th>FAMILY</th><th>FILED VIA</th><th>WITNESSES</th><th>STAGE</th><th></th></tr></thead><tbody>
        ${sorted.map(c => `<tr class="click ${new Date(c.createdAt).getTime() > Date.now() - 864e5 ? 'new' : ''}" data-id="${c.id}">
          <td class="mono"><b>${c.id}</b></td><td><span class="nm">${esc(c.name)}</span><span class="small muted" style="display:block">${c.familySize} people</span></td>
          <td>${c.filedVia === 'phone' ? pill('Phone call', 'forest', 'in') : pill('Filed by FRC', 'neutral', 'users')}</td>
          <td>${witnessPill(c)}</td><td>${stagePill(c)}</td>
          <td style="text-align:right">${c.status === 'active' && c.stage === 1 && !c.frcReturn ? `<button class="btn accent sm" data-open="${c.id}">Review</button>` : c.status === 'active' && c.stage === 2 && c.witnesses.some(w => !w.frc) ? `<button class="btn accent sm" data-open="${c.id}">Review</button>` : c.status === 'active' && c.stage === 2 ? `<button class="btn ghost sm" data-remind="${c.id}">Remind family</button>` : c.status === 'active' && c.stage === 4 ? (c.gsMeeting && c.gsMeeting.status === 'scheduled' ? `<a class="btn primary sm" href="#/gramsabha/${c.gsMeeting.id}">Gram Sabha</a>` : `<a class="btn accent sm" href="#/gramsabha/new?c=${c.id}">Fix date</a>`) : `<button class="btn ghost sm" data-open="${c.id}">Open</button>`}</td></tr>`).join('') || `<tr><td colspan="6" class="muted" style="padding:22px 14px">No claims yet. When a family calls the toll-free line, their claim appears here automatically.</td></tr>`}
      </tbody></table></div>
      <aside class="stack frc-aside" style="flex:1 1 280px;gap:18px">
        <div class="card dark stack gs-mini" style="gap:10px">
          <span class="label" style="color:#E9B98F">${nextGs ? 'Next Gram Sabha' : 'Gram Sabha'}</span>
          ${nextGs ? `<span class="serif" style="font-size:28px;line-height:1.1">${new Date(nextGs.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}, ${fmt.time(nextGs.date)}</span>
            <span class="small" style="color:#C9D5CC">${esc(nextGs.place)} · ${nextGs.agenda.length} claim${nextGs.agenda.length === 1 ? '' : 's'} on the agenda</span>
            <span class="small" style="color:#9FB5A6">Quorum: ${Math.ceil(nextGs.adults / 2)} of ${nextGs.adults} adults, one-third of them women</span>
            <a class="btn light" href="#/gramsabha/${nextGs.id}">${icon('vote', '#1E3B2C', 16, 2)}Open meeting</a>`
          : `<span class="serif" style="font-size:28px;line-height:1.1">Not fixed yet</span>
            <span class="small" style="color:#C9D5CC">${gsData.ready.length ? `${gsData.ready.length} claim${gsData.ready.length === 1 ? ' is' : 's are'} ready after the field visit` : 'Claims come here after the field visit'}</span>
            <span class="small" style="color:#9FB5A6">Fix the date with the Gram Panchayat secretary. Families and witnesses are told by call and SMS.</span>
            ${gsData.ready.length ? `<a class="btn light" href="#/gramsabha/new">${icon('cal', '#1E3B2C', 16, 2)}Fix Gram Sabha date</a>` : ''}`}
        </div>
        <div class="card"><span class="label">Latest activity</span>
          <ul class="list" style="margin-top:6px">${activity.slice(0, 6).map(a => `<li style="font-size:14px;align-items:flex-start;padding:9px 0"><span><span style="display:block">${esc(a.text)}</span><span class="small muted">${fmt.rel(a.at)}</span></span></li>`).join('') || '<li class="small muted" style="padding:9px 0">Nothing yet.</li>'}</ul></div>
      </aside>
    </div>`);
  $$('tr[data-id]', app).forEach(r => r.onclick = e => { if (e.target.closest('button, a')) return; VS.go('#/case/' + r.dataset.id); });
  $$('[data-open]', app).forEach(b => b.onclick = () => VS.go('#/case/' + b.dataset.open));
  $$('[data-remind]', app).forEach(b => b.onclick = async () => { try { await api('POST', `/api/claims/${b.dataset.remind}/remind`); toast('The family will get a call to remind them'); } catch (e) { toast(e.message, true); } });
}, { roles: ['frc'] });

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
        <td style="text-align:right"><a class="btn ${c.visit.status === 'scheduled' ? 'primary' : 'accent'} sm" href="${c.visit.status === 'scheduled' ? '#/field/' + c.id : '#/case/' + c.id}">${c.visit.status === 'scheduled' ? 'Start visit' : 'Fix date'}</a></td></tr>`).join('') : '<tr><td colspan="6" class="muted">No visits waiting. Claims appear here once two witnesses have called.</td></tr>'}
    </tbody></table></div>
    ${done.length ? `<h2 class="h">Recent reports</h2><div class="tablewrap"><table class="t"><tbody>${done.map(c => `<tr><td class="mono"><b>${c.id}</b></td><td><span class="nm">${esc(c.name)}</span></td><td>${esc(c.village)}</td><td>${c.visit.areaAcres} acres</td><td>${stagePill(c)}</td></tr>`).join('')}</tbody></table></div>` : ''}`);
  $$('tr[data-go]', app).forEach(r => r.onclick = e => { if (!e.target.closest('a')) VS.go('#/case/' + r.dataset.go); });
}, { roles: ['field'] });

const VILLAGE_GPS = { Sholur: [11.4833, 76.6560], Kotagiri: [11.4216, 76.8613], Masinagudi: [11.5704, 76.6416] };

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
  if (c.fieldVisit.status !== 'scheduled') return VS.go('#/case/' + c.id);

  const draw = () => {
    const acres = areaAcres(st.points);
    app.innerHTML = VS.officerShell('My visits', `
      <a class="backlink" href="#/case/${c.id}">${icon('back', '#1E3B2C', 16, 2)}Claim ${esc(c.id)}</a>
      <div class="between" style="align-items:flex-end">${title(`Field visit · <em>${esc(c.id)} ${esc(c.form.name)}</em>`, `${fmt.dt(c.fieldVisit.date)} · ${esc(c.form.village)} · with the FRC member and family`)}${pill(st.watch ? 'GPS walk in progress' : st.demo ? 'Demo walk in progress' : 'Visit open', 'terra', 'clock')}</div>
      <div class="row" style="align-items:stretch">
        <section class="card" style="flex:3 1 520px;padding:0;overflow:hidden;display:flex;flex-direction:column">
          <div class="map" id="map">${boundarySVG(st.points, { live: Boolean(st.watch || st.demo), acres, closed: !(st.watch || st.demo), center: VILLAGE_GPS[c.form.village] })}
            <span class="gps"><span style="width:8px;height:8px;border-radius:4px;background:${st.acc !== null && st.acc < 10 ? '#1E7A46' : '#8A5A12'}"></span>${st.acc !== null ? 'GPS accurate to ' + Math.round(st.acc) + ' m' : st.demo ? 'Demo walk' : 'GPS ready'}</span></div>
          <div class="mapstats mapbar">
            <div class="ms"><span class="label">Points</span><p class="n">${st.points.length}</p></div>
            <div class="ms"><span class="label">Area</span><p class="n">${acres || '—'}${acres ? ' ac' : ''}</p></div>
            <div class="mact">
              ${st.watch || st.demo ? `<button class="btn primary" id="stop">${icon('stop', '#FBF7EE', 15)}Stop &amp; close boundary</button>`
              : `${st.points.length ? `<button class="btn ghost" id="clear">${icon('x', '#1E3B2C', 15, 2)}Clear</button>` : ''}<button class="btn ghost" id="demo">${icon('play', '#1E3B2C', 13, 2, '#1E3B2C')}Demo walk</button><button class="btn primary" id="gps">${icon('map', '#FBF7EE', 16)}Start GPS walk</button>`}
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
  const me = VS.state.user.role, myStage = me === 'sdlc' ? 5 : 6;
  const draw = () => {
    const queue = claims.filter(c => c.stage === myStage && c.status === 'active');
    const list = claims.filter(c => filter === 'all' || (filter === 'queue' && c.stage === myStage && c.status === 'active') || (filter === 'tampered' && !c.sealOk) || (filter === 'flags' && c.witnesses.some(w => w.flags.length)) || (filter === 'closed' && c.status !== 'active') || String(c.stage) === filter && c.status === 'active')
      .sort((a, b) => a.sealOk - b.sealOk || b.days - a.days);
    const avg = queue.length ? Math.round(queue.reduce((s, c) => s + c.days, 0) / queue.length) : 0;
    const tampered = claims.filter(c => !c.sealOk);
    const chips = [['queue', 'Review queue · ' + queue.length], ['all', 'All · ' + claims.length], ['tampered', 'Tampered · ' + tampered.length], ['flags', 'Witness flags'], ['3', 'Field visit'], ['4', 'Gram Sabha'], ['closed', 'Closed']];
    app.innerHTML = VS.officerShell('All claims', `
      <div class="between" style="align-items:flex-end">${title(me === 'sdlc' ? 'Sub-division <em>review</em>' : 'District <em>review</em>', (me === 'sdlc' ? 'Sub-Divisional Level Committee (SDLC) · Udhagamandalam · checks Gram Sabha resolutions and evidence' : 'District Level Committee (DLC) · Nilgiris · gives the final decision on each claim') + ' · seals are re-checked every time this page loads')}<span class="small muted">${fmt.dt(new Date().toISOString())}</span></div>
      <div class="stats">${statBox(queue.length, me === 'sdlc' ? 'Waiting for SDLC' : 'Waiting for DLC')}${statBox(avg + ' days', 'Average wait')}${statBox(`${claims.length - tampered.length} / ${claims.length}`, 'Seals verified', '', '#1E7A46')}${statBox(tampered.length, 'Tampering alerts', tampered.length ? 'alert' : '', tampered.length ? '#B42318' : null)}</div>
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
}, { roles: ['sdlc', 'dlc'] });

VS.route('/review/:id', async (app, params, id) => {
  app.innerHTML = VS.officerShell('All claims', '<p class="muted">Loading…</p>');
  const { claim: c } = await api('GET', '/api/claims/' + id);
  const f = c.form, nb = f.neighbours || {};
  const changes = c.seal.entries.filter(e => !e.ok).flatMap(e => e.changes);
  const changed = k => changes.find(x => x.field === 'form.' + k);
  const formKV = (label, key, v) => { const ch = changed(key); return kv(label, ch ? `<s style="color:#6B6250">${esc(ch.sealed)}</s> → <span style="color:#B42318">${esc(ch.now)}</span>` : esc(v), Boolean(ch)); };
  const myRole = VS.state.user.role;
  const canDecide = c.status === 'active' && ((myRole === 'sdlc' && c.stage === 5) || (myRole === 'dlc' && c.stage === 6));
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
      <section class="card"><div class="between"><span class="label">Gram Sabha resolution</span>${gs ? pill(gs.decision === 'approved' ? 'Approved' : 'Not approved', gs.decision === 'approved' ? 'green' : 'red', gs.decision === 'approved' ? 'check' : 'x') : ''}</div>
        ${gs ? `${kv('Meeting', esc(fmt.dt(gs.date)) + (gs.place ? ' · ' + esc(gs.place) : ''))}${kv('Present', `${gs.present}${gs.adults ? ' of ' + gs.adults : ''} adults · ${gs.women} women`)}${gs.votesFor != null ? kv('Vote', `${gs.votesFor} for · ${gs.votesAgainst} against`) : ''}${gs.claimantPresent != null ? kv('Claimant present', gs.claimantPresent ? 'Yes' : 'No') : ''}${gs.resolutionNo ? kv('Resolution', `<span class="mono">${esc(gs.resolutionNo)}</span>`) : ''}${gs.reason ? kv('Reason', esc(gs.reason)) : ''}
          ${gs.meetingId ? `<a class="btn ghost sm" style="margin-top:10px" href="#/gramsabha/${gs.meetingId}">${icon('doc', '#1E3B2C', 14, 2)}Open meeting record</a>` : ''}` : '<p class="small muted">The Gram Sabha has not voted on this claim yet.</p>'}</section>
      <section class="card" style="padding:0;overflow:hidden"><div style="padding:18px 20px 8px"><span class="label">Field report${c.fieldVisit.officer ? ' · ' + esc(c.fieldVisit.officer) : ''}</span></div>
        ${c.fieldVisit.status === 'done' ? `<div class="map" style="min-height:300px">${boundarySVG(c.fieldVisit.boundary, { acres: c.fieldVisit.areaAcres })}</div>
          <div style="padding:6px 20px 16px">${kv('Boundary walked', c.fieldVisit.areaAcres + ' acres · ' + c.fieldVisit.boundary.length + ' GPS points')}${kv('Photos', c.fieldVisit.photos.length + ' geo-tagged')}${c.fieldVisit.photos.length ? `<div class="fv-photos">${c.fieldVisit.photos.filter(Boolean).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="Open photo ${i + 1}"><img src="${esc(u)}" alt="Field visit photo ${i + 1}" loading="lazy"></a>`).join('')}</div>` : ''}${gs ? kv('Gram Sabha', `${gs.decision === 'approved' ? 'Approved' : 'Not approved'} ${fmt.date(gs.date)} · ${gs.present} present (${gs.women} women) · quorum met`) : ''}</div>`
        : `<p class="small muted" style="padding:0 20px 16px">${c.fieldVisit.status === 'scheduled' ? 'Visit fixed for ' + fmt.dt(c.fieldVisit.date) : 'No field visit yet.'}</p>`}</section>
    </div>
    <div class="row" style="align-items:stretch">
      <section class="card stack" style="flex:1 1 380px;gap:10px"><span class="label">Ledger chain (SHA-256)</span>
        ${c.chain.map(e => `<span style="display:flex;justify-content:space-between;gap:10px" class="mono ${e.claimId === c.id ? '' : 'muted'}"><span>#${e.index} · ${esc(e.claimId)} · ${esc(e.type)} · ${e.ok ? e.expected.slice(0, 6) + '…' + e.expected.slice(-4) : `expected ${e.expected.slice(0, 6)}… found ${e.found.slice(0, 6)}…`}</span><span style="color:${e.ok ? '#1E7A46' : '#B42318'}">${e.ok ? '✓' : '✗'}</span></span>`).join('')}
        <span class="small muted">Each record's hash is chained to the one before it, so no record can be changed quietly.</span></section>
      <section class="card stack" style="flex:1 1 440px;gap:12px"><span class="label">Decision${c.stage === 5 ? ' · Sub-Divisional Level Committee (SDLC)' : c.stage === 6 ? ' · District Level Committee (DLC)' : ''}</span>
        ${canDecide ? `<div style="display:flex;flex-wrap:wrap;gap:10px">
            ${c.seal.ok ? `<button class="btn primary" data-dec="approve">${icon('check', '#FBF7EE', 16)}${c.stage === 5 ? 'Pass to DLC' : 'Approve title'}</button>` : `<span class="btn" style="background:#D8CCB4;color:#6B6250;cursor:not-allowed">${icon('lock', '#6B6250', 15)}Approve · locked</span>`}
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
}, { roles: ['sdlc', 'dlc', 'admin'] });

// ---------------- Admin: creates officer accounts (no public officer sign-up)
VS.route('/admin', async (app) => {
  app.innerHTML = VS.officerShell('Officers', '<p class="muted">Loading…</p>');
  const { officers, families, claims } = await api('GET', '/api/admin/officers');
  const active = officers.filter(o => o.status === 'active');
  const roleName = { frc: 'FRC member', field: 'Field officer', sdlc: 'SDLC officer', dlc: 'DLC officer' };
  const roleTone = { frc: 'neutral', field: 'forest', sdlc: 'amber', dlc: 'terra' };
  let role = 'frc';
  app.innerHTML = VS.officerShell('Officers', `
    ${title('District <em>officers</em>', 'Officers can\'t register themselves. You create their accounts and give them their sign-in number.')}
    <div class="stats">${statBox(active.length, 'Active officers')}${statBox(active.filter(o => o.role === 'frc').length, 'FRC members')}${statBox(families, 'Families on the line')}${statBox(claims, 'Claims in district')}</div>
    <div class="row">
      <section class="card stack" style="flex:1 1 360px;max-width:460px" aria-label="Add an officer">
        <h2 class="h">Add an officer</h2>
        <form id="add" class="stack" novalidate>
          <div class="field"><span class="lbl">Officer type</span><div class="stack" style="gap:6px" role="radiogroup">
            ${[['frc', 'FRC member', 'Village Forest Rights Committee'], ['field', 'Field officer', 'Forest or revenue, does field visits'], ['sdlc', 'SDLC officer', 'Sub-Divisional Level Committee'], ['dlc', 'DLC officer', 'District Level Committee']].map(([k, n, d]) => `<button type="button" class="choice ${k === role ? 'on' : ''}" data-role="${k}" role="radio" aria-checked="${k === role}"><span class="dot"></span><span><b>${n}</b><span class="d">${d}</span></span></button>`).join('')}</div></div>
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
}, { roles: ['sdlc', 'dlc', 'admin'] });

// ---------------- Gram Sabha meetings
// The Gram Panchayat convenes the Gram Sabha (FRA Rules, rule 3(1)) and its secretary acts as the
// meeting's secretary. The FRC member fixes the date with them, puts ready claims on the agenda,
// and records attendance and the vote. Quorum: half of the adults, one-third of those present women;
// at least half of the claimants present; simple majority decides.
const GS_STATUS = { scheduled: ['Fixed', 'terra'], held: ['Held', 'green'], adjourned: ['Adjourned', 'amber'] };
const gsWhen = iso => new Date(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }) + ', ' + fmt.time(iso);
const isoDay = d => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

VS.route('/gramsabha', async (app) => {
  const u = VS.state.user;
  const shell = VS.officerShell.bind(null, u.role === 'frc' ? 'Gram Sabha' : 'Review queue');
  app.innerHTML = shell('<p class="muted">Loading…</p>');
  const { meetings, ready } = await api('GET', '/api/gramsabhas');
  const next = meetings.filter(m => m.status === 'scheduled').sort((a, b) => a.date.localeCompare(b.date))[0];
  const past = meetings.filter(m => m !== next);
  const claimRow = (c, extra = '') => `<a class="gs-claim" href="#/case/${c.id}"><span class="mono"><b>${esc(c.id)}</b></span><span class="gs-claim-m"><b>${esc(c.name)}</b><span>${c.areaAcres ? c.areaAcres + ' acres · ' : ''}${c.witnesses.length} witness${c.witnesses.length === 1 ? '' : 'es'} · ${c.familySize} people</span></span>${extra}${icon('arrow', '#B9AE96', 15, 2)}</a>`;
  app.innerHTML = shell(`
    <div class="between" style="align-items:flex-end">${title(`${esc(u.role === 'frc' ? u.area : 'Nilgiris')} <em>Gram Sabha</em>`, 'Convened by the Gram Panchayat · the FRC places the ready claims before the village and records the vote')}
      ${u.role === 'frc' && !next && ready.length ? `<a class="btn accent" href="#/gramsabha/new">${icon('cal', '#FBF7EE', 16, 2)}Fix Gram Sabha date</a>` : ''}</div>
    <div class="gs-grid">
      <section class="card gs-next ${next ? '' : 'empty'}">
        <span class="label">${next ? 'Next meeting' : 'No meeting fixed'}</span>
        ${next ? `<h2 class="gs-date">${esc(gsWhen(next.date))}</h2>
          <p class="gs-place">${icon('map', '#B4471F', 16, 2)}${esc(next.place)}</p>
          <div class="gs-facts"><div><b>${next.agenda.length}</b><span>Claim${next.agenda.length === 1 ? '' : 's'} on agenda</span></div><div><b>${Math.ceil(next.adults / 2)}</b><span>Must come (of ${next.adults})</span></div><div><b>⅓</b><span>Of them women</span></div></div>
          <div class="gs-next-a"><a class="btn primary" href="#/gramsabha/${next.id}">${icon('vote', '#FBF7EE', 16, 2)}Open meeting</a></div>`
        : `<p class="small muted" style="margin:6px 0 0">${u.role === 'frc' ? (ready.length ? 'Claims are ready. Talk to the Gram Panchayat secretary, agree a date and place, and fix it here. Every family and witness is told by call and SMS.' : 'Claims come here once the field visit is done.') : 'No Gram Sabha is fixed right now.'}</p>`}
      </section>
      ${u.role === 'frc' ? `<section class="card"><div class="between"><span class="label">Ready for the Gram Sabha</span>${pill(ready.length + ' claim' + (ready.length === 1 ? '' : 's'), ready.length ? 'terra' : 'neutral')}</div>
        ${ready.length ? `<div class="gs-claims">${ready.map(c => claimRow(c, next ? `<button class="btn ghost sm" data-add="${c.id}">Add to meeting</button>` : '')).join('')}</div>`
          : '<p class="small muted">Nothing waiting. Claims arrive here after the field officer submits the report.</p>'}</section>` : ''}
    </div>
    <section class="card"><span class="label">Meetings</span>
      ${meetings.length ? `<div class="gs-list">${meetings.map(m => `<a class="gs-row" href="#/gramsabha/${m.id}">
          <span class="gs-row-d"><b>${new Date(m.date).toLocaleDateString('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' })}</b><span>${new Date(m.date).toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' })}</span></span>
          <span class="gs-row-m"><b>${esc(m.village)} Gram Sabha · ${fmt.time(m.date)}</b><span>${esc(m.place)} · ${m.agenda.map(esc).join(', ')}${m.attendance ? ` · ${m.attendance.present} of ${m.adults} came` : ''}</span></span>
          ${pill(GS_STATUS[m.status][0], GS_STATUS[m.status][1])}</a>`).join('')}</div>` : '<p class="small muted">No meetings yet.</p>'}
    </section>
    <p class="small muted" style="margin:0">Forest Rights Rules: the Gram Panchayat convenes the Gram Sabha (rule 3(1)) and its secretary acts as secretary of the meeting. Quorum is half of the adult members, and one-third of those present must be women. To decide claims, at least half of the claimants must be present; a simple majority decides.</p>`);
  $$('[data-add]', app).forEach(b => b.onclick = async e => {
    e.preventDefault(); e.stopPropagation();
    try { await api('POST', `/api/gramsabhas/${next.id}/add`, { claimId: b.dataset.add }); toast('Added. The family is being called with the date.'); VS.render(); } catch (err) { toast(err.message, true); }
  });
}, { roles: ['frc', 'sdlc', 'dlc', 'admin'] });

VS.route('/gramsabha/new', async (app, params) => {
  const u = VS.state.user;
  app.innerHTML = VS.officerShell('Gram Sabha', '<p class="muted">Loading…</p>');
  const { meetings, ready } = await api('GET', '/api/gramsabhas');
  const open = meetings.find(m => m.status === 'scheduled');
  if (open) return VS.go('#/gramsabha/' + open.id);
  const last = meetings[0];
  const pre = params.c ? [params.c] : ready.map(c => c.id);
  const sun = nextSunday(); if (sun.getTime() - Date.now() < 4 * 864e5) sun.setDate(sun.getDate() + 7);
  app.innerHTML = VS.officerShell('Gram Sabha', `
    <a class="backlink" href="#/gramsabha">${icon('back', '#1E3B2C', 16, 2)}Gram Sabha</a>
    ${title(`Fix the <em>Gram Sabha</em>`, `${esc(u.area)} · agree the date and place with the Gram Panchayat secretary first`)}
    ${ready.length ? `<form id="gsf" class="gs-form">
      <section class="card stack" style="gap:14px">
        <span class="label">1 · When and where</span>
        <div class="gs-2"><div class="field"><label for="gd">Date</label><div class="input"><input id="gd" type="date" required min="${isoDay(new Date(Date.now() + 864e5))}" value="${isoDay(sun)}"></div></div>
          <div class="field"><label for="gt">Time</label><div class="input"><input id="gt" type="time" required value="10:00"></div></div></div>
        <div class="field"><label for="gp">Place</label><div class="input"><input id="gp" required maxlength="120" value="${esc((last && last.place) || u.area + ' Panchayat office')}"></div>
          <div class="chips gs-chips">${['Panchayat office', 'Government school', 'Community hall'].map(x => `<button type="button" class="chip" data-place="${esc(u.area + ' ' + x)}">${x}</button>`).join('')}</div></div>
      </section>
      <section class="card stack" style="gap:14px">
        <span class="label">2 · Convened by the Gram Panchayat</span>
        <div class="field"><label for="gs">Gram Panchayat secretary</label><div class="input"><input id="gs" required maxlength="60" placeholder="Name of the secretary" value="${esc((last && last.secretary) || '')}"></div></div>
        <div class="field"><label for="ga">Adults on the Gram Sabha list</label><div class="input"><input id="ga" type="number" min="2" required placeholder="From the voter list" value="${(last && last.adults) || ''}"></div></div>
        <p class="gs-q" id="gq"></p>
      </section>
      <section class="card stack" style="gap:12px">
        <span class="label">3 · Claims on the agenda</span>
        <div class="gs-claims">${ready.map(c => `<label class="gs-pick"><input type="checkbox" value="${c.id}" ${pre.includes(c.id) ? 'checked' : ''}><span class="gs-claim-m"><b>${esc(c.id)} · ${esc(c.name)}</b><span>${c.areaAcres ? c.areaAcres + ' acres · ' : ''}${esc((c.crops || []).join(', '))}${c.years ? ' · ' + c.years + ' years' : ''}</span><span>Witnesses: ${c.witnesses.map(w => esc(w.name)).join(', ') || '—'}</span></span></label>`).join('')}</div>
        <div class="gs-tell" id="gtell"></div>
      </section>
      <div id="gerr" class="error hidden"></div>
      <div class="gs-submit"><a class="btn ghost lg" href="#/gramsabha">Cancel</a><button class="btn accent lg">${icon('phone', '#FBF7EE', 16, 2)}Fix date &amp; tell everyone</button></div>
    </form>` : `<section class="card"><p style="margin:0">No claims are ready for the Gram Sabha yet. Claims come here after the field visit.</p></section>`}`);
  const form = $('#gsf', app); if (!form) return;
  const picked = () => $$('.gs-pick input:checked', app).map(x => x.value);
  const upd = () => {
    const a = +$('#ga', app).value;
    $('#gq', app).innerHTML = a >= 2 ? `${icon('users', '#1E3B2C', 15, 2)}<span>Quorum: at least <b>${Math.ceil(a / 2)}</b> of ${a} adults must come, and one-third of those present must be women.</span>` : `${icon('users', '#8A7F68', 15, 2)}<span>Enter the number of adults to see the quorum.</span>`;
    const cs = ready.filter(c => picked().includes(c.id));
    $('#gtell', app).innerHTML = cs.length ? `${icon('out', '#B4471F', 15, 2)}<span><b>Who will be told now</b>${cs.map(c => `${esc(c.name)} (call + SMS)${c.witnesses.length ? ', ' + c.witnesses.map(w => esc(w.name)).join(', ') + ' (SMS)' : ''}`).join(' · ')}</span>` : '';
  };
  $$('input', form).forEach(i => i.addEventListener('input', upd)); upd();
  $$('[data-place]', app).forEach(b => b.onclick = () => { $('#gp', app).value = b.dataset.place; });
  form.onsubmit = async e => {
    e.preventDefault();
    const err = $('#gerr', app); err.classList.add('hidden');
    try {
      const r = await api('POST', '/api/gramsabhas', { date: `${$('#gd', app).value}T${$('#gt', app).value}:00+05:30`, place: $('#gp', app).value, secretary: $('#gs', app).value, adults: +$('#ga', app).value, agenda: picked() });
      toast('Gram Sabha fixed. Families are being called and witnesses get an SMS.');
      VS.go('#/gramsabha/' + r.meeting.id);
    } catch (x) { err.textContent = x.message; err.classList.remove('hidden'); }
  };
}, { roles: ['frc'] });

VS.route('/gramsabha/:id', async (app, params, id) => {
  const u = VS.state.user;
  const label = u.role === 'frc' ? 'Gram Sabha' : u.role === 'admin' ? 'Admin' : 'Review queue';
  app.innerHTML = VS.officerShell(label, '<p class="muted">Loading…</p>');
  const { meeting: m, ready } = await api('GET', '/api/gramsabhas/' + encodeURIComponent(id));
  const isFrc = u.role === 'frc';
  const open = m.status === 'scheduled';
  const who = {};
  m.claims.forEach(c => { who[c.phone] = c.name + ' · family'; c.witnesses.forEach(w => { who[w.phone] = w.name + ' · witness'; }); });
  const live = m.claims.filter(c => c.stage === 4 && c.status === 'active');
  const result = cid => (m.results || []).find(r => r.claimId === cid);
  const st = GS_STATUS[m.status];
  const acts = [
    `<button class="btn ghost" id="notice">${icon('doc', '#1E3B2C', 16, 2)}Meeting notice</button>`,
    m.status === 'held' ? `<button class="btn primary" id="resol">${icon('doc', '#FBF7EE', 16, 2)}Resolution</button>` : '',
    isFrc && open ? `<button class="btn ghost" id="move">${icon('cal', '#1E3B2C', 16, 2)}Move date</button>` : '',
    isFrc && m.status === 'adjourned' ? `<a class="btn accent" href="#/gramsabha/new">${icon('cal', '#FBF7EE', 16, 2)}Fix a new date</a>` : ''
  ].join('');
  app.innerHTML = VS.officerShell(label, `
    <a class="backlink" href="${isFrc ? '#/gramsabha' : 'javascript:history.back()'}">${icon('back', '#1E3B2C', 16, 2)}${isFrc ? 'Gram Sabha' : 'Back'}</a>
    <header class="cp-head">
      <div style="min-width:0">${title(`Gram Sabha <em>${esc(fmt.short(m.date))}</em> <span class="spill ${st[1]} big"><i></i>${st[0]}</span>`, `${esc(m.village)} · ${esc(gsWhen(m.date))} · ${esc(m.place)} · <span class="mono">${esc(m.id)}</span>`)}</div>
      <div class="cp-acts">${acts}</div>
    </header>
    <div class="gs-page">
      <div class="gs-col">
        <section class="card"><span class="label">The meeting</span>
          <div class="grid-kv gs-kv">
            ${kv('Date and time', esc(gsWhen(m.date)))}${kv('Place', esc(m.place))}
            ${kv('Convened by', esc(m.convenedBy) + ' · secretary ' + esc(m.secretary))}${kv('Fixed by', esc(m.fixedBy) + ' · ' + fmt.date(m.createdAt))}
            ${kv('Adults on the list', m.adults)}${kv('Quorum needed', `${m.quorumNeed} adults, one-third of those present women`)}
          </div>
          ${m.moves.length ? `<p class="small muted" style="margin:10px 0 0">${m.moves.map(x => `Moved from ${esc(fmt.dt(x.from))}${x.reason ? ' (' + esc(x.reason) + ')' : ''}`).join(' · ')}</p>` : ''}
        </section>
        <section class="card"><div class="between"><span class="label">Agenda</span>${pill(m.agenda.length + ' claim' + (m.agenda.length === 1 ? '' : 's'), 'neutral')}</div>
          <div class="gs-claims">${m.claims.map((c, i) => { const r = result(c.id); return `<a class="gs-claim" href="#/case/${c.id}"><span class="gs-n">${i + 1}</span><span class="gs-claim-m"><b>${esc(c.id)} · ${esc(c.name)}</b><span>Individual land · ${c.areaAcres ? c.areaAcres + ' acres walked by ' + esc(c.fieldOfficer || 'field officer') : 'not measured'} · ${c.years} years</span><span>Witnesses: ${c.witnesses.map(w => esc(w.name)).join(', ') || '—'}${c.sealOk ? ' · records sealed' : ' · ⚠ record changed'}</span></span>
            ${r ? pill(`${r.decision === 'approved' ? 'Approved' : 'Not approved'} · ${r.votesFor}–${r.votesAgainst}`, r.decision === 'approved' ? 'green' : 'red') : icon('arrow', '#B9AE96', 15, 2)}</a>`; }).join('')}</div>
          ${isFrc && open && ready.length ? `<div class="gs-addrow"><span class="small muted">${ready.length} more claim${ready.length === 1 ? ' is' : 's are'} ready:</span>${ready.map(c => `<button class="btn ghost sm" data-add="${c.id}">+ ${esc(c.id)} · ${esc(c.name)}</button>`).join('')}</div>` : ''}
        </section>
        <section class="card"><div class="between"><span class="label">Who was told</span>${pill(m.notices.length + ' message' + (m.notices.length === 1 ? '' : 's'), 'neutral')}</div>
          ${m.notices.length ? `<ul class="gs-told">${m.notices.map(n => `<li>${ico(n.kind === 'call' ? 'out' : 'sms', n.kind === 'call' ? 'terracotta' : 'forest', 15)}<span><b>${esc(who[n.phone] || fmt.phone(n.phone))}</b><span>${n.kind === 'call' ? 'Call' : 'SMS'} · ${esc(n.reason)} · ${fmt.dt(n.at)}</span></span></li>`).join('')}</ul>` : '<p class="small muted">No one has been told yet.</p>'}
        </section>
      </div>
      <div class="gs-col">
        ${open && isFrc ? `<section class="card gs-rec"><span class="label" style="color:var(--terra)">Record the meeting</span>
          ${m.canRecord ? '' : `<p class="small muted" style="margin:6px 0 0">Fill this in at the meeting on ${esc(fmt.date(m.date))}.</p>`}
          <form id="hold" class="stack" style="gap:14px;margin-top:8px">
            <div class="gs-2"><div class="field"><label for="hp">Adults present</label><div class="input"><input id="hp" type="number" min="0" max="${m.adults}" required></div></div>
              <div class="field"><label for="hw">Women present</label><div class="input"><input id="hw" type="number" min="0" required></div></div></div>
            <ul class="gs-checks" id="hq"></ul>
            ${live.map(c => `<div class="gs-vote" data-c="${c.id}">
              <div class="between"><b>${esc(c.id)} · ${esc(c.name)}</b><span data-res></span></div>
              <label class="gs-tick"><input type="checkbox" data-cp checked> ${esc(c.name)} or the family is present</label>
              <div class="gs-2"><div class="field"><label>Votes for</label><div class="input"><input type="number" min="0" data-vf></div></div><div class="field"><label>Votes against</label><div class="input"><input type="number" min="0" data-va value="0"></div></div></div>
              <div class="field hidden" data-rw><label>Reason the Gram Sabha gave</label><textarea class="ta" data-rs placeholder="The family will hear this on their call"></textarea></div>
            </div>`).join('')}
            <div id="herr" class="error hidden"></div>
            <div class="gs-submit"><button type="button" class="btn ghost" id="adjourn">Adjourn: not enough people</button><button class="btn primary lg" ${m.canRecord ? '' : 'disabled'}>${icon('check', '#FBF7EE', 16, 2)}Save resolution &amp; call families</button></div>
          </form></section>` : ''}
        ${m.status === 'held' ? `<section class="card gs-done"><div class="between"><span class="label">Resolution ${esc(m.resolutionNo)}</span>${pill('Quorum met', 'green', 'check')}</div>
          <div class="gs-facts"><div><b>${m.attendance.present}</b><span>Of ${m.adults} adults came</span></div><div><b>${m.attendance.women}</b><span>Women</span></div><div><b>${m.attendance.claimantsPresent}/${m.results.length}</b><span>Claimants present</span></div></div>
          ${m.results.map(r => { const c = m.claims.find(x => x.id === r.claimId) || {}; return `<div class="gs-resrow"><span><b>${esc(r.claimId)} · ${esc(c.name || '')}</b><span>${r.votesFor} for · ${r.votesAgainst} against${r.reason ? ' · ' + esc(r.reason) : ''}</span></span>${pill(r.decision === 'approved' ? 'Approved' : 'Not approved', r.decision === 'approved' ? 'green' : 'red', r.decision === 'approved' ? 'check' : 'x')}</div>`; }).join('')}
          <p class="small muted" style="margin:10px 0 0">Recorded ${esc(fmt.dt(m.heldAt))}. Each decision is sealed in the ledger. Approved claims went to the Sub-Divisional Level Committee.</p></section>` : ''}
        ${m.status === 'adjourned' ? `<section class="card gs-done"><span class="label">Adjourned</span><p style="margin:6px 0 0">Only ${m.attendance.present} of ${m.adults} adults came (${m.quorumNeed} needed). The village could not vote, and every family was called. ${isFrc ? 'Fix a new date with the Gram Panchayat secretary.' : ''}</p></section>` : ''}
        ${open && !isFrc ? `<section class="card"><span class="label">Coming up</span><p class="small muted" style="margin:6px 0 0">The FRC member records attendance and the vote at the meeting.</p></section>` : ''}
      </div>
    </div>`);

  $('#notice', app).onclick = () => VS.openDocument(VS.gsDocument(m, 'notice'), `${m.id}_Gram-Sabha-notice`, 'Notice board · read out · preview');
  const rs = $('#resol', app); if (rs) rs.onclick = () => VS.openDocument(VS.gsDocument(m, 'resolution'), `${m.resolutionNo}_Gram-Sabha-resolution`, 'Decisions sealed in the ledger · preview');
  $$('[data-add]', app).forEach(b => b.onclick = async () => { try { await api('POST', `/api/gramsabhas/${m.id}/add`, { claimId: b.dataset.add }); toast('Added. The family is being called with the date.'); VS.render(); } catch (e) { toast(e.message, true); } });
  const mv = $('#move', app);
  if (mv) mv.onclick = () => modal(`<h2 class="h" style="margin:0">Move the Gram Sabha</h2>
      <p class="small muted" style="margin:6px 0 12px">Agree the new date with ${esc(m.secretary)} first. Every family is called again and witnesses get an SMS.</p>
      <div class="gs-2"><div class="field"><label for="md">New date</label><div class="input"><input id="md" type="date" min="${isoDay(new Date(Date.now() + 864e5))}" value="${isoDay(new Date(m.date))}"></div></div>
        <div class="field"><label for="mt">Time</label><div class="input"><input id="mt" type="time" value="${new Date(m.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })}"></div></div></div>
      <div class="field" style="margin-top:10px"><label for="mp">Place</label><div class="input"><input id="mp" value="${esc(m.place)}"></div></div>
      <div class="field" style="margin-top:10px"><label for="mr">Why is it moving?</label><textarea class="ta" id="mr" placeholder="e.g. Clashes with the temple festival"></textarea></div>
      <div id="merr" class="error hidden"></div>
      <div class="frc-btns" style="margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn accent" id="go">Move &amp; tell everyone</button></div>`, (md, close) => {
      $('#go', md).onclick = async () => {
        try { await api('POST', `/api/gramsabhas/${m.id}/move`, { date: `${$('#md', md).value}T${$('#mt', md).value}:00+05:30`, place: $('#mp', md).value, reason: $('#mr', md).value }); close(); toast('Moved. Everyone is being told the new date.'); VS.render(); }
        catch (e) { $('#merr', md).textContent = e.message; $('#merr', md).classList.remove('hidden'); }
      };
    });
  const form = $('#hold', app);
  if (!form) return;
  const num = el => el.value === '' ? NaN : +el.value;
  const check = () => {
    const p = num($('#hp', app)), w = num($('#hw', app));
    const rows = $$('.gs-vote', app);
    const cp = rows.filter(r => $('[data-cp]', r).checked).length;
    const needW = Math.ceil((p || 0) / 3);
    const items = [
      [p >= m.quorumNeed, `At least ${m.quorumNeed} of ${m.adults} adults present${p >= 0 ? ` · ${p} came` : ''}`],
      [p > 0 && w >= needW, `One-third of those present are women${p > 0 ? ` · need ${needW}${w >= 0 ? ', ' + w + ' came' : ''}` : ''}`],
      [cp * 2 >= rows.length, `At least half of the claimants present · ${cp} of ${rows.length}`]
    ];
    $('#hq', app).innerHTML = items.map(([ok, t]) => `<li class="${ok ? 'ok' : ''}">${icon(ok ? 'check' : 'x', ok ? '#1E7A46' : '#B4471F', 15, 2.4)}<span>${esc(t)}</span></li>`).join('');
    rows.forEach(r => {
      const vf = num($('[data-vf]', r)), va = num($('[data-va]', r));
      const has = vf >= 0 && va >= 0 && vf + va > 0;
      const ok = has && vf > va;
      $('[data-res]', r).innerHTML = has ? pill(ok ? 'Approved by majority' : 'Not approved', ok ? 'green' : 'red') : '<span class="small muted">Enter the vote</span>';
      $('[data-rw]', r).classList.toggle('hidden', !has || ok);
    });
    return items.every(x => x[0]);
  };
  $$('input', form).forEach(i => i.addEventListener('input', check)); check();
  const err = x => { $('#herr', app).textContent = x; $('#herr', app).classList.remove('hidden'); };
  form.onsubmit = async e => {
    e.preventDefault(); $('#herr', app).classList.add('hidden');
    const results = $$('.gs-vote', app).map(r => ({ claimId: r.dataset.c, claimantPresent: $('[data-cp]', r).checked, votesFor: num($('[data-vf]', r)), votesAgainst: num($('[data-va]', r)), reason: $('[data-rs]', r).value }));
    try { await api('POST', `/api/gramsabhas/${m.id}/held`, { present: num($('#hp', app)), women: num($('#hw', app)), results }); toast('Resolution saved and sealed. Families are being called now.'); VS.render(); }
    catch (x) { err(x.message); }
  };
  $('#adjourn', app).onclick = () => {
    const p = num($('#hp', app)), w = num($('#hw', app));
    if (!(p >= 0)) return err('Enter how many adults came, then adjourn.');
    modal(`<h2 class="h" style="margin:0">Adjourn the meeting?</h2><p class="small muted" style="margin:6px 0 12px">${p} of ${m.adults} came. The village cannot vote today. Every family is called and told this is not a rejection. You then fix a new date.</p>
      <div class="frc-btns"><button class="btn ghost" data-close>Cancel</button><button class="btn accent" id="go">Adjourn &amp; call families</button></div>`, (md, close) => {
      $('#go', md).onclick = async () => { try { await api('POST', `/api/gramsabhas/${m.id}/adjourn`, { present: p, women: w >= 0 ? w : 0 }); close(); toast('Adjourned. Families are being called.'); VS.render(); } catch (x) { close(); err(x.message); } };
    });
  };
}, { roles: ['frc', 'sdlc', 'dlc', 'admin'] });

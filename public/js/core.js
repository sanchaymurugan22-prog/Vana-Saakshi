/* Core: state, API client, router, shared UI pieces */
const VS = window.VS = {
  state: {
    token: localStorage.getItem('vs.token') || null,
    user: JSON.parse(localStorage.getItem('vs.user') || 'null'),
    lang: localStorage.getItem('vs.lang') || 'en',
    config: { groq: false, demo: true, tollFree: '1800 425 0101', stages: [] }
  },
  routes: {}
};

VS.LANGS = [
  ['en', 'English', 'English', 'Instrument Serif', 'en-IN'],
  ['hi', 'हिन्दी', 'Hindi', 'Noto Sans Devanagari', 'hi-IN'],
  ['ta', 'தமிழ்', 'Tamil', 'Noto Sans Tamil', 'ta-IN'],
  ['te', 'తెలుగు', 'Telugu', 'Noto Sans Telugu', 'te-IN'],
  ['kn', 'ಕನ್ನಡ', 'Kannada', 'Noto Sans Kannada', 'kn-IN'],
  ['ml', 'മലയാളം', 'Malayalam', 'Noto Sans Malayalam', 'ml-IN'],
  ['mr', 'मराठी', 'Marathi', 'Noto Sans Devanagari', 'mr-IN'],
  ['bn', 'বাংলা', 'Bengali', 'Noto Sans Bengali', 'bn-IN'],
  ['or', 'ଓଡ଼ିଆ', 'Odia', 'Noto Sans Oriya', 'or-IN'],
  ['gu', 'ગુજરાતી', 'Gujarati', 'Noto Sans Gujarati', 'gu-IN']
];
VS.locale = () => (VS.LANGS.find(l => l[0] === VS.state.lang) || VS.LANGS[0])[4];

// ---------- HTML helpers
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ICONS = {
  land: '<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/>',
  scheme: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h4"/>',
  health: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v5M12 16h.01"/>',
  tag: '<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  phone: '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  in: '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/><path d="M21 3l-5 5M16 4v4h4"/>',
  out: '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/><path d="M16 8l5-5M17 3h4v4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  up: '<path d="M4 17l6-6 4 4 6-7"/><path d="M14 8h6v6"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/>',
  mute: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3M3 3l18 18"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  map: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  vote: '<path d="M4 20h16M6 20V10h12v10M9 10V6h6v4"/><path d="M10 14l2 2 3-3"/>',
  bars: '<path d="M5 20V10M10 20V4M15 20v-7M20 20v-4"/>',
  back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  pause: '<rect x="6.5" y="5" width="3.5" height="14" rx="1"/><rect x="14" y="5" width="3.5" height="14" rx="1"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
  speaker: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
  end: '<path d="M3 15c5-5 13-5 18 0l-2 3-4-1.5v-3a9 9 0 0 0-6 0v3L5 18z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  sms: '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 10h8"/>',
  home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="4"/><path d="M12 8V5"/><circle cx="12" cy="4" r="1.2"/><circle cx="9" cy="14" r="1.2" fill="currentColor"/><circle cx="15" cy="14" r="1.2" fill="currentColor"/><path d="M2 13v2M22 13v2"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'
};
function icon(name, color = 'currentColor', size = 20, width = 1.9, fill = 'none') {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">${ICONS[name] || ''}</svg>`;
}
const TONES = { forest: ['#1E3B2C', '#E3ECE5'], green: ['#1E7A46', '#DDEFE3'], terracotta: ['#B4471F', '#F6E1D5'], red: ['#B42318', '#FBE4E0'], amber: ['#8A5A12', '#F5E8CF'], indigo: ['#3E4F8A', '#E2E6F3'], neutral: ['#4A4436', '#ECE5D6'] };
const ico = (name, tone = 'forest', size = 18) => `<span class="ico" style="background:${TONES[tone][1]}">${icon(name, TONES[tone][0], size, 2)}</span>`;
const pill = (text, cls = 'neutral', ic) => `<span class="pill ${cls}">${ic ? icon(ic, 'currentColor', 14, 2.2) : ''}${esc(text)}</span>`;
const title = (html, sub) => `<div><h1 class="title">${html}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>`;
const brand = (href = '#/', light = false) => `<a class="brand" href="${href}"><img src="img/${light ? 'logo-light' : 'logo'}.svg" alt=""><span>Vana Saakshi<span class="dot" ${light ? 'style="color:#E9B98F"' : ''}>.</span></span></a>`;
const kv = (k, v, bad) => `<div class="kv${bad ? ' bad' : ''}"><span class="k">${esc(k)}</span><span class="v">${v}</span></div>`;

// ---------- formatting
const TZ = { timeZone: 'Asia/Kolkata' };
const fmt = {
  date: iso => iso ? new Date(iso).toLocaleDateString('en-IN', Object.assign({ day: 'numeric', month: 'short', year: 'numeric' }, TZ)) : '',
  short: iso => iso ? new Date(iso).toLocaleDateString('en-IN', Object.assign({ day: 'numeric', month: 'short' }, TZ)) : '',
  dt: iso => iso ? new Date(iso).toLocaleString('en-IN', Object.assign({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }, TZ)) : '',
  time: iso => iso ? new Date(iso).toLocaleTimeString('en-IN', Object.assign({ hour: 'numeric', minute: '2-digit', hour12: true }, TZ)) : '',
  rel: iso => {
    if (!iso) return '';
    const d = new Date(iso), now = new Date();
    const day = x => x.toLocaleDateString('en-CA', TZ);
    if (day(d) === day(now)) return 'Today · ' + fmt.time(iso);
    const y = new Date(now - 864e5);
    if (day(d) === day(y)) return 'Yesterday · ' + fmt.time(iso);
    return fmt.short(iso) + ' · ' + fmt.time(iso);
  },
  dur: s => `${Math.floor((s || 0) / 60)}:${String((s || 0) % 60).padStart(2, '0')}`,
  phone: p => p ? `+91 ${String(p).slice(0, 5)} ${String(p).slice(5)}` : '',
  greet: () => { const h = +new Date().toLocaleString('en-IN', Object.assign({ hour: 'numeric', hour12: false }, TZ)); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
};

// ---------- API
async function api(method, path, body) {
  if (VS.local) {
    // Live demo on static hosting: the backend runs in this browser (js/offline.js)
    const out = await window.VSLocal.request(method, path, body, VS.state.token);
    if (out.status === 401 && VS.state.token) VS.signOut(true);
    if (out.status >= 400) throw new Error(out.data.error || 'Something went wrong. Please try again.');
    return out.data;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (VS.state.token) headers.Authorization = 'Bearer ' + VS.state.token;
  const res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty */ }
  if (res.status === 401 && VS.state.token) { VS.signOut(true); }
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
VS.api = api;

VS.setSession = (token, user) => {
  VS.state.token = token; VS.state.user = user;
  localStorage.setItem('vs.token', token); localStorage.setItem('vs.user', JSON.stringify(user));
};
VS.signOut = (expired) => {
  if (VS.state.token && !expired) api('POST', '/api/auth/logout').catch(() => {});
  VS.state.token = null; VS.state.user = null;
  localStorage.removeItem('vs.token'); localStorage.removeItem('vs.user');
  location.hash = '#/login';
  if (expired) toast('Please sign in again', true);
};
VS.homeFor = role => ({ user: '#/home', frc: '#/frc', field: '#/field', sdlc: '#/committee', dlc: '#/committee', admin: '#/admin' }[role] || '#/login');

// ---------- toast + modal
function toast(msg, err) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3600);
}
function modal(html, onMount) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(bg);
  if (onMount) onMount(bg.firstChild, close);
  const f = bg.querySelector('input, select, textarea, button'); if (f) f.focus();
  return close;
}
VS.toast = toast; VS.modal = modal;

// ---------- shells
VS.familyShell = (active, content, cls = '') => {
  const u = VS.state.user || {};
  const items = [['home', 'Home', '#/home'], ['land', 'My claims', '#/claim'], ['in', 'My calls', '#/calls'], ['bot', 'Saathi AI', '#/assistant'], ['phone', 'Phone line', '#/phone']];
  return `<div class="screen bg-light">
  <header class="topbar hdr3"><div class="in">
    <button class="menu-btn" data-menu aria-label="Open menu">${icon('menu', '#1E3B2C', 22, 2)}<span class="mlbl">Menu</span></button>
    ${brand('#/home')}
    <span class="hdr-right">
      <a href="tel:108" class="emg" title="Emergency: call 108 ambulance" aria-label="Emergency: call 108">${icon('phone', '#fff', 19, 2.2)}</a>
    </span>
  </div></header>
  <div class="drawer-bg" data-close-menu></div>
  <aside class="drawer" aria-label="Menu">
    <div class="drawer-head">${brand('#/home')}<button class="menu-btn" data-close-menu aria-label="Close menu">${icon('x', '#1E3B2C', 22, 2)}</button></div>
    <nav aria-label="Main">${items.map(([ic, n, h]) => `<a href="${h}" class="${n === active ? 'on' : ''}">${icon(ic, n === active ? '#FBF7EE' : '#1E3B2C', 19)}${n}</a>`).join('')}</nav>
    <a href="#/profile" class="drawer-user ${active === 'Profile' ? 'on' : ''}" aria-label="My profile"><span class="avatar">${esc((u.name || '?')[0])}</span><span class="du-t"><b>${esc(u.name)}</b><span>${fmt.phone(u.phone)}</span><em>View profile</em></span>${icon('arrow', '#6B6250', 16, 2)}</a>
    <button class="drawer-lang" data-lang-pick>${icon('globe', '#1E3B2C', 19, 2)}<span>Language</span><em>${esc((VS.LANGS.find(l => l[0] === VS.state.lang) || VS.LANGS[0])[2])}</em>${icon('arrow', '#6B6250', 15, 2)}</button>
    <button class="drawer-out" data-signout>${icon('logout', '#6B6250', 18)}Sign out</button>
  </aside>
  <main class="page ${cls}">${content}</main>
  ${active !== 'Saathi AI' ? VS.assistantFab() : ''}</div>`;
};

// Floating "Saathi AI" assistant button (bottom-right on family pages)
VS.assistantFab = () => {
  const hideTip = sessionStorage.getItem('vs.fabTip') === 'off';
  return `<div class="fab-wrap">
    ${hideTip ? '' : `<a class="fab-tip" href="#/assistant"><b>Need assistance?</b><span>Tap me to chat with Saathi</span><button class="fab-tip-x" data-fabtip aria-label="Hide this message">${icon('x', '#6B6250', 16, 1.8)}</button></a>`}
    <a class="fab" href="#/assistant" aria-label="Open Saathi AI assistant"><span class="fab-ring"></span>${VS.botAvatar(30)}</a>
  </div>`;
};
VS.botAvatar = (s = 24) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 32 32"><path d="M16 3c6 4 7.5 9.5 5.5 14.5" fill="none" stroke="#E9B98F" stroke-width="2" stroke-linecap="round"/><rect x="5" y="10" width="22" height="17" rx="7" fill="#FBF7EE"/><circle cx="12" cy="18.5" r="2.2" fill="#1E3B2C"/><circle cx="20" cy="18.5" r="2.2" fill="#1E3B2C"/><path d="M12.5 23c2 1.3 5 1.3 7 0" fill="none" stroke="#B4471F" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="4" r="2" fill="#E9B98F"/></svg>`;

VS.OFFICER_NAV = {
  frc: { title: 'FRC member', items: [['list', 'Village claims', '#/frc'], ['vote', 'Gram Sabha', '#/gramsabha'], ['phone', 'Phone line', '#/phone']] },
  field: { title: 'Field officer', items: [['cal', 'My visits', '#/field'], ['phone', 'Phone line', '#/phone']] },
  sdlc: { title: 'SDLC officer', items: [['list', 'Review queue', '#/committee'], ['lock', 'Audit log', '#/audit'], ['phone', 'Phone line', '#/phone']] },
  dlc: { title: 'DLC officer', items: [['list', 'Review queue', '#/committee'], ['lock', 'Audit log', '#/audit'], ['phone', 'Phone line', '#/phone']] },
  admin: { title: 'Admin', items: [['key', 'Officers', '#/admin'], ['lock', 'Audit log', '#/audit'], ['phone', 'Phone line', '#/phone']] }
};
VS.officerShell = (active, content, badges = {}) => {
  const u = VS.state.user || {};
  const nav = VS.OFFICER_NAV[u.role] || VS.OFFICER_NAV.dlc;
  return `<div class="shell">
  <header class="mtop"><button class="menu-btn" data-menu aria-label="Open menu">${icon('menu', '#1E3B2C', 22, 2)}</button>${brand(VS.homeFor(u.role))}<span class="mrole">${nav.title}</span></header>
  <div class="drawer-bg" data-close-menu></div>
  <nav class="side bg-dark" aria-label="${nav.title}">
    ${brand(VS.homeFor(u.role), true)}
    <span class="role">${nav.title.toUpperCase()}</span><span class="area">${esc(u.area)}</span>
    ${nav.items.map(([ic, n, h]) => `<a class="nv ${n === active ? 'on' : ''}" href="${h}">${icon(ic, n === active ? '#1E3B2C' : '#9FB5A6', 18)}${n}${badges[n] ? `<span class="b">${badges[n]}</span>` : ''}</a>`).join('')}
    <div class="me"><span class="avatar">${esc((u.name || '?')[0])}</span><span>${esc(u.name)}<br><a data-signout tabindex="0">Sign out</a></span></div>
  </nav>
  <main class="main bg-light">${content}</main></div>`;
};

VS.stepper = (claim) => {
  const stages = VS.state.config.stages;
  return `<ol class="stepper" aria-label="Claim progress">${stages.map((n, i) => {
    let cls = i < claim.stage ? 'done' : i === claim.stage ? 'now' : '';
    if (claim.status === 'titled') cls = 'done';
    if (claim.status === 'rejected' && i === claim.stage) cls = 'rej';
    const mark = cls === 'done' ? '✓' : cls === 'rej' ? '✕' : '';
    return `<li class="${cls}"><span class="d">${mark}</span><span class="l">${n}</span></li>`;
  }).join('')}</ol>`;
};

// ---------- router
VS.route = (pattern, render, opts = {}) => { VS.routes[pattern] = Object.assign({ render }, opts); };
VS.go = hash => { if (location.hash === hash) VS.render(); else location.hash = hash; };

VS.render = async () => {
  const hash = location.hash || '#/';
  const [path, query] = hash.slice(1).split('?');
  const params = Object.fromEntries(new URLSearchParams(query || ''));
  let match = null, args = [];
  for (const [pattern, r] of Object.entries(VS.routes)) {
    const re = new RegExp('^' + pattern.replace(/:\w+/g, '([^/]+)') + '$');
    const m = path.match(re);
    if (m) { match = r; args = m.slice(1).map(decodeURIComponent); break; }
  }
  if (!match) { location.hash = '#/'; return; }
  const u = VS.state.user;
  if (match.roles) {
    if (!u || !VS.state.token) { location.hash = '#/login'; return; }
    if (!match.roles.includes(u.role)) { location.hash = VS.homeFor(u.role); return; }
  }
  document.body.classList.remove('menu-open');
  if (VS.cleanup) { try { VS.cleanup(); } catch (e) { /* ignore */ } VS.cleanup = null; }
  window.speechSynthesis && speechSynthesis.cancel();
  const app = $('#app');
  try {
    await match.render(app, params, ...args);
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="screen bg-light"><div class="center"><div class="auth"><h1 class="title">Something went wrong</h1><p class="error">${esc(e.message)}</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn primary" href="#/">Start again</a><button class="btn ghost" data-signout>Sign out</button></div></div></div></div>`;
  }
};

// Language picker: a small window with all 10 languages
VS.pickLanguage = () => {
  const cur = VS.state.lang;
  modal(`<div class="between"><h2 class="h" style="margin:0">Choose your <em style="color:var(--terra)">language</em></h2><button class="btn ghost sm" data-close>Close</button></div>
    <p class="small muted" style="margin:4px 0 14px">The app speaks and listens in this language. Screens stay in English in this prototype.</p>
    <div class="lp-grid">${VS.LANGS.map(([code, native, eng, font]) => `<button class="lp ${code === cur ? 'on' : ''}" data-lp="${code}" aria-pressed="${code === cur}">
      <span class="lp-n" style="font-family:'${font}',var(--sans)">${native}</span><span class="lp-e">${eng}</span>${code === cur ? `<span class="lp-ck">${icon('check', '#FBF7EE', 13, 3)}</span>` : ''}</button>`).join('')}</div>`,
  (box, close) => {
    box.classList.add('lp-modal');
    box.querySelectorAll('[data-lp]').forEach(b => b.onclick = () => {
      VS.state.lang = b.dataset.lp; localStorage.setItem('vs.lang', b.dataset.lp);
      close(); toast('Language: ' + VS.LANGS.find(l => l[0] === b.dataset.lp)[2]); VS.render();
    });
  });
};

document.addEventListener('click', e => {
  if (e.target.closest('[data-lang-pick]')) { e.preventDefault(); document.body.classList.remove('menu-open'); VS.pickLanguage(); return; }
  if (e.target.closest('[data-menu]')) { e.preventDefault(); document.body.classList.add('menu-open'); return; }
  if (e.target.closest('[data-close-menu]') || e.target.closest('.drawer a, .side a')) document.body.classList.remove('menu-open');
  if (e.target.closest('[data-fabtip]')) { e.preventDefault(); e.stopPropagation(); sessionStorage.setItem('vs.fabTip', 'off'); const tip = e.target.closest('.fab-tip'); if (tip) tip.remove(); return; }
  if (e.target.closest('[data-signout]')) { e.preventDefault(); document.body.classList.remove('menu-open'); VS.signOut(); }
});

/* The toll-free phone line, simulated in the browser for the demo.
   The same server engine would sit behind a real telephony provider (e.g. Exotel/Twilio) in Phase 2. */

const PRESETS = [
  ['Lakshmi · family', '9843012345'], ['Maadhan · elder', '9486033120'], ['Kethi · elder', '9442211066'], ['New caller', '']
];
const CLAIM_FIELDS = [
  ['name', 'Claimant'], ['spouse', 'Husband / wife'], ['familySize', 'Family size'], ['village', 'Village'], ['years', 'Years farmed'],
  ['crops', 'Crops'], ['north', 'North'], ['east', 'East'], ['south', 'South'], ['west', 'West']
];

VS.route('/phone', (app, params) => {
  const S = {
    tab: params.tab || 'family', phone: params.phone || (params.tab === 'witness' ? '9486033120' : '9843012345'),
    callId: null, status: 'idle', startedAt: null, items: [], form: {}, witness: null, claimId: null, filed: null,
    autoMic: VS.voice.canListen(), lastSay: '', ringing: null, buffered: '', queue: [], kind: null
  };
  let timerInt = null, pollInt = null, ringStop = null, alive = true;
  const signedIn = VS.state.user && VS.state.token;
  const isOfficer = signedIn && VS.state.user.role !== 'user';

  function header() {
    if (isOfficer) return '';
    if (signedIn) return '';
    return `<header class="topbar"><div class="in">${brand('#/')}<span class="small" style="color:var(--muted)"><b style="color:var(--ink)">Phone line simulator</b> · toll-free ${VS.state.config.tollFree}</span>${pill('Demo of the voice line', 'amber')}</div></header>`;
  }

  function shell(inner) {
    if (isOfficer) return VS.officerShell('Phone line', inner);
    if (signedIn) return VS.familyShell('Phone line', inner);
    return `<div class="screen bg-light">${header()}<main class="page" style="max-width:1360px">${inner}</main></div>`;
  }

  function draw() {
    const tabs = [['family', 'File a claim'], ['witness', 'Witness statement'], ['callbacks', 'Callbacks to families']];
    app.innerHTML = shell(`
      <div class="between">
        <nav class="chips" aria-label="Call scenarios">${tabs.map(([k, n], i) => `<button class="chip ${S.tab === k ? 'on' : ''}" data-tab="${k}"><b style="margin-right:6px">${i + 1}</b>${n}</button>`).join('')}</nav>
        <span class="small muted">Speech: <b>${VS.voice.engineName()}</b> · Language: <b>${(VS.LANGS.find(l => l[0] === VS.state.lang) || [])[2]}</b> · <a href="#/language">change</a></span>
      </div>
      <div class="row" style="gap:22px">
        <section class="phone" aria-label="Phone">${phoneBody()}</section>
        <section class="card transcript" aria-label="Live transcript">
          <div class="between"><span class="label">Live transcript</span><span class="small muted">${VS.state.lang !== 'en' && VS.state.config.groq ? 'Spoken in your language · shown in English' : 'Everything said on the call'}</span></div>
          <div class="msgs" id="msgs" aria-live="polite">${S.items.length ? S.items.map(itemHTML).join('') : emptyTranscript()}</div>
          <form class="say-row" id="sayf"><input id="say" placeholder="${S.callId ? 'Type what the caller says, then Enter' : 'Start a call first'}" ${S.callId ? '' : 'disabled'} autocomplete="off" aria-label="Caller's words">
            <button type="button" class="micbtn ${S.status === 'listening' ? 'live' : ''}" id="mic" aria-label="Speak" ${S.callId && VS.voice.canListen() ? '' : 'disabled'}>${icon('mic', '#FBF7EE', 19, 2)}</button>
            <button class="btn primary" ${S.callId ? '' : 'disabled'}>Send</button></form>
        </section>
        <aside class="card sidep">${sidePanel()}</aside>
      </div>`);
    wire();
    scrollDown();
  }

  function phoneBody() {
    if (S.ringing) {
      return `<span class="small" style="color:#9FB5A6">Incoming call</span>
        <span class="ring ringing">${icon('phone', '#E9B98F', 30, 1.8)}</span>
        <span class="who">Vana Saakshi</span><span class="num">${VS.state.config.tollFree}</span>
        <span class="st">${esc(S.ringing.reason)} · for ${esc(S.ringing.claimId || '')}</span>
        <span style="flex-grow:1"></span>
        <div class="ctrl"><button class="cbtn end" id="decline" aria-label="Decline">${icon('end', '#fff', 24, 2)}</button><button class="cbtn go" id="answer" aria-label="Answer">${icon('phone', '#fff', 22, 2)}</button></div>
        <span class="small" style="color:#9FB5A6">Decline · Answer</span>`;
    }
    if (!S.callId) {
      return `<span class="small" style="color:#9FB5A6">Toll-free · voice only · no app needed</span>
        <span class="ring">${icon('phone', '#E9B98F', 30, 1.8)}</span>
        <span class="who">Vana Saakshi</span><span class="num">${VS.state.config.tollFree}</span>
        <label class="small" for="from" style="color:#C9D5CC;margin-top:8px">Calling from</label>
        <input class="dial" id="from" inputmode="numeric" value="${esc(S.phone)}" placeholder="10-digit number" aria-label="Calling from number">
        <div class="presets">${PRESETS.map(([n, p]) => `<button type="button" data-preset="${p}" class="${p && p === S.phone ? 'on' : ''}">${n}</button>`).join('')}</div>
        <span class="st" style="margin-top:6px">${S.status === 'ended' ? 'Call ended · saved to the family\'s "My calls"' : 'Waiting for calls back on this number too'}</span>
        <div class="ctrl" style="margin-top:auto"><button class="cbtn go" id="dial" aria-label="Call">${icon('phone', '#fff', 22, 2)}</button></div>
        <span class="small" style="color:#9FB5A6">Call</span>`;
    }
    const label = { connecting: 'Connecting…', speaking: 'Vana Saakshi is speaking…', listening: 'Listening… speak now', waiting: 'Thinking…', idle: 'Your turn: speak, type or use the keypad', ended: 'Call ended' }[S.status] || '';
    return `<span class="small" style="color:#9FB5A6">${S.kind === 'callback' ? 'Call from Vana Saakshi' : 'Toll-free · voice only'}</span>
      <span class="ring">${icon('phone', '#E9B98F', 30, 1.8)}</span>
      <span class="who">${S.kind === 'callback' ? 'Vana Saakshi' : 'Vana Saakshi'}</span><span class="num">${fmt.phone(S.phone)}</span>
      <span class="tmr" id="tmr">Connected · 0:00</span>
      <span class="wave ${S.status === 'speaking' ? 'on' : S.status === 'listening' ? 'listen' : ''}" aria-hidden="true">${[14, 28, 40, 22, 34, 18, 30, 12].map((h, i) => `<span style="animation-delay:${i * 0.12}s"></span>`).join('')}</span>
      <span class="st">${label}${S.buffered ? `<br><b style="color:#E9B98F">Typed: ${esc(S.buffered)}</b>` : ''}</span>
      <div class="keypad" role="group" aria-label="Keypad">${'123456789*0#'.split('').map(k => `<button type="button" data-key="${k}">${k}</button>`).join('')}</div>
      <div class="ctrl">
        <button class="cbtn ${S.autoMic ? 'on' : ''}" id="auto" title="${S.autoMic ? 'Auto-listen on' : 'Auto-listen off'}" aria-label="Toggle auto listen" ${VS.voice.canListen() ? '' : 'disabled'}>${icon(S.autoMic ? 'mic' : 'mute', '#F2EBDD', 20)}</button>
        <button class="cbtn end" id="hang" aria-label="End call">${icon('end', '#fff', 24, 2)}</button>
        <button class="cbtn ${VS.voice.muted ? '' : 'on'}" id="spk" title="Speaker" aria-label="Toggle speaker">${icon('speaker', '#F2EBDD', 20)}</button>
      </div>`;
  }

  function emptyTranscript() {
    const tips = {
      family: ['Press the green call button.', 'Say: <i>"I want papers for my family\'s land."</i>', 'Answer each question and say <i>"yes"</i> after each read-back.', 'If speech fails twice, use the keypad.', 'At the end say <i>"yes, submit"</i> to get a claim number.'],
      witness: ['Call from an elder\'s number (Maadhan or Kethi).', 'Say: <i>"I want to give witness for a land claim."</i>', 'Give the claim number, e.g. <i>2041</i>.', 'Answer the questions. The AI never tells you the answers.', 'The match score appears on the right.'],
      callbacks: ['Officers\' actions (like fixing a field visit) make Vana Saakshi call the family.', 'Pick a ringing callback on the right and answer it.', 'Or keep this page open with the family\'s number: it rings by itself.']
    }[S.tab];
    return `<div style="margin:auto;max-width:420px;text-align:center;color:var(--muted)"><p class="serif" style="font-size:26px;color:var(--ink);margin:0 0 10px">How to try it</p><ol style="text-align:left;line-height:1.9;font-size:15px;padding-left:20px;margin:0">${tips.map(t => `<li>${t}</li>`).join('')}</ol></div>`;
  }

  function itemHTML(it) {
    if (it.who === 'ai') return `<div class="msg-ai"><span class="b">AI</span><span class="x">${esc(it.text)}${it.native ? `<small style="opacity:.85">${esc(it.native)}</small>` : ''}<small>${fmt.time(it.at)}</small></span></div>`;
    if (it.who === 'me') return `<div class="msg-me">${esc(it.text)}<small>${S.kind === 'witness' && S.witness && S.witness.name ? esc(S.witness.name) : 'Caller'} · ${fmt.time(it.at)}</small></div>`;
    const ic = { ok: 'check', warn: 'flag', danger: 'phone', big: 'lock' }[it.type] || 'clock';
    return `<div class="ev ${it.type || ''}">${icon(ic, 'currentColor', 15, 2.2)}${esc(it.text)}</div>`;
  }

  function sidePanel() {
    if (S.tab === 'callbacks' && !S.callId) {
      return `<span class="label">Callbacks waiting</span>
        <p class="small muted" style="margin:0">Vana Saakshi calls families automatically whenever their claim moves. If not answered, it tries 3 times, then sends an SMS and alerts the FRC member.</p>
        ${S.queue.length ? `<ul class="list">${S.queue.map(c => `<li style="align-items:flex-start">${ico('out', 'terracotta', 17)}<span style="flex-grow:1;min-width:0"><b style="font-size:14px">${esc(c.reason)}</b><span class="small muted" style="display:block">${esc(c.claimId)} · ${fmt.phone(c.phone)} · ${fmt.rel(c.createdAt)}</span></span><button class="btn primary sm" data-answer="${c.id}" data-ph="${c.phone}">Answer</button></li>`).join('')}</ul>`
          : `<div class="note">No callbacks waiting. Try: sign in as the <b>Field officer</b> and fix a visit date, or let two witnesses call for a claim.</div>`}`;
    }
    if (S.witness || S.kind === 'witness') return witnessPanel();
    if (S.kind === 'claim' || Object.keys(S.form).length || S.filed) return formPanel();
    if (S.kind === 'callback') return `<span class="label">Why this call</span><div class="note"><b>${esc(S.ringing0 ? S.ringing0.reason : 'Status update')}</b> for ${esc(S.claimId || '')}. Every step of the claim triggers a call like this, in the family's language.</div>`;
    return `<span class="label">What the line can do</span>
      <ul class="list">${[['land', 'forest', 'File a land claim', '"I want papers for my land"'], ['clock', 'terracotta', 'Hear claim status', '"What happened to my claim?"'], ['users', 'green', 'Give witness', '"I want to give witness"'], ['phone', 'red', 'Emergency', '"A snake bit my son"'], ['scheme', 'amber', 'Schemes & prices', '"Which schemes can I get?"'], ['shield', 'indigo', 'Complaints', '"I want to make a complaint"']].map(([i, t, a, b]) => `<li>${ico(i, t, 17)}<span><b style="font-size:14px;display:block">${a}</b><span class="small muted">${b}</span></span></li>`).join('')}</ul>
      <p class="small muted" style="margin:auto 0 0">No smartphone, no reading needed. Danger words like "snake" or "bleeding" always go to emergency first.</p>`;
  }

  function formPanel() {
    const f = S.form || {}, n = f.neighbours || {};
    const val = k => ['north', 'east', 'south', 'west'].includes(k) ? n[k] : f[k];
    const firstMissing = CLAIM_FIELDS.findIndex(([k]) => val(k) === undefined || val(k) === null);
    return `<span class="label">Form A · filled live</span>
      <div>${CLAIM_FIELDS.map(([k, l], i) => {
        const v = val(k);
        const mark = v !== undefined && v !== null ? icon('check', '#1E7A46', 16, 2.2) : `<span class="pend ${i === firstMissing && S.callId ? 'now' : ''}"></span>`;
        return `<div class="mrow"><span class="gr"><span class="k">${l}</span><span class="v">${v !== undefined && v !== null ? esc(Array.isArray(v) ? v.join(', ') : v) : '<span class="muted" style="font-weight:400">—</span>'}</span></span>${mark}</div>`;
      }).join('')}</div>
      ${S.filed ? `<div class="card dark" style="padding:16px;box-shadow:none"><span class="label" style="color:#E9B98F">Filed & sealed</span><p class="serif" style="font-size:30px;margin:4px 0">${esc(S.filed)}</p><span class="small" style="color:#C9D5CC">Sent to the village FRC · visible to officers · in the family portal for ${fmt.phone(S.phone)}</span></div>
        <div class="stack" style="gap:8px;margin-top:auto"><a class="btn primary" href="#/login?phone=${S.phone}">Open family portal →</a><a class="btn ghost" href="#/login?phone=9000000002">Open FRC dashboard →</a></div>` : ''}`;
  }

  function witnessPanel() {
    const w = S.witness || {};
    const scored = typeof w.score === 'number';
    return `<span class="label">Witness check</span>
      ${S.claimId ? `<p class="small muted" style="margin:0">For claim <b style="color:var(--ink)">${esc(S.claimId)}</b>. Only the name and place were told — never the answers.</p>` : '<p class="small muted" style="margin:0">Waiting for the claim number…</p>'}
      ${w.name ? `<div>${[['Name', w.name], ['Age', w.age], ['Village', w.village], ['How they know the family', w.relation]].filter(x => x[1]).map(([k, v]) => `<div class="mrow"><span class="gr"><span class="k">${k}</span><span class="v">${esc(v)}</span></span></div>`).join('')}</div>` : ''}
      ${scored ? `<div style="display:flex;align-items:baseline;gap:10px"><span class="serif" style="font-size:46px;line-height:1;color:${w.score >= 4 ? '#1E7A46' : w.score >= 3 ? '#8A5A12' : '#B42318'}">${w.score} / ${w.total}</span><span class="small muted">answers match the claim</span></div>
        <div>${(w.answers || []).map(a => `<div class="mrow"><span class="gr"><span class="k">${esc(a.q)}</span><span class="v">${esc(a.said)}</span></span>${a.match ? icon('check', '#1E7A46', 16, 2.2) : icon('x', '#B42318', 16, 2.2)}</div>`).join('')}</div>
        <span class="label">Identity checks</span>
        <div class="stack" style="gap:6px;font-size:14px">${(w.identity || []).map(c => `<span style="display:flex;gap:8px;align-items:center">${c.ok ? icon('check', '#1E7A46', 16, 2.2) : icon('x', '#B42318', 16, 2.2)}${esc(c.label)}</span>`).join('')}</div>
        ${(w.flags || []).length ? `<div class="note" style="background:var(--amber-bg);color:var(--amber)"><b>Flags for the officer:</b> ${w.flags.map(esc).join(' · ')}</div>` : ''}
        <div class="note" style="margin-top:auto"><b style="color:var(--ink)">Sent to the field officer</b> for an in-person check. Officers decide, not the AI.</div>` : ''}`;
  }

  function wire() {
    $$('[data-tab]', app).forEach(b => b.onclick = () => {
      if (S.callId) return toast('Finish or end the current call first', true);
      S.tab = b.dataset.tab;
      if (S.tab === 'witness') S.phone = '9486033120';
      if (S.tab === 'family') S.phone = '9843012345';
      S.items = []; S.form = {}; S.witness = null; S.filed = null; S.kind = null; S.status = 'idle';
      if (S.tab === 'callbacks') loadQueue();
      draw();
    });
    $$('[data-preset]', app).forEach(b => b.onclick = () => { S.phone = b.dataset.preset || ('97' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0')); draw(); });
    const from = $('#from', app); if (from) from.oninput = () => { S.phone = from.value.replace(/\D/g, '').slice(-10); };
    const dial = $('#dial', app); if (dial) dial.onclick = startCall;
    const hang = $('#hang', app); if (hang) hang.onclick = () => endCall(true);
    const ans = $('#answer', app); if (ans) ans.onclick = () => answer(S.ringing);
    const dec = $('#decline', app); if (dec) dec.onclick = decline;
    const auto = $('#auto', app); if (auto) auto.onclick = () => { S.autoMic = !S.autoMic; if (!S.autoMic) VS.voice.stop(); draw(); };
    const spk = $('#spk', app); if (spk) spk.onclick = () => { VS.voice.muted = !VS.voice.muted; if (VS.voice.muted) speechSynthesis.cancel(); draw(); };
    $$('[data-key]', app).forEach(b => b.onclick = () => sendInput({ digit: b.dataset.key }));
    $$('[data-answer]', app).forEach(b => b.onclick = async () => {
      S.phone = b.dataset.ph;
      const cb = S.queue.find(c => c.id === b.dataset.answer);
      answer(cb);
    });
    const f = $('#sayf', app);
    if (f) f.onsubmit = e => { e.preventDefault(); const v = $('#say', app).value.trim(); if (v) { $('#say', app).value = ''; sendInput({ text: v }); } };
    const mic = $('#mic', app); if (mic) mic.onclick = () => { if (S.status === 'listening') { VS.voice.stop(); } else listenOnce(); };
  }

  function scrollDown() { const m = $('#msgs', app); if (m) m.scrollTop = m.scrollHeight; }
  function setStatus(st) { S.status = st; if (S.callId || S.ringing) { const ph = $('.phone', app); if (ph) { ph.innerHTML = phoneBody(); wire(); tick(); } const mic = $('#mic', app); if (mic) mic.classList.toggle('live', st === 'listening'); } }
  function addItems(arr) {
    S.items.push(...arr);
    const m = $('#msgs', app);
    if (m) { if (S.items.length === arr.length) m.innerHTML = ''; m.insertAdjacentHTML('beforeend', arr.map(itemHTML).join('')); scrollDown(); }
  }
  function refreshSide() { const sp = $('.sidep', app); if (sp) { sp.innerHTML = sidePanel(); wire(); } }
  function tick() {
    const t = $('#tmr', app);
    if (t && S.startedAt) { const s = Math.floor((Date.now() - S.startedAt) / 1000); t.textContent = 'Connected · ' + fmt.dur(s); }
  }

  async function startCall() {
    if (String(S.phone).length !== 10) return toast('Enter a 10-digit number to call from', true);
    S.items = []; S.form = {}; S.witness = null; S.filed = null; S.kind = null; S.claimId = null;
    S.status = 'connecting'; S.startedAt = Date.now();
    try {
      const r = await api('POST', '/api/phone/call', { phone: S.phone, lang: VS.state.lang });
      S.callId = r.callId;
      draw();
      timerInt = setInterval(tick, 1000);
      await handle(r);
    } catch (e) { S.status = 'idle'; S.callId = null; toast(e.message, true); draw(); }
  }

  async function sendInput(body) {
    if (!S.callId || S.status === 'waiting') return;
    VS.voice.stop(); speechSynthesis.cancel();
    if (body.text) addItems([{ who: 'me', text: body.text, at: new Date().toISOString() }]);
    setStatus('waiting');
    try {
      const r = await api('POST', `/api/phone/${S.callId}/input`, body);
      if (r.buffered !== undefined && !r.say) { S.buffered = r.buffered; setStatus('idle'); return; }
      if (body.digit !== undefined) addItems([{ who: 'me', text: 'Pressed ' + (S.buffered ? S.buffered + ' #' : body.digit), at: new Date().toISOString() }]);
      S.buffered = '';
      await handle(r);
    } catch (e) { toast(e.message, true); if (/ended/.test(e.message)) finish(); else setStatus('idle'); }
  }

  async function handle(r) {
    const events = (r.events || []).map(e => ({ who: 'event', text: e.text, type: e.type }));
    if (r.form) S.form = r.form;
    if (r.witness) S.witness = r.witness;
    if (r.claimId) S.claimId = r.claimId;
    const filedEv = (r.events || []).find(e => e.type === 'big');
    if (filedEv && r.claimId) S.filed = r.claimId;
    const kindEv = (r.events || []).find(e => /^Understood:/.test(e.text));
    if (kindEv) S.kind = /land claim/.test(kindEv.text) ? 'claim' : /witness/.test(kindEv.text) ? 'witness' : 'other';
    if (r.state && r.state.startsWith('claim')) S.kind = 'claim';
    if (r.state && r.state.startsWith('w_')) S.kind = 'witness';
    const english = r.sayEnglish || r.say;
    addItems(events.concat(r.say ? [{ who: 'ai', text: english, native: r.sayEnglish ? r.say : '', at: new Date().toISOString() }] : []));
    refreshSide();
    S.lastSay = r.say;
    setStatus('speaking');
    await VS.voice.speak(r.say);
    if (!alive || !S.callId) return;
    if (r.done) return endCall(false);
    if (S.autoMic && VS.voice.canListen() && r.expect !== 'digits') listenOnce();
    else setStatus('idle');
  }

  async function listenOnce() {
    if (!S.callId) return;
    setStatus('listening');
    const live = document.createElement('div');
    live.className = 'msg-me'; live.style.opacity = '.55'; live.textContent = '…';
    const m = $('#msgs', app); if (m) { m.appendChild(live); scrollDown(); }
    const text = await VS.voice.listen({ onPartial: t => { live.textContent = t || '…'; scrollDown(); } });
    live.remove();
    if (!alive || !S.callId) return;
    if (text && text.trim()) sendInput({ text: text.trim() });
    else { setStatus('idle'); }
  }

  async function endCall(byUser) {
    VS.voice.stop(); speechSynthesis.cancel();
    const id = S.callId;
    if (id) {
      try { await api('POST', `/api/phone/${id}/hangup`); } catch (e) { /* already ended */ }
      addItems([{ who: 'event', text: byUser ? 'You ended the call · saved to "My calls"' : 'Call ended · saved to the family\'s "My calls"', type: 'ok' }]);
    }
    finish();
  }
  function finish() {
    S.callId = null; S.status = 'ended'; S.startedAt = null; clearInterval(timerInt);
    const ph = $('.phone', app); if (ph) { ph.innerHTML = phoneBody(); wire(); }
    const inp = $('#say', app); if (inp) { inp.disabled = true; inp.placeholder = 'Call ended'; }
    if (S.tab === 'callbacks') loadQueue();
  }

  // ---- incoming callbacks
  async function poll() {
    if (S.callId || S.ringing || !/^\d{10}$/.test(S.phone)) return;
    try {
      const r = await api('GET', '/api/phone/incoming?phone=' + S.phone);
      if (r.callback && !S.callId && alive) { S.ringing = r.callback; ringStop = ring(); draw(); }
    } catch (e) { /* offline */ }
  }
  async function loadQueue() {
    try { const r = await api('GET', '/api/phone/queue'); S.queue = r.callbacks; refreshSide(); } catch (e) { /* */ }
  }
  async function answer(cb) {
    if (!cb) return;
    if (ringStop) ringStop(); ringStop = null;
    S.ringing = null; S.ringing0 = cb; S.items = []; S.form = {}; S.witness = null; S.filed = null; S.kind = 'callback'; S.claimId = cb.claimId;
    S.status = 'connecting'; S.startedAt = Date.now();
    try {
      const r = await api('POST', `/api/phone/callback/${cb.id}/answer`);
      S.callId = r.callId; S.kind = 'callback';
      draw(); timerInt = setInterval(tick, 1000);
      await handle(r);
    } catch (e) { toast(e.message, true); S.status = 'idle'; draw(); }
  }
  async function decline() {
    if (ringStop) ringStop(); ringStop = null;
    const cb = S.ringing; S.ringing = null;
    try { const r = await api('POST', `/api/phone/callback/${cb.id}/decline`); toast(r.callback.status === 'missed' ? 'Missed 3 times: SMS sent and FRC member alerted' : 'Declined · Vana Saakshi will try again'); } catch (e) { /* */ }
    draw();
  }
  function ring() {
    let stop = false;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const beep = (t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 440; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.start(t); o.stop(t + 0.4); };
      const loop = () => { if (stop) return ctx.close(); const t = ctx.currentTime; beep(t); beep(t + 0.5); setTimeout(loop, 2200); };
      loop();
    } catch (e) { /* no audio */ }
    return () => { stop = true; };
  }

  draw();
  if (S.tab === 'callbacks') loadQueue();
  pollInt = setInterval(poll, 3000); poll();
  VS.cleanup = () => {
    alive = false; clearInterval(timerInt); clearInterval(pollInt); if (ringStop) ringStop(); VS.voice.stop();
    if (S.callId) api('POST', `/api/phone/${S.callId}/hangup`).catch(() => {});
  };
}, {});

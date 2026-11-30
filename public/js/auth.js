/* Getting started: splash, language, sign in, create account, verify OTP */

VS.route('/', (app) => {
  app.innerHTML = `<a class="splash bg-dark" href="#/language" aria-label="Start Vana Saakshi">
    <span class="top"><span>FOREST RIGHTS ACT · 2006</span><span>BUILT FOR BHARAT</span></span>
    <span class="mid">
      <span class="logo"><i></i><i></i><img src="img/logo-light.svg" alt=""></span>
      <span style="display:flex;flex-direction:column;align-items:center;gap:14px">
        <span class="name">Vana Saakshi<span style="color:#E9B98F">.</span></span>
        <span class="tag">Your land. Your voice. Your proof.</span>
        <span class="lead">Forest families file, prove and track their land claims — just by speaking.</span>
      </span>
    </span>
    <span style="display:flex;flex-direction:column;align-items:center;gap:14px;margin-bottom:64px">
      <span class="loadbar"><span></span></span>
      <span style="font-size:15px;color:#C9D5CC">Tap anywhere to begin</span>
    </span>
  </a>`;
  const t = setTimeout(() => {
    const u = VS.state.user;
    VS.go(u && VS.state.token ? VS.homeFor(u.role) : localStorage.getItem('vs.lang') ? '#/login' : '#/language');
  }, 2800);
  VS.cleanup = () => clearTimeout(t);
});

VS.route('/language', (app) => {
  let sel = VS.state.lang;
  const draw = () => {
    app.innerHTML = `<div class="screen bg-light">
    <header class="topbar"><div class="in">${brand('#/')}<span class="step-tag">STEP I OF III · LANGUAGE</span></div></header>
    <main class="page" style="max-width:1080px">
      ${title('Choose your <em>language</em>', 'The app will speak and listen in this language. You can change it later.')}
      <div class="langs" role="radiogroup" aria-label="Language">
        ${VS.LANGS.map(([code, native, eng, font]) => `<button type="button" role="radio" aria-checked="${code === sel}" class="lang ${code === sel ? 'on' : ''}" data-code="${code}">
          <span class="ck">✓</span><span class="n" style="font-family:'${font}',var(--sans)${code === 'en' ? ';font-size:30px;font-weight:400' : ''}">${native}</span><span class="e">${eng}</span></button>`).join('')}
      </div>
      <div class="between" style="border-top:1px solid var(--line-2);padding-top:22px">
        <span class="small muted">Selected: <b style="color:var(--ink)">${VS.LANGS.find(l => l[0] === sel)[2]}</b>${sel !== 'en' ? ' · screens stay in English in this prototype; voice uses your language' : ''}</span>
        <button class="btn primary lg" id="go">Continue →</button>
      </div>
    </main></div>`;
    $$('.lang', app).forEach(b => b.onclick = () => { sel = b.dataset.code; draw(); });
    $('#go', app).onclick = () => {
      VS.state.lang = sel; localStorage.setItem('vs.lang', sel);
      VS.go(VS.state.user && VS.state.token ? VS.homeFor(VS.state.user.role) : '#/login');
    };
  };
  draw();
});

function authFrame(step, inner) {
  return `<div class="screen bg-light">
    <header class="topbar"><div class="in">${brand('#/')}<span class="step-tag">${step}</span></div></header>
    <div class="center"><div class="auth">${inner}</div></div></div>`;
}

const DEMO_ACCOUNTS = [
  ['FRC member', '9000000002'], ['Field officer', '9000000003'],
  ['SDLC officer', '9000000007'], ['DLC officer', '9000000004'], ['Admin', '9000000001']
];

VS.route('/login', (app, params) => {
  app.innerHTML = authFrame('STEP II OF III · SIGN IN', `
    <div class="tabs2" role="tablist"><a role="tab" aria-selected="true" class="on" href="#/login">Sign in</a><a role="tab" aria-selected="false" href="#/signup">Create account</a></div>
    ${title('Welcome <em>back</em>', 'Enter your mobile number to sign in.')}
    <form id="f" class="stack" novalidate>
      <div class="field"><label for="phone">Mobile number</label>
        <div class="input"><span class="pre">+91</span><input id="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="11" placeholder="98430 12345" value="${esc(params.phone || '')}"></div>
        <span class="hint">We'll send a 6-digit code by SMS and also read it out.</span></div>
      <div id="err" class="error hidden" role="alert"></div>
      <button class="btn primary lg block" id="send">Send OTP</button>
    </form>
    <p class="small" style="margin:0;text-align:center;color:var(--muted)">New family? <a href="#/signup" style="font-weight:600">Create an account</a> · or just call <b>${VS.state.config.tollFree}</b><br>Officers: sign in with the number your district admin gave you.</p>
    ${VS.state.config.demo ? `<details class="demo-acc">
      <summary><span>${icon('key', '#1E3B2C', 16, 2)}Demo accounts for judges</span><span class="chev">${icon('chevron', '#6B6250', 16, 2)}</span></summary>
      <button type="button" class="demo-btn fam" data-p="9843012345"><span class="demo-av">S</span><span class="demo-tx"><b>Family · Sanchay</b><span>98430 12345 · filed claim VS-1001 by phone</span></span>${icon('arrow', '#1E3B2C', 16, 2)}</button>
      <div class="demo-grid">${DEMO_ACCOUNTS.map(([n, p]) => `<button type="button" class="demo-btn" data-p="${p}"><b>${n}</b><span>${p.slice(0, 5)} ${p.slice(5)}</span></button>`).join('')}</div>
      <p class="demo-hint">Tap an account: the number and the code are filled in for you.</p>
      ${VS.local ? `<div class="demo-foot"><span>Live demo · data is saved in this browser only</span><a href="#" id="resetdemo">Reset demo data</a></div>` : ''}</details>` : ''}`);
  const rd = $('#resetdemo', app);
  if (rd) rd.onclick = async e => { e.preventDefault(); if (!confirm('Reset all demo data in this browser?')) return; await api('POST', '/api/demo/reset'); VS.signOut(true); toast('Demo data reset'); };
  const phone = $('#phone', app);
  $$('[data-p]', app).forEach(b => b.onclick = () => { phone.value = b.dataset.p; $('#f', app).requestSubmit(); });
  $('#f', app).onsubmit = async e => {
    e.preventDefault();
    const btn = $('#send', app); btn.disabled = true;
    try {
      const r = await api('POST', '/api/auth/otp', { phone: phone.value });
      sessionStorage.setItem('vs.otp', JSON.stringify({ phone: r.phone, demoOtp: r.demoOtp }));
      VS.go('#/verify');
    } catch (err) {
      $('#err', app).textContent = err.message; $('#err', app).classList.remove('hidden'); btn.disabled = false;
    }
  };
});

VS.route('/signup', (app) => {
  app.innerHTML = authFrame('STEP II OF III · CREATE ACCOUNT', `
    <div class="tabs2" role="tablist"><a role="tab" aria-selected="false" href="#/login">Sign in</a><a role="tab" aria-selected="true" class="on" href="#/signup">Create account</a></div>
    ${title('Create your <em>account</em>', 'For families. See your claim, calls and alerts in one place.')}
    <form id="f" class="stack" novalidate>
      <div class="field"><label for="name">Full name</label><div class="input"><input id="name" autocomplete="name" placeholder="e.g. Lakshmi"></div></div>
      <div class="field"><label for="phone">Mobile number</label><div class="input"><span class="pre">+91</span><input id="phone" type="tel" inputmode="numeric" maxlength="11" placeholder="98430 12345"></div>
        <span class="hint">Use the same number you call the toll-free line from. Your calls and claims appear here.</span></div>
      <div id="err" class="error hidden" role="alert"></div>
      <button class="btn accent lg block" id="reg">Register</button>
    </form>
    <p class="small" style="margin:0;text-align:center;color:var(--muted)">Already have an account? <a href="#/login" style="font-weight:600">Sign in</a></p>
    <div class="note small" style="display:flex;gap:10px;align-items:flex-start">${icon('key', '#6B6250', 16, 2)}<span><b style="color:var(--ink)">Officers:</b> you don't need to register. Your district admin gives you your sign-in number. Just use <a href="#/login">Sign in</a>.</span></div>`);
  $('#f', app).onsubmit = async e => {
    e.preventDefault();
    const btn = $('#reg', app); btn.disabled = true;
    try {
      const r = await api('POST', '/api/auth/signup', { name: $('#name', app).value, phone: $('#phone', app).value });
      sessionStorage.setItem('vs.otp', JSON.stringify({ phone: r.phone, demoOtp: r.demoOtp }));
      VS.go('#/verify');
    } catch (err) { $('#err', app).textContent = err.message; $('#err', app).classList.remove('hidden'); btn.disabled = false; }
  };
});

VS.route('/verify', (app) => {
  const pend = JSON.parse(sessionStorage.getItem('vs.otp') || 'null');
  if (!pend) return VS.go('#/login');
  const spoken = pend.demoOtp ? pend.demoOtp.split('').join(', ') : '';
  app.innerHTML = authFrame('STEP III OF III · VERIFY', `
    ${title('Enter the <em>code</em>', `Sent to ${fmt.phone(pend.phone)} · <a href="#/login">Change</a>`)}
    <form id="f" class="stack" novalidate>
      <div class="otp" role="group" aria-label="6-digit code">${[0, 1, 2, 3, 4, 5].map(i => `<input inputmode="numeric" maxlength="1" aria-label="Digit ${i + 1}" data-i="${i}">`).join('')}</div>
      ${pend.demoOtp ? `<div style="display:flex;gap:12px;align-items:center;background:var(--sand);border-radius:10px;padding:12px 14px">
        <button type="button" class="playbtn" id="read" aria-label="Read the code aloud" style="width:38px;height:38px;border-radius:19px">${icon('speaker', '#FBF7EE', 18, 2)}</button>
        <span class="small" style="color:var(--muted);flex-grow:1">Demo: no SMS gateway yet, so your code <b style="color:var(--ink);letter-spacing:2px">${pend.demoOtp}</b> is filled in for you.</span>
        <button type="button" class="btn ghost sm" id="fill">Fill again</button></div>` : ''}
      <div id="err" class="error hidden" role="alert"></div>
      <button class="btn primary lg block" id="ok">Verify &amp; continue</button>
    </form>`);
  const boxes = $$('.otp input', app);
  boxes.forEach((b, i) => {
    b.oninput = () => { b.value = b.value.replace(/\D/g, '').slice(-1); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); if (boxes.every(x => x.value)) $('#f', app).requestSubmit(); };
    b.onkeydown = e => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); };
    b.onpaste = e => { const d = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); if (d.length === 6) { e.preventDefault(); d.split('').forEach((c, j) => boxes[j].value = c); $('#f', app).requestSubmit(); } };
  });
  boxes[0].focus();
  if (pend.demoOtp) {
    // Demo: type the code into the boxes one digit at a time
    pend.demoOtp.split('').forEach((c, j) => setTimeout(() => { if (!boxes[j].value) boxes[j].value = c; (boxes[j + 1] || $('#ok', app)).focus(); }, 180 + j * 90));
  }
  if ($('#read', app)) $('#read', app).onclick = () => VS.voice.speak('Your code is ' + spoken);
  if ($('#fill', app)) $('#fill', app).onclick = () => { pend.demoOtp.split('').forEach((c, j) => boxes[j].value = c); $('#ok', app).focus(); };
  $('#f', app).onsubmit = async e => {
    e.preventDefault();
    const otp = boxes.map(b => b.value).join('');
    if (otp.length < 6) return;
    try {
      const r = await api('POST', '/api/auth/verify', { phone: pend.phone, otp });
      sessionStorage.removeItem('vs.otp');
      VS.setSession(r.token, r.user);
      VS.go(VS.homeFor(r.user.role));
    } catch (err) {
      $('#err', app).textContent = err.message; $('#err', app).classList.remove('hidden');
      boxes.forEach(b => b.value = ''); boxes[0].focus();
    }
  };
});

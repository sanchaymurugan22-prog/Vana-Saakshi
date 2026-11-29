/* Boot: load server config, then route */
(async function boot() {
  // Use the Node server if there is one; otherwise (static hosting like Firebase) run the backend in the browser
  let serverOk = false;
  try {
    const res = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) { VS.state.config = await res.json(); serverOk = true; }
  } catch (e) { /* no server */ }
  if (!serverOk) {
    try {
      await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = 'js/offline.js'; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
      VS.local = true;
      VS.state.config = await api('GET', '/api/config');
    } catch (e) {
      document.getElementById('app').innerHTML = '<div style="padding:40px;font-family:sans-serif">Vana Saakshi could not start. Please reload the page.</div>';
      return;
    }
  }
  // refresh the signed-in user (role or approval may have changed)
  if (VS.state.token) {
    try { const r = await api('GET', '/api/me'); VS.setSession(VS.state.token, r.user); } catch (e) { /* signOut handled in api() */ }
  }
  window.addEventListener('hashchange', VS.render);
  VS.render();
})();

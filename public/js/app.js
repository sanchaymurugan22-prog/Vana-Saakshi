/* Boot: load server config, then route */
VS.build = (document.querySelector('meta[name="vs-build"]') || {}).content || 'dev';

// "Update available" popup: checks version.json, which changes on every deploy
let updateShown = false;
async function checkForUpdate() {
  if (updateShown || VS.build === 'dev') return;
  try {
    const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return;
    const v = await res.json();
    if (v.build && v.build !== VS.build) showUpdate();
  } catch (e) { /* offline: try later */ }
}
function showUpdate() {
  updateShown = true;
  const el = document.createElement('div');
  el.className = 'update-pop';
  el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-label', 'Update available');
  el.innerHTML = `<span class="up-ic">${icon('up', '#FBF7EE', 20, 2.2)}</span>
    <span class="up-tx"><b>Update available</b><span>A new version of Vana Saakshi is ready.</span></span>
    <button class="btn light sm" id="up-now">Update now</button><button class="up-x" aria-label="Later">${icon('x', '#C9D5CC', 20, 1.8)}</button>`;
  document.body.appendChild(el);
  el.querySelector('#up-now').onclick = async () => {
    el.querySelector('#up-now').textContent = 'Updating…';
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) { /* none */ }
    const u = new URL(location.href); u.searchParams.set('u', Date.now());
    location.replace(u.pathname + u.search + location.hash);
  };
  el.querySelector('.up-x').onclick = () => { el.remove(); setTimeout(() => { updateShown = false; }, 10 * 60000); };
}
setInterval(checkForUpdate, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
window.addEventListener('focus', checkForUpdate);

(async function boot() {
  // Use the Node server if there is one; otherwise (static hosting like Firebase) run the backend in the browser
  let serverOk = false;
  try {
    const res = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) { VS.state.config = await res.json(); serverOk = true; }
  } catch (e) { /* no server */ }
  if (!serverOk) {
    try {
      await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = 'js/offline.js?v=' + VS.build; s.onload = resolve; s.onerror = reject; document.head.appendChild(s); });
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
  setTimeout(checkForUpdate, 3000);
})();

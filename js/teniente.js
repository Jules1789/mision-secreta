/* Página del teniente: decidir qué pruebas salen en la pantalla. Pensada para el celular, a una mano. */
(function () {
  'use strict';
  const { call, isDemo } = window.Espia;
  const $ = (id) => document.getElementById(id);
  const KEY = 'espia-lt';
  const POLL_MS = 10000; // nunca más seguido que cada 8 s

  const store = {
    get() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* sin almacenamiento: pedirá la clave otra vez */ } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
  };

  let lkey = '';
  let pending = [], counts = {};
  let focusId = null;   // tras deshacer, vuelve a mostrar esa prueba primero
  let last = null;      // última decisión, para deshacer {id}
  let shown = null;     // id de la prueba que se está mostrando
  let seq = 0, applied = 0, inflight = 0, timer = null;

  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 2600);
  }
  const show = (id) => { ['vLogin', 'vApp'].forEach((v) => { $(v).hidden = v !== id; }); $('loading').hidden = true; };
  const current = () => pending.find((p) => p.id === focusId) || pending[0] || null;

  function lock(on) {
    $('photo').classList.toggle('wait', on);
    document.querySelectorAll('[data-s], #btnAlias').forEach((b) => { b.disabled = on; });
  }

  function render() {
    const c = current();
    $('cnt').textContent = pending.length;
    $('cntLbl').textContent = pending.length === 1 ? 'pendiente' : 'pendientes';
    $('empty').hidden = !!c; $('card').hidden = !c;
    $('btnUndo').hidden = !last;
    if (!c) return;
    const av = c.kind === 'avatar';
    if (shown !== c.id) { // otra prueba: oculta la anterior y bloquea los botones hasta que cargue la nueva
      shown = c.id; lock(true);
      const img = $('photo'), done = () => { if (shown === c.id) lock(false); };
      img.onload = done; img.onerror = done;
      if (img.getAttribute('src') === c.url) done(); else img.src = c.url;
    }
    $('photo').alt = av ? 'Selfie de avatar' : 'Prueba de la misión';
    $('mission').textContent = av ? 'Selfie para el avatar' : c.missionText;
    $('alias').textContent = c.alias;
    $('table').textContent = c.table ? ' · ' + c.table : '';
    const b = $('badge'); b.hidden = !c.legendary; b.textContent = c.mult > 1 ? 'LEGENDARIA ×' + c.mult : 'LEGENDARIA';
    $('actMision').hidden = av; $('actAvatar').hidden = !av;
  }

  function apply(r, n) {
    if (n < applied) return; // respuesta vieja: ya hay una más reciente
    applied = n; pending = r.pending || []; counts = r.counts || {};
    if (focusId && !pending.some((p) => p.id === focusId)) focusId = null;
    render();
  }

  async function run(action, data) {
    const n = ++seq; inflight++;
    const r = await call(action, Object.assign({ lkey }, data || {}));
    inflight--;
    if (r && r.ok) apply(r, n);
    else if (r && r.error === 'Clave incorrecta') { store.clear(); show('vLogin'); $('errLogin').textContent = 'La clave ya no es válida.'; }
    else toast((r && r.error) || 'No se pudo completar. Inténtalo de nuevo.');
    return r;
  }

  function decide(status) {
    const c = current(); if (!c || $('photo').classList.contains('wait')) return;
    const prev = last, pos = pending.indexOf(c);
    last = { id: c.id }; focusId = null;
    pending = pending.filter((p) => p.id !== c.id); // pasa sola a la siguiente
    render();
    run('spy_lt_decide', { id: c.id, status }).then((r) => {
      if (r && r.ok) return;
      if (!pending.some((p) => p.id === c.id)) pending.splice(Math.min(pos, pending.length), 0, c); // no se decidió: vuelve
      focusId = c.id; last = prev; render();
    });
  }

  function undo() {
    if (!last) return;
    const id = last.id; last = null; focusId = id;
    run('spy_lt_decide', { id, status: 'pendiente' }).then((r) => {
      if (!(r && r.ok)) last = { id }; // falló: se puede reintentar
      focusId = pending.some((p) => p.id === id) ? id : null; render();
    });
    $('btnUndo').hidden = true;
  }

  function poll() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!document.hidden && !$('vApp').hidden && !inflight) await run('spy_lt_queue');
      poll();
    }, POLL_MS);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('vApp').hidden && !inflight) run('spy_lt_queue'); });

  async function enter(key, fromForm) {
    const r = await call('spy_lt_login', { lkey: key });
    if (!r || !r.ok) {
      show('vLogin');
      $('errLogin').textContent = fromForm || (r && r.error !== 'Clave incorrecta') ? ((r && r.error) || 'No se pudo entrar') : '';
      if (!fromForm && r && /^(Clave incorrecta|Los novios)/.test(r.error || '')) store.clear();
      else if (!fromForm) $('inKey').value = key; // sin conexión: conserva la clave y deja reintentar
      return false;
    }
    lkey = key; store.set(key); show('vApp');
    await run('spy_lt_queue'); poll();
    return true;
  }

  function tab(name) {
    const rev = name === 'rev';
    $('paneRev').hidden = !rev; $('paneIns').hidden = rev;
    $('tabRev').setAttribute('aria-selected', rev); $('tabIns').setAttribute('aria-selected', !rev);
  }

  $('fLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const k = $('inKey').value.trim();
    if (!k) { $('errLogin').textContent = 'Escribe la clave.'; return; }
    $('btnLogin').disabled = true; $('errLogin').textContent = '';
    await enter(k, true);
    $('btnLogin').disabled = false;
  });
  document.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => decide(b.dataset.s)));
  $('btnUndo').addEventListener('click', undo);
  $('btnAlias').addEventListener('click', async () => {
    const c = current(); if (!c) return;
    const r = await run('spy_lt_alias', { id: c.id }); // la cola no trae ids de agente: el servidor lo busca por la foto
    if (r && r.ok) toast('Alias cambiado');
  });
  $('tabRev').addEventListener('click', () => tab('rev'));
  $('tabIns').addEventListener('click', () => tab('ins'));
  $('btnOut').addEventListener('click', () => { store.clear(); clearTimeout(timer); lkey = ''; pending = []; last = null; $('inKey').value = ''; show('vLogin'); });

  if (isDemo()) { const f = document.createElement('div'); f.className = 'demo-flag'; f.textContent = 'MODO DEMOSTRACIÓN'; document.body.appendChild(f); }
  const saved = store.get();
  if (saved) enter(saved, false); else show('vLogin');
})();

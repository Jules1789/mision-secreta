/* Panel de los novios: control del juego, fotos, misiones, agentes, ajustes e impresión. */
(function () {
  'use strict';
  const { call, esc, si, firstName, qrSvg, guestUrl, isDemo } = window.Espia;
  const $ = (id) => document.getElementById(id);
  const PIN_KEY = 'espia-pin' + (isDemo() ? '-demo' : '');
  let key = '';
  let data = null;
  let missionsDraft = null;
  let dirty = false;
  let cfgDirty = false;

  const TEXTS = [
    { t: 'Misión: alto secreto', a: 'Agente: tú, sí, tú. Nadie puede conocer tus misiones.', f: 'Al terminar la boda, el cuartel general (los novios) revisará tus pruebas. Esta tarjeta se autodestruirá… o acabará de recuerdo en un cajón.' },
    { t: 'Misión: confidencial', a: 'Agente: el destino te ha elegido. Ni una palabra a tu mesa.', f: 'Entrega tus pruebas antes del final de la noche. El cuartel general sabrá recompensarte.' }
  ];

  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 3000); }
  const fmtTime = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); };
  const demoQ = () => (isDemo() ? '?demo' : '');

  /* ---------- Entrada ---------- */
  async function login(pin, remember) {
    const r = await call('spy_admin_all', { key: pin });
    if (!r.ok) return r.error || 'No se pudo entrar';
    key = pin;
    try { if (remember) localStorage.setItem(PIN_KEY, pin); sessionStorage.setItem(PIN_KEY, pin); } catch (e) {}
    $('login').hidden = true; $('hq').hidden = false;
    load(r);
    return '';
  }
  $('formLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button'); b.disabled = true;
    $('errLogin').textContent = await login($('pin').value.trim(), $('remember').checked);
    b.disabled = false;
  });
  $('btnOut').addEventListener('click', () => { try { localStorage.removeItem(PIN_KEY); sessionStorage.removeItem(PIN_KEY); } catch (e) {} location.reload(); });
  $('btnReload').addEventListener('click', () => refresh(true));

  async function refresh(showToast) {
    const r = await call('spy_admin_all', { key });
    if (r.ok) { load(r); if (showToast) toast('Datos al día'); } else toast(r.error);
  }
  async function act(action, payload, okMsg) {
    const r = await call(action, Object.assign({ key }, payload));
    if (!r.ok) { toast(r.error || 'No se pudo guardar'); return false; }
    load(r); if (okMsg) toast(okMsg); return true;
  }

  /* ---------- Pestañas ---------- */
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (dirty && !confirm('Tienes cambios sin guardar en Misiones. ¿Salir sin guardar?')) return;
    if (dirty) { dirty = false; missionsDraft = null; renderMissions(); }
    document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tab').forEach((t) => { t.hidden = t.id !== 't-' + b.dataset.tab; });
    if (b.dataset.tab === 'imprimir') renderPrint();
  });

  /* ---------- Carga general ---------- */
  function load(r) {
    data = r;
    const c = r.config;
    $('hqTitle').textContent = c.spyTitle || 'Misión: alto secreto';
    $('lnkGuest').href = './' + demoQ();
    $('lnkScreen').href = 'pantalla.html' + demoQ();
    $('lnkFolder').hidden = !r.folderUrl; $('lnkFolder').href = r.folderUrl || '#';
    renderSummary(); renderPhotos(); if (!dirty) renderMissions(); renderAgents(); if (!cfgDirty) renderSettings();
    if (!$('t-imprimir').hidden) renderPrint();
  }

  function renderSummary() {
    const c = data.config;
    setSwitch($('swOpen'), si(c.spyOpen), si(c.spyOpen) ? 'Abierta: los agentes pueden subir fotos' : 'Cerrada: ya no se aceptan fotos');
    setSwitch($('swReveal'), si(c.spyReveal), si(c.spyReveal) ? 'La pantalla muestra qué misión cumplió cada foto' : 'Secreto: la pantalla no dice la misión');
    const valid = data.photos.filter((p) => p.status !== 'rechazada');
    const missionsDone = data.ranking.reduce((s, r) => s + r.done, 0);
    const assigned = data.agents.reduce((s, a) => s + a.missions.length, 0);
    $('kpis').innerHTML = [
      [data.agents.length, 'agentes en juego'], [valid.length, 'pruebas recibidas'],
      [missionsDone + ' / ' + assigned, 'misiones cumplidas'], [data.ranking.filter((r) => r.complete).length, 'agentes con todo cumplido']
    ].map((k) => '<div class="kpi"><b>' + k[0] + '</b><small>' + k[1] + '</small></div>').join('');
    $('rankEmpty').hidden = data.ranking.length > 0;
    $('rankFull').innerHTML = data.ranking.slice(0, 15).map((r) => '<li><span class="n">' + esc(r.fullName || r.name) + ' <small>· ' + esc(r.table || 'sin mesa') + ' · ' + r.done + '/' + r.total + (r.complete ? ' 🏆' : '') + '</small></span><b>' + r.score + '</b></li>').join('');
    const last = data.photos.slice(0, 12);
    $('lastEmpty').hidden = last.length > 0;
    $('lastPhotos').innerHTML = last.map((p) => '<img src="' + esc(p.thumb) + '" alt="" loading="lazy" data-id="' + p.id + '">').join('');
  }
  function setSwitch(el, on, txt) { el.classList.toggle('on', on); el.querySelector('small').textContent = txt; el.setAttribute('aria-pressed', String(on)); }
  $('swOpen').addEventListener('click', () => act('spy_admin_config', { config: { spyOpen: si(data.config.spyOpen) ? 'no' : 'si' } }, 'Listo'));
  $('swReveal').addEventListener('click', () => {
    const on = !si(data.config.spyReveal);
    if (on && !confirm('¿Revelar las misiones? La pantalla en vivo mostrará qué misión cumplió cada foto.')) return;
    act('spy_admin_config', { config: { spyReveal: on ? 'si' : 'no' } }, on ? '¡Misiones reveladas!' : 'Misiones en secreto otra vez');
  });

  /* ---------- Fotos ---------- */
  function renderPhotos() {
    const sel = $('fMission'), cur = sel.value;
    sel.innerHTML = '<option value="">Todas las misiones</option>' + data.missions.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.text.slice(0, 60)) + '</option>').join('');
    sel.value = cur;
    const st = $('fFilter').value, mi = sel.value;
    const list = data.photos.filter((p) => (!st || p.status === st) && (!mi || p.mission === mi));
    $('fCount').textContent = list.length + ' foto' + (list.length === 1 ? '' : 's');
    $('photos').innerHTML = list.map((p) => {
      const badge = p.status === 'oculta' ? '<span class="badge">oculta</span>' : p.status === 'rechazada' ? '<span class="badge red">rechazada</span>' : '';
      return '<div class="ph ' + p.status + '"><img src="' + esc(p.thumb) + '" alt="" loading="lazy" data-id="' + p.id + '">' +
        '<div class="meta"><b>' + esc(p.name) + badge + '</b><span class="muted" style="color:var(--on-night-soft)">' + esc(p.table || 'sin mesa') + ' · ' + fmtTime(p.ts) + ' · ' + p.pts + ' pts</span><em>' + esc(p.missionText) + '</em></div>' +
        '<div class="acts">' +
        (p.status !== 'ok' ? '<button data-st="ok" data-id="' + p.id + '">✓ Aprobar</button>' : '') +
        (p.status !== 'oculta' ? '<button data-st="oculta" data-id="' + p.id + '">🙈 Ocultar</button>' : '') +
        (p.status !== 'rechazada' ? '<button data-st="rechazada" data-id="' + p.id + '">✕ Rechazar</button>' : '') +
        (p.drive ? '<a href="' + esc(p.drive) + '" target="_blank" rel="noopener">Drive ↗</a>' : '') + '</div></div>';
    }).join('') || '<p class="muted">No hay fotos con ese filtro.</p>';
  }
  $('fFilter').addEventListener('change', renderPhotos);
  $('fMission').addEventListener('change', renderPhotos);
  $('photos').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-st]');
    if (b) { b.disabled = true; act('spy_admin_photo', { ids: [b.dataset.id], status: b.dataset.st }); }
  });
  document.addEventListener('click', (e) => {
    const img = e.target.closest('img[data-id]'); if (!img) return;
    const p = data.photos.find((x) => x.id === img.dataset.id); if (!p) return;
    const lb = $('lightbox'); lb.querySelector('img').src = p.url; lb.querySelector('.cap').textContent = p.name + ' · ' + (p.missionText || ''); lb.hidden = false;
  });
  $('lightbox').addEventListener('click', () => { $('lightbox').hidden = true; });

  /* ---------- Misiones ---------- */
  function renderMissions() {
    const list = missionsDraft || data.missions;
    const uses = {};
    data.agents.forEach((a) => a.missions.forEach((id) => { uses[id] = (uses[id] || 0) + 1; }));
    const cats = Array.from(new Set(list.map((m) => m.cat).concat(['Emoción', 'Divertido', 'Detalle', 'Familia'])));
    $('mCount').textContent = list.filter((m) => m.active).length + ' activas de ' + list.length;
    $('mlist').innerHTML = '<datalist id="cats">' + cats.map((c) => '<option value="' + esc(c) + '">').join('') + '</datalist>' +
      list.map((m, i) => '<div class="mrow' + (m.active ? '' : ' off') + '" data-i="' + i + '">' +
        '<input class="input cat" list="cats" data-f="cat" value="' + esc(m.cat) + '" aria-label="Categoría">' +
        '<input class="input txt" data-f="text" value="' + esc(m.text) + '" aria-label="Misión">' +
        '<input class="input" type="number" min="1" max="100" data-f="pts" value="' + m.pts + '" aria-label="Puntos" title="Puntos">' +
        '<label><input type="checkbox" data-f="active"' + (m.active ? ' checked' : '') + '> Activa <span class="use">· ' + (uses[m.id] || 0) + ' agentes</span></label>' +
        '<button class="del" data-del="' + i + '" title="Eliminar" aria-label="Eliminar">🗑</button></div>').join('');
  }
  function draft() { if (!missionsDraft) missionsDraft = data.missions.map((m) => Object.assign({}, m)); dirty = true; $('btnSaveM').disabled = false; return missionsDraft; }
  $('mlist').addEventListener('input', (e) => {
    const row = e.target.closest('.mrow'); const f = e.target.dataset.f; if (!row || !f) return;
    const m = draft()[+row.dataset.i];
    m[f] = f === 'active' ? e.target.checked : f === 'pts' ? parseInt(e.target.value, 10) || 0 : e.target.value;
    if (f === 'active') { row.classList.toggle('off', !m.active); $('mCount').textContent = missionsDraft.filter((x) => x.active).length + ' activas de ' + missionsDraft.length; }
  });
  $('mlist').addEventListener('click', (e) => {
    const d = e.target.closest('[data-del]'); if (!d) return;
    const list = draft(); const m = list[+d.dataset.del];
    if (data.agents.some((a) => a.missions.includes(m.id)) && !confirm('Esta misión ya la tienen algunos agentes. Mejor desactívala. ¿Eliminarla de todas formas?')) return;
    list.splice(+d.dataset.del, 1); renderMissions();
  });
  $('btnAddM').addEventListener('click', () => {
    draft().unshift({ id: '', cat: 'Divertido', text: '', pts: 10, active: true }); renderMissions();
    const first = $('mlist').querySelector('.txt'); if (first) first.focus();
  });
  $('btnSaveM').addEventListener('click', async () => {
    $('btnSaveM').disabled = true;
    const ok = await act('spy_admin_missions', { missions: missionsDraft || data.missions }, 'Misiones guardadas');
    if (ok) { missionsDraft = null; dirty = false; renderMissions(); } else $('btnSaveM').disabled = false;
  });
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- Agentes ---------- */
  function renderAgents() {
    const q = $('aSearch').value.trim().toLowerCase();
    const byId = {}; data.missions.forEach((m) => { byId[m.id] = m; });
    const doneBy = {};
    data.photos.forEach((p) => { if (p.status !== 'rechazada') (doneBy[p.agent] = doneBy[p.agent] || new Set()).add(p.mission); });
    const list = data.agents.filter((a) => !q || (a.name + ' ' + a.table).toLowerCase().includes(q)).sort((x, y) => String(x.table).localeCompare(String(y.table), 'es', { numeric: true }) || x.name.localeCompare(y.name));
    $('aCount').textContent = list.length + ' agente' + (list.length === 1 ? '' : 's');
    $('agents').innerHTML = list.map((a) => {
      const d = doneBy[a.id] || new Set();
      return '<tr><td><b>' + esc(a.name) + '</b>' + (a.id.indexOf('w-') === 0 ? ' <span class="badge">sin lista</span>' : '') + '</td><td>' + esc(a.table || '—') + '</td><td>' +
        a.missions.map((id) => '<div class="ms' + (d.has(id) ? ' ok' : '') + '">' + (d.has(id) ? '✓ ' : '○ ') + esc((byId[id] || { text: id }).text) + '</div>').join('') +
        '</td><td><b>' + a.score + '</b></td><td><button class="btn ghost sm" data-re="' + esc(a.id) + '" title="Cambia las misiones que aún no cumple">Cambiar misiones</button></td></tr>';
    }).join('') || '<tr><td colspan="5" class="muted">Aún no hay agentes.</td></tr>';
  }
  $('aSearch').addEventListener('input', renderAgents);
  $('agents').addEventListener('click', (e) => {
    const b = e.target.closest('[data-re]'); if (!b) return;
    if (!confirm('¿Darle otras misiones a este agente? Se conservan las que ya cumplió.')) return;
    act('spy_admin_reassign', { agent: b.dataset.re }, 'Misiones cambiadas');
  });

  /* ---------- Ajustes ---------- */
  function renderSettings() {
    const f = $('formCfg'), c = data.config;
    Array.from(f.elements).forEach((el) => {
      if (!el.name) return;
      if (el.type === 'checkbox') el.checked = si(c[el.name]); else el.value = c[el.name] || '';
    });
  }
  $('formCfg').addEventListener('input', () => { cfgDirty = true; });
  $('formCfg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cfg = {};
    Array.from(e.target.elements).forEach((el) => { if (el.name) cfg[el.name] = el.type === 'checkbox' ? (el.checked ? 'si' : 'no') : el.value.trim(); });
    const n = parseInt(cfg.spyPerAgent, 10);
    if (!(n >= 1 && n <= 10)) { $('errCfg').textContent = 'Misiones por agente: entre 1 y 10.'; return; }
    $('errCfg').textContent = '';
    cfgDirty = false;
    act('spy_admin_config', { config: cfg }, 'Ajustes guardados');
  });

  /* ---------- Imprimir ---------- */
  function renderPrint() {
    if (!data) return;
    const url = guestUrl(data.config) + demoQ();
    $('pUrl').textContent = url;
    const fmt = $('pFormat').value, n = Math.max(1, Math.min(300, parseInt($('pCount').value, 10) || 1));
    const tx = TEXTS[+$('pText').value] || TEXTS[0];
    const title = +$('pText').value === 0 && data.config.spyTitle ? data.config.spyTitle : tx.t;
    const qr = qrSvg(url, { margin: 1, bg: '#fbf6ec', fg: '#2a241c' });
    const couple = [data.config.name1, data.config.name2].filter(Boolean).join(' & ');
    const card = '<div class="pcard ' + (fmt === 'tent' ? 'tent' : '') + '"><span class="st">CLASIFICADO</span>' +
      '<div class="ey">EXPEDIENTE CONFIDENCIAL' + (couple ? ' · ' + esc(couple.toUpperCase()) : '') + '</div>' +
      '<h2>🕵️ ' + esc(title) + '</h2><p>' + esc(tx.a) + '</p>' +
      '<div class="qrbox">' + qr + '</div><div class="hint">Escanea con tu cámara y recibe tus misiones</div>' +
      '<p>Tómales foto sin que te cachen y súbelas ahí mismo. No necesitas descargar nada.</p>' +
      '<p class="fine">' + esc(tx.f) + '</p></div>';
    const area = $('printArea');
    area.className = 'print-preview' + (fmt === 'tent' ? ' tent' : '');
    area.innerHTML = new Array(Math.min(n, fmt === 'tent' ? 60 : 300)).fill(card).join('');
  }
  ['pFormat', 'pCount', 'pText'].forEach((id) => $(id).addEventListener('input', renderPrint));
  $('btnPrint').addEventListener('click', () => { renderPrint(); window.print(); });

  /* ---------- Arranque ---------- */
  (async function () {
    if (isDemo()) {
      const f = document.createElement('div'); f.className = 'demo-flag'; f.textContent = 'DEMOSTRACIÓN · clave 1234'; document.body.appendChild(f);
    }
    let saved = '';
    try { saved = sessionStorage.getItem(PIN_KEY) || localStorage.getItem(PIN_KEY) || ''; } catch (e) {}
    if (saved) { const err = await login(saved, false); if (err) { try { localStorage.removeItem(PIN_KEY); sessionStorage.removeItem(PIN_KEY); } catch (e) {} } }
    setInterval(() => { if (key && !document.hidden && !dirty) refresh(false); }, 30000);
  })();
})();

/* Página del agente: identificarse, intro, identidad secreta, misiones y pruebas.
   La pantalla de identidad vive en js/identidad.js y la intro en js/briefing.js. */
(function () {
  'use strict';
  const { call, esc, si, firstName, shrink, isDemo } = window.Espia;
  const $ = (id) => document.getElementById(id);
  const KEY = 'espia-agente' + (isDemo() ? '-demo' : '');

  let cfg = {};
  let found = null;       // invitación encontrada {id,label,members}
  let lookup = {};        // cómo la encontramos {phone|name}
  let chosen = null;      // integrante elegido
  let state = null;       // respuesta del servidor con agente y misiones
  let pendingMission = null;
  const uploading = {};   // misión → true mientras sube
  const failed = {};      // misión → dataURL que no se pudo subir

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* sin almacenamiento: tendrá que identificarse otra vez */ } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
  };

  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms || 3200);
  }

  function show(step) {
    ['stepPhone', 'stepName', 'stepWho', 'stepId', 'stepGame'].forEach((s) => { $(s).hidden = s !== step; });
    $('btnLogout').hidden = step !== 'stepGame';
    window.scrollTo(0, 0);
  }

  function applyConfig(c) {
    if (!c) return;
    cfg = Object.assign(cfg, c);
    $('title').textContent = cfg.spyTitle || 'Misión: alto secreto';
    const couple = [cfg.name1, cfg.name2].filter(Boolean).join(' & ');
    $('couple').textContent = couple ? 'Boda de ' + couple : '';
    $('couple').hidden = !couple;
    $('intro').textContent = cfg.spyIntro || '';
    $('prize').textContent = cfg.spyPrize || '';
    $('hashtag').textContent = cfg.hashtag || '';
    document.title = (cfg.spyTitle || 'Misión secreta');
  }

  /* ---------- Paso 1: buscar invitación ---------- */
  async function doLookup(data, errEl) {
    errEl.textContent = '';
    const r = await call('spy_lookup', data);
    if (!r.ok) { errEl.textContent = r.error || 'Algo falló'; return; }
    applyConfig(r.config);
    if (!r.guest) {
      if (data.phone) { errEl.textContent = 'Ese celular no está en la lista. Búscate por nombre.'; return 'nophone'; }
      errEl.textContent = 'No te encontramos con ese nombre.';
      $('walkin').hidden = !r.walkins;
      return;
    }
    found = r.guest; lookup = data;
    renderMembers();
    show('stepWho');
  }

  $('formPhone').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = $('phone').value.replace(/\D/g, '');
    if (d.length < 10) { $('errPhone').textContent = 'Escribe los 10 dígitos de tu celular.'; return; }
    busy($('btnPhone'), true);
    const res = await doLookup({ phone: d }, $('errPhone'));
    busy($('btnPhone'), false);
    if (res === 'nophone') setTimeout(() => { show('stepName'); $('name').focus(); }, 1400);
  });
  $('formName').addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = $('name').value.trim();
    if (n.length < 3) { $('errName').textContent = 'Escribe tu nombre y apellido.'; return; }
    const b = e.target.querySelector('button'); busy(b, true);
    await doLookup({ name: n }, $('errName'));
    busy(b, false);
  });
  $('toName').addEventListener('click', (e) => { e.preventDefault(); show('stepName'); $('name').focus(); });
  $('toPhone').addEventListener('click', (e) => { e.preventDefault(); show('stepPhone'); });
  $('whoBack').addEventListener('click', (e) => { e.preventDefault(); found = null; show('stepPhone'); });
  $('btnWalkin').addEventListener('click', async () => {
    const n = $('name').value.trim();
    if (n.length < 2) { $('errName').textContent = 'Escribe tu nombre.'; return; }
    busy($('btnWalkin'), true);
    await join({ walkin: true, name: n, table: $('walkTable').value }, $('errName'));
    busy($('btnWalkin'), false);
  });

  /* ---------- Paso 2: elegir integrante ---------- */
  function renderMembers() {
    $('whoTitle').textContent = found.label ? found.label : '¿Quién eres?';
    $('nameMissing').hidden = true;
    $('errWho').textContent = '';
    $('members').innerHTML = found.members.map((m) => {
      const label = m.name || 'Soy ' + m.placeholder.toLowerCase();
      return '<button class="member" data-i="' + m.i + '"><span class="av">' + esc((m.name || '?').charAt(0)) + '</span><span>' + esc(label) +
        (m.joined ? '<small>Ya tiene misiones · entrar de nuevo</small>' : '') + '</span></button>';
    }).join('');
  }
  $('members').addEventListener('click', (e) => {
    const b = e.target.closest('.member'); if (!b) return;
    chosen = found.members.find((m) => m.i === +b.dataset.i);
    if (!chosen.name) { $('nameMissing').hidden = false; $('memberName').focus(); return; }
    join({ gid: found.id, i: chosen.i, memberName: chosen.name }, $('errWho'));
  });
  $('btnMember').addEventListener('click', () => {
    const n = $('memberName').value.trim();
    if (n.length < 2) { $('errWho').textContent = 'Escribe tu nombre.'; return; }
    join({ gid: found.id, i: chosen.i, memberName: n }, $('errWho'));
  });

  async function join(data, errEl) {
    errEl.textContent = '';
    const r = await call('spy_join', Object.assign({}, lookup, data));
    if (!r.ok) { errEl.textContent = r.error || 'Algo falló'; return; }
    store.set({ agent: r.agent.id, token: r.agent.token });
    $('welcome').hidden = false;
    $('welcome').innerHTML = '🕵️ <b>Agente ' + esc(firstName(r.agent.name)) + ', estas son tus misiones.</b> Nadie de tu mesa puede saberlas: si alguien se asoma, toca <b>Ocultar</b>.';
    await entrar(r, true);
  }

  /* ---------- Intro (primera vez por agente) e identidad ---------- */
  const introKey = (id) => 'espia-intro-' + id;
  function introVista(id) { try { return localStorage.getItem(introKey(id)) === '1'; } catch (e) { return false; } }
  function marcarIntro(id) { try { localStorage.setItem(introKey(id), '1'); } catch (e) { /* sin almacenamiento: la verá otra vez */ } }

  // Recién identificado: intro (solo la primera vez en este celular) → identidad si falta → misiones.
  // Con sesión guardada se salta la intro. Briefing filtra las fotos que no sean https/data:image.
  async function entrar(r, recienLlegado) {
    state = r; applyConfig(r.config);
    if (recienLlegado && !introVista(r.agent.id)) {
      show(null);
      await Briefing.mostrar(document.body, { nombre: firstName(r.agent.name), novios: [cfg.name1, cfg.name2].filter(Boolean), fotos: cfg.spyIntroPhotos || [], conPerfil: !r.agent.needsProfile });
      marcarIntro(r.agent.id);
    }
    if (state.agent.needsProfile) return identidad(true);
    render(state); show('stepGame');
  }

  async function identidad(primera) {
    const s = store.get(); if (!s || !state) return;
    show('stepId');
    const r = await Identidad.abrir({ estado: state, sesion: s, primera });
    if (r === 'sesion') { store.clear(); location.reload(); return; }
    if (r && r.ok) { state = r; if (!primera) toast('✅ Identidad guardada'); }
    render(state); show('stepGame');
  }
  $('btnIdentity').addEventListener('click', () => identidad(false));

  /* ---------- Paso 3: misiones ---------- */
  const ESTADOS = { pendiente: 'En revisión', ok: 'En pantalla', privada: 'Válida 🔒', rechazada: 'Rechazada' };
  const esLegendaria = (m) => Number(m.mult || 1) > 1;

  function render(r) {
    state = r;
    applyConfig(r.config);
    const a = r.agent;
    $('hudAv').innerHTML = Avatar.svg(Identidad.paraMostrar(a), 56);
    $('agentAlias').textContent = a.alias || 'Agente secreto';
    $('agentName').textContent = 'Agente ' + firstName(a.name);
    $('agentTable').textContent = [a.table, a.place ? 'lugar ' + a.place + ' de ' + a.agents : ''].filter(Boolean).join(' · ');
    $('score').textContent = a.score;
    // En modo instante los puntos pendientes ya están en el marcador; en modo aprobar todavía no.
    const pend = a.pending > 0;
    $('pending').hidden = !pend;
    $('pending').textContent = !pend ? '' : cfg.spyPointsMode === 'aprobar' ? '(+' + a.pending + ' por confirmar)' : '(incluye ' + a.pending + ' por confirmar)';
    const aviso = Identidad.avisoSelfie(a.avatar);
    $('selfieChip').textContent = aviso; $('selfieChip').hidden = !aviso;
    // El contador y el trofeo solo cuentan las misiones normales; las legendarias son extra
    const normales = r.missions.filter((m) => !esLegendaria(m));
    const done = normales.filter((m) => m.done).length;
    $('bar').style.width = (normales.length ? (done / normales.length) * 100 : 0) + '%';
    $('doneTxt').textContent = done + ' de ' + normales.length + ' misiones cumplidas' + (done && done === normales.length ? ' 🏆' : '');
    const open = si(cfg.spyOpen);
    $('closed').hidden = open;
    const orden = r.missions.filter(esLegendaria).concat(normales);
    let n = 0;
    $('missions').innerHTML = orden.map((m) => {
      const leg = esLegendaria(m);
      const titulo = leg ? 'Misión legendaria' : 'Misión ' + (++n);
      const lista = m.photos.length ? '<ul class="thumbs" aria-label="Tus pruebas">' + m.photos.map((p) => {
        const st = ESTADOS[p.status] ? p.status : 'pendiente';
        return '<li class="st-' + st + '"><button type="button" class="thumb" data-full="' + esc(p.url) + '" aria-label="Ver tu prueba (' + ESTADOS[st] + ')"><img src="' + esc(p.url) + '" alt="" loading="lazy"></button>' +
          '<span class="chip st-' + st + '">' + ESTADOS[st] + '</span></li>';
      }).join('') + '</ul>' : '';
      const sello = m.done ? '<span class="done-stamp">Cumplida</span>' : '';
      const thumbs = lista || sello ? '<div class="proofs">' + lista + sello + '</div>' : '';
      const up = uploading[m.id] ? '<p class="uploading"><span class="spin"></span>Enviando prueba al cuartel general…</p>' : '';
      const fail = failed[m.id] && !uploading[m.id] ? '<p class="uploading fail">No se pudo enviar. <button class="btn sm red" data-retry="' + esc(m.id) + '">Reintentar</button></p>' : '';
      const dis = uploading[m.id] ? ' disabled' : '';
      const acts = open ? '<div class="acts">' +
        '<button class="btn ' + (leg ? 'red' : 'dark') + '" data-cam="' + esc(m.id) + '"' + dis + '>📷 ' + (m.done ? 'Otra foto' : 'Tomar foto') + '</button>' +
        '<button class="btn ghost" data-gal="' + esc(m.id) + '"' + dis + '>🖼️ De mi galería</button></div>' : '';
      return '<article class="mission' + (leg ? ' legend' : '') + (m.done ? ' done' : '') + '">' +
        (leg ? '<span class="legend-stamp">Legendaria ×' + esc(m.mult) + '</span>' : '') +
        '<div class="top"><span>' + titulo + (m.cat && !(leg && /^legendaria$/i.test(m.cat)) ? ' · ' + esc(m.cat) : '') + '</span><span class="pts">' + esc(m.pts) + ' pts</span></div>' +
        '<p class="txt">' + esc(m.text) + '</p>' +
        (m.when ? '<p class="when"><b>Cuándo:</b> ' + esc(m.when) + '</p>' : '') +
        thumbs + up + fail + acts + '</article>';
    }).join('');
    const rk = r.ranking;
    $('board').hidden = !(rk && rk.length);
    if (rk) $('rank').innerHTML = rk.map((x) => '<li class="' + (x.me ? 'me' : '') + '"><span class="rk-av" aria-hidden="true">' + Avatar.svg(x.avatar, 30, { publico: true }) + '</span><span class="n">' + esc(x.alias || 'Agente secreto') + (x.table ? ' <small>· ' + esc(x.table) + '</small>' : '') + '</span><b>' + esc(x.score) + '</b></li>').join('');
  }

  $('missions').addEventListener('click', (e) => {
    const cam = e.target.closest('[data-cam]'), gal = e.target.closest('[data-gal]'), retry = e.target.closest('[data-retry]'), img = e.target.closest('[data-full]');
    if (cam) { pendingMission = cam.dataset.cam; $('fileCam').value = ''; $('fileCam').click(); }
    if (gal) { pendingMission = gal.dataset.gal; $('fileGal').value = ''; $('fileGal').click(); }
    if (retry) send(retry.dataset.retry, failed[retry.dataset.retry]);
    if (img) openLightbox(img.dataset.full);
  });
  ['fileCam', 'fileGal'].forEach((id) => $(id).addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = ''; // elegir la misma foto otra vez vuelve a funcionar
    if (!f || !pendingMission) return;
    const mid = pendingMission; pendingMission = null;
    let data;
    try { data = await shrink(f, 2048, 0.86); } catch (err) { toast(err.message); return; }
    send(mid, data);
  }));

  async function send(mid, data) {
    const s = store.get(); if (!s) return;
    const antes = (state.missions.find((m) => m.id === mid) || {}).done;
    uploading[mid] = true; delete failed[mid]; render(state);
    const extra = isDemo() ? { thumb: await thumbOf(data) } : {};
    const r = await call('spy_upload', Object.assign({ agent: s.agent, token: s.token, mission: mid, data }, extra), { tries: 1 }); // un solo intento: reintentar podría duplicar la foto en Drive (la tarjeta ofrece "Reintentar")
    delete uploading[mid];
    if (r.ok) {
      render(r);
      const pts = (r.missions.find((m) => m.id === mid) || {}).pts || 0;
      if (antes) toast('✅ ¡Prueba recibida! Esta misión ya contaba: no suma otra vez.', 4200);
      else if (cfg.spyPointsMode === 'aprobar') toast('✅ ¡Prueba recibida! Sumará ' + pts + ' pts cuando el teniente la apruebe.', 4200);
      else toast('✅ ¡Prueba recibida! +' + pts + ' pts por confirmar.', 4200);
    }
    else if (r.error === 'sesion') { store.clear(); location.reload(); }
    else { failed[mid] = data; render(state); toast(r.error || 'No se pudo enviar la foto'); }
  }
  function thumbOf(dataUrl) {
    return new Promise((res) => { const i = new Image(); i.onload = () => { const k = 480 / Math.max(i.width, i.height); const c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .7)); }; i.src = dataUrl; });
  }

  $('btnHide').addEventListener('click', () => {
    const on = !document.body.classList.contains('hiding');
    document.body.classList.toggle('hiding', on);
    $('btnHide').textContent = on ? '👀 Mostrar' : '🙈 Ocultar';
    $('btnHide').setAttribute('aria-pressed', String(on));
  });
  $('btnLogout').addEventListener('click', () => {
    if (!confirm('¿Salir de este agente? Tus misiones y fotos no se pierden: puedes volver a entrar con tu celular.')) return;
    store.clear(); location.reload();
  });

  function openLightbox(src) {
    const lb = $('lightbox'), img = new Image();
    img.alt = 'Tu prueba'; img.src = src.replace(/=w\d+$/, '=w1600');
    lb.querySelector('.lb-img').replaceChildren(img);
    lb.querySelector('.cap').textContent = ''; lb.hidden = false;
  }
  $('lightbox').addEventListener('click', () => { $('lightbox').hidden = true; });

  // Instrucciones para agentes
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-howto]')) return;
    const d = $('howto');
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  });
  $('howto').addEventListener('click', (e) => { if (e.target === $('howto')) $('howto').close(); });

  function busy(b, on) { b.disabled = on; if (on) { b.dataset.t = b.textContent; b.textContent = 'Un momento…'; } else if (b.dataset.t) b.textContent = b.dataset.t; }

  // Cada minuto: puntos, ranking y si ya cerró el juego
  setInterval(async () => {
    const s = store.get();
    if (!s || !state || document.hidden || Object.keys(uploading).length || $('stepGame').hidden) return;
    const r = await call('spy_me', s, { tries: 1 });
    if (r.ok) render(r);
  }, 60000);

  /* ---------- Arranque ---------- */
  (async function start() {
    if (isDemo()) { const f = document.createElement('div'); f.className = 'demo-flag'; f.textContent = 'DEMOSTRACIÓN'; document.body.appendChild(f); }
    const s = store.get();
    if (s) {
      const r = await call('spy_me', s);
      if (r.ok) { $('loading').hidden = true; await entrar(r, false); return; }
      if (r.error === 'sesion') store.clear();
    }
    const r = await call('spy_lookup', {});
    if (r.config) applyConfig(r.config);
    show('stepPhone');
    $('loading').hidden = true;
  })();
})();

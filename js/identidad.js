/* Pantalla "Tu identidad secreta": alias (con 🎲) y avatar del agente.
   Identidad.abrir({estado, sesion, primera}) -> Promise<estado nuevo | null (canceló) | 'sesion' (sesión vencida)>.
   Usa los elementos de index.html (#idEditor, #alias, #btnDice, #btnIdSave…), Avatar.editor y Espia.call. */
(function () {
  'use strict';
  const { call } = window.Espia;
  const $ = (id) => document.getElementById(id);

  let actual = null; // apertura en curso: {estado, sesion, elegido, subida, resolver, ocupado}

  /* ---- Selfie guardada en este celular (para verla sin esperar a Drive) ---- */
  const claveSelfie = (agente) => 'espia-selfie-' + agente;
  function selfieLocal(agente, f) {
    try {
      const v = JSON.parse(localStorage.getItem(claveSelfie(agente)) || 'null');
      return v && v.f === f ? v.foto : '';
    } catch (e) { return ''; }
  }
  function guardarSelfie(agente, f, foto) {
    try { localStorage.setItem(claveSelfie(agente), JSON.stringify({ f, foto })); } catch (e) { /* sin espacio: se verá la de Drive */ }
  }
  // Avatar para dibujar en el propio celular: con la selfie local si la tenemos
  function paraMostrar(agente) {
    const av = agente && agente.avatar;
    if (!av || av.s !== 'b') return av || null;
    const foto = selfieLocal(agente.id, av.f);
    return foto ? Object.assign({}, av, { foto }) : av;
  }

  // Aviso del estado de la selfie (en revisión hasta que el teniente la apruebe)
  function avisoSelfie(av) {
    if (!av || av.s !== 'b') return '';
    if (av.st === 'ok') return '';
    if (av.st === 'rechazada') return 'Tu selfie no pasó la revisión. Toma otra o elige otro estilo; mientras, en la pantalla saldrás con un emblema.';
    return '📷 Tu selfie está en revisión. Mientras, en la pantalla saldrás con un emblema.';
  }

  function tabActual() {
    const tabs = [...$('idEditor').querySelectorAll('.av-tab')];
    const i = tabs.findIndex((t) => t.getAttribute('aria-pressed') === 'true');
    return ['a', 'b', 'c'][i] || 'a';
  }

  function ocupado(on) {
    if (!actual) return;
    actual.ocupado = on;
    const b = $('btnIdSave');
    // Mientras se guarda tampoco se puede cancelar: el resultado siempre llega a esta apertura
    b.disabled = on; $('btnDice').disabled = on; $('btnIdCancel').disabled = on; $('btnAzar').disabled = on;
    if (on) { b.dataset.t = b.textContent; b.textContent = 'Un momento…'; } else if (b.dataset.t) b.textContent = b.dataset.t;
  }

  function terminar(valor) {
    const a = actual; actual = null;
    if (a) a.resolver(valor);
  }

  async function guardar() {
    const a = actual; if (!a || a.ocupado) return;
    const err = $('errId'); err.textContent = '';
    const alias = $('alias').value.replace(/\s+/g, ' ').trim();
    if (alias.length < 2) { err.textContent = 'Escribe un alias de al menos 2 letras.'; $('alias').focus(); return; }
    let av = a.elegido;
    if (tabActual() === 'b' && (!av || av.s !== 'b')) { err.textContent = 'Primero toma tu selfie.'; return; }
    if (!av) av = { s: 'a', h: 'fedora', g: 'oscuros', x: 'bigote', c: '#7a5c3a' };
    ocupado(true);
    try {
      const yo = a.estado.agent;
      if (av.s === 'b' && av.foto) {
        // Selfie nueva: primero se sube (queda en revisión) y luego se guarda el perfil con su archivo
        if (!a.subida || a.subida.foto !== av.foto) {
          const r = await call('spy_profile_selfie', { agent: a.sesion.agent, token: a.sesion.token, data: av.foto, h: av.h, g: av.g }, { tries: 1 }); // un solo intento: reintentar podría duplicar la selfie en Drive
          if (actual !== a) return;
          if (!r.ok) { if (r.error === 'sesion') return terminar('sesion'); err.textContent = r.error || 'No se pudo subir tu selfie.'; return; }
          a.estado = r;
          a.subida = { foto: av.foto, f: r.agent.avatar && r.agent.avatar.f };
          if (a.subida.f) guardarSelfie(yo.id, a.subida.f, av.foto);
        }
        const st = (a.estado.agent.avatar && a.estado.agent.avatar.st) || 'pendiente';
        av = { s: 'b', f: a.subida.f, st, h: av.h, g: av.g };
      } else if (av.s === 'b') {
        av = { s: 'b', f: av.f, st: (yo.avatar && yo.avatar.f === av.f && yo.avatar.st) || 'pendiente', h: av.h, g: av.g };
      }
      const r = await call('spy_profile', { agent: a.sesion.agent, token: a.sesion.token, alias, avatar: av });
      if (actual !== a) return;
      if (!r.ok) { if (r.error === 'sesion') return terminar('sesion'); err.textContent = r.error || 'Algo falló. Inténtalo de nuevo.'; return; }
      terminar(r);
    } finally { if (actual === a) ocupado(false); }
  }

  $('btnIdSave').addEventListener('click', guardar);
  $('alias').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } });
  $('btnIdCancel').addEventListener('click', () => terminar(null));
  // Disfraz al azar (espía armado o emblema) para quien no quiera personalizar
  function disfrazAzar() {
    const O = Avatar.OPCIONES, p = (l) => l[Math.floor(Math.random() * l.length)];
    return Math.random() < 0.6 ? { s: 'a', h: p(O.a.h), g: p(O.a.g), x: p(O.a.x), c: p(O.a.c) } : { s: 'c', e: p(O.c) };
  }
  $('btnAzar').addEventListener('click', () => {
    const a = actual; if (!a || a.ocupado) return;
    const av = disfrazAzar();
    a.elegido = av;
    montarEditor(a, av);
    $('btnDice').click(); // también un alias nuevo
  });

  $('btnDice').addEventListener('click', async () => {
    const a = actual; if (!a || a.ocupado) return;
    const b = $('btnDice'); b.disabled = true; b.classList.add('rolling');
    const r = await call('spy_alias_suggest', { agent: a.sesion.agent, token: a.sesion.token }, { tries: 2 });
    b.disabled = false; b.classList.remove('rolling');
    if (actual !== a) return;
    if (r.ok && r.alias) { $('alias').value = r.alias; $('errId').textContent = ''; }
    else if (r.error === 'sesion') terminar('sesion');
    else $('errId').textContent = r.error || 'No se pudo sugerir un alias.';
  });

  function abrir(opts) {
    if (actual) terminar(null);
    const estado = opts.estado, yo = estado.agent;
    return new Promise((resolver) => {
      actual = { estado, sesion: opts.sesion, elegido: yo.avatar || null, subida: null, resolver, ocupado: false };
      $('alias').value = yo.alias || yo.suggestedAlias || '';
      $('errId').textContent = '';
      $('btnIdSave').textContent = opts.primera ? 'Entrar al juego' : 'Guardar mi identidad';
      delete $('btnIdSave').dataset.t;
      // Una apertura anterior pudo terminar a media operación: todo vuelve a estar disponible
      ['btnIdSave', 'btnDice', 'btnIdCancel', 'btnAzar'].forEach((id) => { $(id).disabled = false; });
      $('btnDice').classList.remove('rolling');
      $('idCancelWrap').hidden = !!opts.primera;
      const aviso = avisoSelfie(yo.avatar);
      $('idSelfie').textContent = aviso; $('idSelfie').hidden = !aviso;
      montarEditor(actual, paraMostrar(yo));
    });
  }

  function montarEditor(a, inicial) {
    const yo = a.estado.agent;
    Avatar.editor($('idEditor'), inicial, (av) => {
      if (actual !== a) return;
      a.elegido = av;
      // Una selfie nueva todavía no está en revisión: se manda al tocar el botón
      const txt = av.s === 'b' && !av.foto ? avisoSelfie(yo.avatar) : '';
      $('idSelfie').textContent = txt; $('idSelfie').hidden = !txt;
    });
  }

  window.Identidad = { abrir, paraMostrar, avisoSelfie, selfieLocal };
})();

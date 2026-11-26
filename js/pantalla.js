/* Pantalla del salón: fotos aprobadas con animación de espía (A/B/C), tablero de la intro, QR y ranking. */
(function () {
  'use strict';
  const { esc, qrSvg, guestUrl, isDemo } = window.Espia;
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');

  const SONDEO = 15000;              // spy_feed (nunca más seguido que cada 8 s)
  const ROTA = 40;                   // fotos recientes que siguen rotando
  const DURA = { a: 8000, b: 9000, c: 11000 };
  const INTRO_OCIO = 3 * 60 * 1000;  // sin fotos nuevas → vuelve la intro
  const ESPERA_IMG = 12000;          // una foto que no carga se salta
  const ESPERA_FEED = 20000;         // un sondeo colgado se abandona
  const INTRO_MAX = 45000;           // la intro nunca bloquea más que esto

  const calma = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  let cfg = {};
  let photos = [];                   // del feed, la más nueva primero
  let queue = [];                    // nuevas que pasan primero
  let seen = null;                   // ids ya conocidos (null = aún no hay primer sondeo)
  const bad = new Map();             // fotos que no cargaron → cuándo (se reintentan pasados 5 min)
  const REINTENTO = 5 * 60 * 1000;
  let idx = -1, turnoAB = 0, timer = 0, busy = false, idle = true, lastQr = '', lastRank = '';
  let intro = { photos: [], at: null }, introOn = false, lastNew = Date.now(), polling = false;

  /* ---------------- Utilidades ---------------- */

  // Avatar público: el feed ya solo manda la selfie si está aprobada.
  function avatar(av, size) {
    let a = av;
    if (a && a.s === 'b') a = Object.assign({}, a, { st: 'ok' }); // Avatar.svg usa a.url (dirección o dato de la demostración)
    return window.Avatar ? Avatar.svg(a || null, size, { publico: true }) : '';
  }

  // Carga una imagen antes de mostrarla; nunca deja una rota en pantalla.
  function cargar(src) {
    return new Promise((ok) => {
      if (!src) return ok(null);
      const img = new Image();
      let fin = false;
      const listo = (v) => { if (!fin) { fin = true; clearTimeout(t); img.onload = img.onerror = null; ok(v); } };
      const t = setTimeout(() => listo(null), ESPERA_IMG);
      img.onload = () => listo(img.naturalWidth ? img : null);
      img.onerror = () => listo(null);
      img.decoding = 'async';
      img.src = src;
    });
  }

  function programar(ms) { clearTimeout(timer); timer = setTimeout(next, ms); }

  /* ---------------- Fotos ---------------- */

  function elegir() {
    const ahora = Date.now();
    const vivas = photos.filter((p) => !(ahora - (bad.get(p.id) || -Infinity) < REINTENTO));
    if (!vivas.length) return null;
    while (queue.length) {
      const q = queue.shift();
      const p = vivas.find((x) => x.id === q); // datos al día (p. ej. misión revelada)
      if (p) return p;
    }
    const n = Math.min(vivas.length, ROTA);
    idx = (idx + 1) % n;
    return vivas[idx];
  }

  function modo(p) {
    if (p.legendary) return 'c';
    turnoAB = 1 - turnoAB;
    return turnoAB ? 'a' : 'b';
  }

  function tarjeta(p, conMesa) {
    return '<div class="card">' +
      '<div class="av" aria-hidden="true">' + avatar(p.avatar, 132) + '</div>' +
      '<div class="who"><div class="lbl">Agente</div><div class="alias">' + esc(p.alias || 'Agente secreto') + '</div>' +
      (conMesa && p.table ? '<div class="mesa">' + esc(p.table) + '</div>' : '') +
      (p.mission ? '<div class="mis">«' + esc(p.mission) + '»</div>' : '') +
      '</div></div>';
  }

  function foto(p) { return '<div class="frame"><img src="' + esc(p.url) + '" alt="Prueba del agente ' + esc(p.alias || 'secreto') + '"></div>'; }

  // Sello redondo de goma (esquina inferior derecha, casi todo fuera de la foto)
  const SELLO = '<div class="sello" aria-hidden="true"><svg viewBox="0 0 120 120">' +
    '<defs><path id="selloArco" d="M60 60 m-41 0 a41 41 0 1 1 82 0 a41 41 0 1 1 -82 0"/></defs>' +
    '<circle cx="60" cy="60" r="55" fill="none" stroke="currentColor" stroke-width="5"/>' +
    '<circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" stroke-width="2.5"/>' +
    '<text font-size="15" letter-spacing="3" fill="currentColor"><textPath href="#selloArco">EVIDENCIA · EVIDENCIA ·</textPath></text>' +
    '<text x="60" y="68" text-anchor="middle" font-size="24" fill="currentColor">★</text></svg></div>';

  function armar(p, m) {
    const s = document.createElement('div');
    s.className = 'slide ' + m;
    let h = '<div class="bg"></div>';
    if (m === 'a') {
      h += '<div class="center"><div style="position:relative">' + foto(p) + SELLO + '</div></div>' + tarjeta(p, true);
    } else if (m === 'b') {
      const alias = ('Agente ' + (p.alias || 'secreto')).toUpperCase();
      h += '<div class="folder"><div class="inside">' +
        '<div class="sheet">' +
          '<div class="av" aria-hidden="true">' + avatar(p.avatar, 150) + '</div>' +
          '<div class="typed" style="--n:' + alias.length + '">' + esc(alias) + '<span class="caret" aria-hidden="true"></span></div>' +
          (p.table ? '<div class="campo">Mesa</div><div class="val">' + esc(p.table) + '</div>' : '') +
          (p.mission ? '<div class="campo">Misión</div><div class="val mis">«' + esc(p.mission) + '»</div>' : '<div class="lines" aria-hidden="true"><i></i><i></i></div>') +
        '</div>' +
        '<div class="photo">' + foto(p) +
          '<svg class="clip" viewBox="0 0 24 64" aria-hidden="true"><path d="M8 50V14a6 6 0 0 1 12 0v40a9 9 0 0 1-18 0V10" fill="none" stroke="#9aa0a8" stroke-width="3" stroke-linecap="round"/></svg>' +
        '</div></div>' +
        '<div class="sello" aria-hidden="true">ARCHIVADO</div>' +
        '<div class="cover" aria-hidden="true"><span>ALTO SECRETO</span></div>' +
        '</div>';
    } else {
      // Mira: velo oscuro + "lente" (copia de la foto recortada con clip-path) + retícula de tamaño fijo.
      h += '<div class="center">' + foto(p) + '</div>' +
        '<div class="dark" aria-hidden="true"></div>' +
        '<div class="lens" aria-hidden="true"><div class="center"><div class="frame"><img src="' + esc(p.url) + '" alt=""></div></div></div>' +
        '<div class="reticle" aria-hidden="true"><svg viewBox="0 0 100 100">' +
          '<circle cx="50" cy="50" r="49" fill="none" stroke="#b3362f" stroke-width="1.2"/>' +
          '<circle cx="50" cy="50" r="30" fill="none" stroke="#b3362f" stroke-width=".5" stroke-dasharray="2 2"/>' +
          '<path d="M50 4v38M50 58v38M4 50h38M58 50h38" stroke="#b3362f" stroke-width=".8"/>' +
          '<path d="M46 50h8M50 46v8" stroke="#ff7a6e" stroke-width=".6"/>' +
        '</svg></div>' +
        '<div class="label" aria-hidden="true">OBJETIVO CAPTURADO</div>' +
        '<div class="legend">★ Misión legendaria</div>' + tarjeta(p, true);
    }
    s.innerHTML = h;
    // El fondo va por estilo (no en el atributo); si no carga, solo queda el escenario oscuro.
    const fondo = p.thumb || p.url;
    if (fondo) s.querySelector('.bg').style.backgroundImage = 'url("' + encodeURI(fondo).replace(/"/g, '%22') + '")';
    return s;
  }

  async function next() {
    clearTimeout(timer);
    if (busy || introOn) return;
    let p = null;
    try {
      p = elegir();
      idle = !p;
      if (!p) return; // el sondeo vuelve a arrancar cuando haya fotos
      busy = true;
      const img = await cargar(p.url);
      busy = false;
      if (introOn) return;
      if (!img) { bad.set(p.id, Date.now()); return programar(300); }
      const m = modo(p);
      const s = armar(p, m);
      // Si aun así la foto falla al pintarse, se quita y se pasa a la siguiente.
      s.querySelectorAll('img').forEach((im) => {
        im.onerror = () => { const actual = s.classList.contains('on'); bad.set(p.id, Date.now()); s.remove(); if (actual && !introOn) programar(300); };
      });
      stage.appendChild(s);
      void s.offsetWidth; // la transición de entrada arranca desde opacidad 0
      s.classList.add('on');
      limpiar(s);
      programar(DURA[m]);
    } catch (e) {
      // Nunca se congela: se aparta la foto y la rotación sigue.
      busy = false;
      if (p) bad.set(p.id, Date.now());
      if (!introOn) programar(DURA.a);
    }
  }

  // Solo quedan en el DOM la diapositiva actual y la anterior (mientras se desvanece).
  function limpiar(actual) {
    stage.querySelectorAll('.slide').forEach((x) => {
      if (x === actual) return;
      x.classList.remove('on');
      setTimeout(() => x.remove(), 1000);
    });
  }

  /* ---------------- Tablero de la intro ---------------- */

  // Posición (izq %, arriba %, giro, ancho cqw) según cuántas fotos haya; máximo 6 en el tablero.
  const ACOMODOS = {
    1: [[30, 16, -3, 40]],
    2: [[10, 16, -5, 36], [52, 28, 4, 36]],
    3: [[5, 14, -6, 30], [36, 34, 3, 30], [66, 10, -2, 30]],
    4: [[6, 8, -5, 27], [38, 18, 3, 27], [68, 6, -3, 27], [24, 52, 4, 27]],
    5: [[4, 8, -6, 26], [36, 22, 3, 26], [68, 6, -2, 26], [12, 54, 4, 26], [56, 56, -4, 26]],
    6: [[4, 6, -6, 25], [37, 22, 3, 25], [70, 5, -2, 25], [8, 54, 4, 25], [40, 64, -4, 24], [72, 52, 5, 24]]
  };

  async function tablero() {
    if (introOn) return;
    introOn = true;
    clearTimeout(timer);
    let el = null, hecho = false, t1 = 0, t2 = 0;
    // Pase lo que pase (error, foto colgada), la intro termina y la rotación sigue.
    const fin = () => {
      if (hecho) return;
      hecho = true;
      clearTimeout(vigia); clearTimeout(t1); clearTimeout(t2);
      if (el) el.remove();
      introOn = false;
      lastNew = Date.now();
      idle = true;
      next();
    };
    const vigia = setTimeout(fin, INTRO_MAX);
    try {
      const urls = (intro.photos || []).filter(Boolean).slice(0, 6);
      const imgs = (await Promise.all(urls.map(cargar))).filter(Boolean);
      const n = imgs.length, pos = ACOMODOS[n] || [];
      const W = stage.clientWidth || 1000, H = stage.clientHeight || 700;
      const paso = 0.9, d0 = 0.5;
      if (hecho) return; // el vigía ya la dio por terminada
      el = document.createElement('div');
      el.className = 'intro';
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', 'Tablero de investigación de los novios');
      let h = '';
      const pins = [];
      imgs.forEach((img, i) => {
        const [x, y, r, w] = pos[i];
        pins.push([(x + w / 2) / 100 * W, y / 100 * H]);
        h += '<div class="pin" style="left:' + x + '%;top:' + y + '%;--r:' + r + 'deg;--w:' + w + 'cqw;--d:' + (d0 + i * paso).toFixed(2) + 's">' +
          '<div class="frame"><img src="' + esc(img.src) + '" alt=""></div></div>';
      });
      const hilo = n > 1 ? d0 + n * paso : 0;
      if (n > 1) {
        // Hilo rojo de chincheta a chincheta, con un poco de comba.
        let d = 'M' + pins[0][0].toFixed(0) + ' ' + pins[0][1].toFixed(0);
        for (let i = 1; i < n; i++) {
          const [ax, ay] = pins[i - 1], [bx, by] = pins[i];
          d += ' Q' + ((ax + bx) / 2).toFixed(0) + ' ' + (Math.max(ay, by) + H * 0.07).toFixed(0) + ' ' + bx.toFixed(0) + ' ' + by.toFixed(0);
        }
        h += '<svg class="string" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path pathLength="1" d="' + d + '" style="--d:' + hilo.toFixed(2) + 's;--sd:' + (0.4 * n).toFixed(1) + 's"/></svg>';
      }
      const tit = n ? (n > 1 ? hilo + 0.4 * n + 0.8 : d0 + 2.2) : 0.3;
      const n1 = String(cfg.name1 || '').trim(), n2 = String(cfg.name2 || '').trim();
      const op = n1 && n2 ? 'Operación ' + n1 + ' & ' + n2 : (cfg.spyTitle || 'Operación alto secreto');
      h += '<div class="tag" aria-hidden="true">● VIGILANCIA · CÁMARA 3</div>' +
        '<div class="title" style="--d:' + tit.toFixed(2) + 's"><div>' +
          '<div class="tw">El cuartel general presenta</div>' +
          '<h2>' + esc(op) + '</h2>' +
          '<div class="sub"><span>Escanea el <b>QR de tu mesa</b></span><span class="arrow" aria-hidden="true">→</span></div>' +
        '</div></div>';
      el.innerHTML = h;
      stage.appendChild(el);
      const total = (calma.matches ? 12 : tit + 8) * 1000;
      t1 = setTimeout(() => {
        el.classList.add('out');
        t2 = setTimeout(fin, calma.matches ? 0 : 1000);
      }, total);
    } catch (e) {
      fin();
    }
  }

  /* ---------------- Sondeo ---------------- */

  function lateral(r, c) {
    $('title').textContent = c.spyTitle || 'Misión: alto secreto';
    const url = guestUrl(c) + (isDemo() ? '?demo' : '');
    if (url !== lastQr) { $('qr').innerHTML = qrSvg(url, { margin: 1 }); lastQr = url; }
    $('sAgents').textContent = (r.stats && r.stats.agents) || 0;
    $('sPhotos').textContent = (r.stats && r.stats.photos) || 0;
    $('revealFlag').hidden = !r.reveal;
    const rk = r.ranking || [];
    $('board').hidden = !rk.length;
    const html = rk.map((x) => '<li><span class="rk-av" aria-hidden="true">' + avatar(x.avatar, 44) + '</span>' +
      '<span class="n">' + esc(x.alias || 'Agente secreto') + (x.table ? ' <small>· ' + esc(x.table) + '</small>' : '') + '</span><b>' + esc(x.score) + '</b></li>').join('');
    if (html !== lastRank) { $('rank').innerHTML = html; lastRank = html; } // sin redibujar si nada cambió
  }

  async function poll() {
    if (polling) return;
    polling = true;
    let r;
    let t = 0;
    try {
      // Si el servidor no contesta, a los 20 s se suelta y el siguiente sondeo vuelve a intentar.
      const tope = new Promise((ok) => { t = setTimeout(() => ok(null), ESPERA_FEED); });
      r = await Promise.race([window.Espia.call('spy_feed', {}, { tries: 1 }), tope]);
    } catch (e) { r = null; } finally { clearTimeout(t); polling = false; }
    if (!r || !r.ok) return;
    cfg = r.config || {};
    lateral(r, cfg);

    const lista = (r.photos || []).filter((p) => p && p.id && p.url);
    const ids = new Set(lista.map((p) => p.id));
    if (seen) {
      // Las nuevas pasan primero (en el orden en que llegaron).
      const nuevas = lista.filter((p) => !seen.has(p.id)).reverse();
      if (nuevas.length) { lastNew = Date.now(); nuevas.forEach((p) => queue.push(p.id)); }
    }
    seen = ids; // solo lo que sigue en el feed: la memoria no crece en toda la noche
    Array.from(bad.keys()).forEach((id) => { if (!ids.has(id)) bad.delete(id); });
    queue = queue.filter((id) => ids.has(id));
    photos = lista;
    $('empty').hidden = photos.length > 0;
    if (!photos.length) stage.querySelectorAll('.slide').forEach((x) => x.remove());

    // Intro: cuando el panel pulsa "Iniciar intro" (cambia intro.at) o tras 3 min sin fotos nuevas.
    const inf = r.intro || {};
    const at = String(inf.at || '');
    intro.photos = Array.isArray(inf.photos) ? inf.photos : [];
    if (intro.at === null) {
      intro.at = at;
      const t = Date.parse(at);
      if (t && Date.now() - t < 60000) tablero(); // la pantalla se abrió justo al pulsarla
    } else if (at && at !== intro.at) {
      intro.at = at; tablero();
    } else if (!introOn && intro.photos.length && Date.now() - lastNew >= INTRO_OCIO) {
      tablero();
    }

    if (!introOn && !busy && photos.length && (idle || !stage.querySelector('.slide'))) next();
  }

  $('fs').addEventListener('click', () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  });
  poll();
  setInterval(poll, SONDEO);
})();

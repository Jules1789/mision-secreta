/* Avatares del espía: dibujo en SVG y editor. Sin dependencias (usa Espia.shrink si existe). */
(function () {
  'use strict';

  // Mismas listas que las reglas (Espia.gs); la prueba las compara para que no se desincronicen.
  const OPCIONES = {
    a: { h: ['fedora', 'boina', 'ninguno'], g: ['oscuros', 'lupa', 'antifaz'], x: ['bigote', 'mono', 'audifono'], c: ['#7a5c3a', '#2a2e38', '#5a6b8a', '#8a3a3a'] },
    c: ['🦊', '🦉', '🐍', '🌹', '🎩', '🕶️', '🐺', '🦅', '🐈‍⬛', '🕵️', '🗝️', '🃏', '🎲', '🌙', '⭐', '🐆']
  };
  const ETIQ = {
    h: { fedora: 'Fedora', boina: 'Boina', ninguno: 'Sin sombrero' },
    g: { oscuros: 'Oscuros', lupa: 'Lupa', antifaz: 'Antifaz' },
    x: { bigote: 'Bigote', mono: 'Moño', audifono: 'Audífono' }
  };
  const NOMBRE_COLOR = { '#7a5c3a': 'Café', '#2a2e38': 'Gris noche', '#5a6b8a': 'Azul', '#8a3a3a': 'Guinda' };
  const GENERICO = { s: 'a', h: 'fedora', g: 'oscuros', x: 'bigote', c: '#7a5c3a' };

  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const en = (v, lista) => lista.indexOf(v) >= 0;
  let contador = 0;

  // ---- Piezas dibujadas (viewBox 150x150), una por opción ----
  function sombrero(h) {
    if (h === 'fedora') return '<path d="M40 48h70l-6 6H46z" fill="#2a241c"/><path d="M52 48c2-16 10-22 23-22s21 6 23 22z" fill="#2a241c"/><rect x="52" y="42" width="46" height="5" fill="#b3362f"/>';
    if (h === 'boina') return '<ellipse cx="72" cy="44" rx="32" ry="11" fill="#2a241c" transform="rotate(-6 72 44)"/><circle cx="76" cy="31" r="3" fill="#2a241c"/>';
    return '';
  }
  function lentes(g) {
    if (g === 'oscuros') return '<rect x="52" y="60" width="20" height="10" rx="4" fill="#111"/><rect x="78" y="60" width="20" height="10" rx="4" fill="#111"/><rect x="71" y="63" width="8" height="3" fill="#111"/>';
    if (g === 'lupa') return '<circle cx="88" cy="64" r="11" fill="#cfe6f2" fill-opacity=".35" stroke="#c9a45c" stroke-width="3"/><path d="M96 72l12 14" stroke="#c9a45c" stroke-width="4" stroke-linecap="round"/><circle cx="62" cy="64" r="2.5" fill="#111"/>';
    if (g === 'antifaz') return '<path d="M48 58h54v10c-8 6-14 2-18-2h-18c-4 4-10 8-18 2z" fill="#111"/><circle cx="62" cy="64" r="2" fill="#f3ebdc"/><circle cx="88" cy="64" r="2" fill="#f3ebdc"/>';
    return '';
  }
  function extra(x) {
    if (x === 'bigote') return '<path d="M62 80q13 8 26 0q-6 4-13 4t-13-4z" fill="#3b2a1a"/>';
    if (x === 'mono') return '<path d="M75 100l-12-7v14zM75 100l12-7v14z" fill="#b3362f"/><circle cx="75" cy="100" r="3.5" fill="#8f2620"/>';
    if (x === 'audifono') return '<path d="M100 66q8 2 6 14" stroke="#c9a45c" stroke-width="2" fill="none"/><circle cx="101" cy="68" r="3.5" fill="#c9a45c"/>';
    return '';
  }

  function envolver(tam, interior, etiqueta, extraAttr) {
    const t = Math.max(16, Math.round(Number(tam) || 96));
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + t + '" height="' + t + '" viewBox="0 0 150 150" role="img" aria-label="' + esc(etiqueta) + '"' + (extraAttr || '') + '>' + interior + '</svg>';
  }

  function espia(a) {
    const color = en(a.c, OPCIONES.a.c) ? a.c : GENERICO.c;
    const corbata = a.x === 'mono' ? '' : '<path d="M71 104h8l-2 26h-4z" fill="#b3362f"/>';
    return '<circle cx="75" cy="75" r="72" fill="#2a2e38"/>' +
      '<path d="M28 140c4-30 24-44 47-44s43 14 47 44z" fill="' + color + '"/>' +
      '<path d="M60 98l15 22 15-22" fill="#efe7d8"/>' + corbata +
      '<circle cx="75" cy="66" r="25" fill="#d9b48f"/>' +
      lentes(a.g) + extra(a.x) + sombrero(a.h);
  }

  function svg(avatar, size, opts) {
    opts = opts || {};
    const a = avatar && typeof avatar === 'object' ? avatar : null;
    if (a && a.s === 'a') {
      const p = { s: 'a', h: en(a.h, OPCIONES.a.h) ? a.h : 'fedora', g: en(a.g, OPCIONES.a.g) ? a.g : 'oscuros', x: en(a.x, OPCIONES.a.x) ? a.x : 'bigote', c: a.c };
      return envolver(size, espia(p), 'Espía ilustrado');
    }
    if (a && a.s === 'b') {
      const id = typeof a.f === 'string' && /^[A-Za-z0-9_-]+$/.test(a.f) ? a.f : '';
      const h = en(a.h, OPCIONES.a.h) ? a.h : 'fedora', g = en(a.g, OPCIONES.a.g) ? a.g : 'oscuros';
      if (opts.publico && a.st !== 'ok') return svg(null, size, opts);
      // Avatares públicos (pantalla, ranking): sin id de archivo, traen la dirección ya armada en url.
      const fotoOk = (u) => typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u);
      const pub = typeof a.url === 'string' && (fotoOk(a.url) || /^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+=w\d+$/.test(a.url)) ? a.url : '';
      const sil = opts.silueta && !a.foto && !id && !pub;
      const url = sil ? '' : fotoOk(a.foto) ? a.foto : (id ? 'https://lh3.googleusercontent.com/d/' + id + '=w256' : pub);
      if (sil) {
        return envolver(size, '<circle cx="75" cy="75" r="72" fill="#2a2e38"/><path d="M28 140c4-30 24-44 47-44s43 14 47 44z" fill="#4a5060"/><circle cx="75" cy="66" r="25" fill="#6b7080"/>' +
          lentes(g) + sombrero(h) + '<circle cx="75" cy="75" r="72" fill="none" stroke="#c9a45c" stroke-width="4"/>', 'Disfraz de selfie');
      }
      if (!url) return svg(null, size, opts);
      const cid = 'avc' + (++contador);
      return envolver(size,
        '<defs><clipPath id="' + cid + '"><circle cx="75" cy="75" r="72"/></clipPath></defs>' +
        '<circle cx="75" cy="75" r="72" fill="#2a2e38"/>' +
        '<image href="' + esc(url) + '" x="3" y="3" width="144" height="144" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + cid + ')"/>' +
        '<g transform="translate(0 6)">' + lentes(g).replace(/y="60"/g, 'y="54"') + '</g>' + sombrero(h) +
        '<circle cx="75" cy="75" r="72" fill="none" stroke="#c9a45c" stroke-width="4"/>',
        'Selfie disfrazada');
    }
    if (a && a.s === 'c' && typeof a.e === 'string' && a.e) {
      return envolver(size, '<circle cx="75" cy="75" r="72" fill="#f3ebdc" stroke="#c9a45c" stroke-width="4"/>' +
        '<text x="75" y="76" text-anchor="middle" dominant-baseline="central" font-size="78">' + esc(a.e) + '</text>', 'Emblema ' + a.e);
    }
    return envolver(size, '<circle cx="75" cy="75" r="72" fill="#2a2e38"/><text x="75" y="76" text-anchor="middle" dominant-baseline="central" font-size="78">🕵️</text>', 'Agente secreto');
  }

  // ---- Editor ----
  const CSS = '.av-ed{font-family:Jost,system-ui,sans-serif;color:#f3ebdc}' +
    '.av-ed *{box-sizing:border-box}' +
    '.av-tabs{display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap}' +
    '.av-tab,.av-chip,.av-foto{min-height:44px;border:0;border-radius:99px;background:#2a2e38;color:#f3ebdc;font:inherit;font-size:14px;padding:8px 14px;cursor:pointer}' +
    '.av-tab[aria-pressed=true],.av-chip[aria-pressed=true]{background:#c9a45c;color:#1b1710}' +
    '.av-prev{display:grid;place-items:center;margin:8px 0 12px}' +
    '.av-fila{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#a9a292;margin:12px 0 6px}' +
    '.av-chips{display:flex;flex-wrap:wrap;gap:6px}' +
    '.av-sw{width:44px;height:44px;border-radius:50%;border:3px solid transparent;cursor:pointer;padding:0}' +
    '.av-sw[aria-pressed=true]{border-color:#f3ebdc}' +
    '.av-emo{width:48px;height:48px;font-size:26px;padding:0}' +
    '.av-nota{font-size:13px;color:#d8d0c0;margin:8px 0}' +
    '.av-ed button:focus-visible{outline:2px solid #f3ebdc;outline-offset:2px}';

  // Reduce la foto a 512 px JPEG (Espia.shrink si existe; si no, el mismo recorte aquí)
  function reducir(f) {
    if (window.Espia && Espia.shrink) return Espia.shrink(f, 512, 0.85);
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('No pudimos leer esa foto. Prueba con otra.')); };
      img.src = u;
    });
  }

  function editor(contenedor, inicial, alCambiar) {
    if (!document.getElementById('av-css')) {
      const st = document.createElement('style'); st.id = 'av-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    const ini = inicial && typeof inicial === 'object' ? inicial : {};
    const val = (v, lista, def) => en(v, lista) ? v : def;
    const est = {
      tab: ini.s === 'b' || ini.s === 'c' ? ini.s : 'a',
      a: { h: val(ini.h, OPCIONES.a.h, 'fedora'), g: val(ini.g, OPCIONES.a.g, 'oscuros'), x: val(ini.x, OPCIONES.a.x, 'bigote'), c: val(ini.c, OPCIONES.a.c, GENERICO.c) },
      b: { h: val(ini.h, OPCIONES.a.h, 'fedora'), g: val(ini.g, OPCIONES.a.g, 'oscuros'), f: ini.s === 'b' && typeof ini.f === 'string' && /^[A-Za-z0-9_-]+$/.test(ini.f) ? ini.f : '', foto: '' },
      e: val(ini.e, OPCIONES.c, OPCIONES.c[0])
    };
    if (ini.s !== 'a') { est.a.h = 'fedora'; est.a.g = 'oscuros'; }
    const actual = () => {
      if (est.tab === 'a') return { s: 'a', h: est.a.h, g: est.a.g, x: est.a.x, c: est.a.c };
      if (est.tab === 'c') return { s: 'c', e: est.e };
      if (est.b.foto) return { s: 'b', foto: est.b.foto, h: est.b.h, g: est.b.g };
      return est.b.f ? { s: 'b', f: est.b.f, st: 'pendiente', h: est.b.h, g: est.b.g } : null;
    };
    const el = (tag, attrs, hijos) => {
      const n = document.createElement(tag);
      Object.keys(attrs || {}).forEach(k => { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
      (hijos || []).forEach(h => n.appendChild(h));
      return n;
    };
    const prev = el('div', { class: 'av-prev', 'aria-live': 'polite' });
    const panel = el('div', { class: 'av-panel' });
    const tabs = el('div', { class: 'av-tabs', role: 'group', 'aria-label': 'Estilo de avatar' });
    const botonesTab = {};
    let nota = null;
    const pintarPrev = () => {
      const a = actual();
      prev.innerHTML = svg(a || { s: 'b', h: est.b.h, g: est.b.g }, 150, { silueta: true });
    };
    const emitir = () => { const a = actual(); if (a && typeof alCambiar === 'function') alCambiar(a); };
    // Cambia el valor sin reconstruir: actualiza aria-pressed de su grupo y la vista previa
    const elegir = (grupo, boton, aplicar) => {
      aplicar();
      [...grupo.children].forEach(b => b.setAttribute('aria-pressed', String(b === boton)));
      pintarPrev(); emitir();
    };
    const grupoChips = (titulo, clave, objeto) => {
      const fila = el('div', { class: 'av-chips', role: 'group', 'aria-label': titulo });
      OPCIONES.a[clave].forEach(v => {
        const b = el('button', { type: 'button', class: 'av-chip', 'aria-pressed': String(objeto[clave] === v), text: ETIQ[clave][v] });
        b.addEventListener('click', () => elegir(fila, b, () => { objeto[clave] = v; }));
        fila.appendChild(b);
      });
      return [el('div', { class: 'av-fila', text: titulo }), fila];
    };
    function pintarPanel() {
      panel.textContent = '';
      if (est.tab === 'a') {
        grupoChips('Sombrero', 'h', est.a).concat(grupoChips('Lentes', 'g', est.a), grupoChips('Extra', 'x', est.a)).forEach(n => panel.appendChild(n));
        panel.appendChild(el('div', { class: 'av-fila', text: 'Gabardina' }));
        const sw = el('div', { class: 'av-chips', role: 'group', 'aria-label': 'Gabardina' });
        OPCIONES.a.c.forEach(c => {
          const b = el('button', { type: 'button', class: 'av-sw', style: 'background:' + c, 'aria-label': 'Gabardina ' + NOMBRE_COLOR[c], 'aria-pressed': String(est.a.c === c) });
          b.addEventListener('click', () => elegir(sw, b, () => { est.a.c = c; }));
          sw.appendChild(b);
        });
        panel.appendChild(sw);
      } else if (est.tab === 'b') {
        const entrada = el('input', { type: 'file', accept: 'image/*', capture: 'user', hidden: '' });
        entrada.addEventListener('change', async () => {
          const f = entrada.files && entrada.files[0];
          entrada.value = ''; // así elegir la misma foto otra vez vuelve a disparar el cambio
          if (!f) return;
          try {
            est.b.foto = await reducir(f);
            if (!/^data:image\/(jpeg|png|webp);base64,/.test(est.b.foto)) throw new Error('No pudimos leer esa foto. Prueba con otra.');
            nota.textContent = 'Listo. Se le pone sombrero y lentes encima de tu cara.';
            pintarPrev(); emitir();
          } catch (e) { est.b.foto = ''; nota.textContent = (e && e.message) || 'No pudimos leer esa foto. Prueba con otra.'; pintarPrev(); }
        });
        const boton = el('button', { type: 'button', class: 'av-foto', text: '📷 Tomar selfie' });
        boton.addEventListener('click', () => entrada.click());
        nota = el('p', { class: 'av-nota', role: 'status', text: 'Tómate una selfie; se le pone sombrero y lentes encima de tu cara.' });
        panel.appendChild(el('div', { class: 'av-chips', style: 'justify-content:center' }, [boton, entrada]));
        panel.appendChild(nota);
        grupoChips('Sombrero', 'h', est.b).concat(grupoChips('Lentes', 'g', est.b)).forEach(n => panel.appendChild(n));
      } else {
        panel.appendChild(el('div', { class: 'av-fila', text: 'Emblema' }));
        const fila = el('div', { class: 'av-chips', role: 'group', 'aria-label': 'Emblema' });
        OPCIONES.c.forEach(e => {
          const b = el('button', { type: 'button', class: 'av-chip av-emo', 'aria-label': 'Emblema ' + e, 'aria-pressed': String(est.e === e), text: e });
          b.addEventListener('click', () => elegir(fila, b, () => { est.e = e; }));
          fila.appendChild(b);
        });
        panel.appendChild(fila);
      }
    }
    [['a', 'Arma tu espía'], ['b', 'Selfie disfrazada'], ['c', 'Emblema']].forEach(p => {
      const t = el('button', { type: 'button', class: 'av-tab', 'aria-pressed': String(est.tab === p[0]), text: p[1] });
      t.addEventListener('click', () => {
        est.tab = p[0];
        Object.keys(botonesTab).forEach(k => botonesTab[k].setAttribute('aria-pressed', String(k === p[0])));
        pintarPanel(); pintarPrev(); emitir();
      });
      botonesTab[p[0]] = t; tabs.appendChild(t);
    });
    contenedor.textContent = '';
    contenedor.appendChild(el('div', { class: 'av-ed' }, [tabs, prev, panel]));
    pintarPanel(); pintarPrev();
  }

  window.Avatar = { svg, editor, OPCIONES, _reducir: reducir };
})();

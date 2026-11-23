/* Utilidades compartidas: API (Google Sheets o demostración), fotos, textos. */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const isDemo = () => params.has('demo') || !((window.ESPIA_CONFIG || {}).API_URL);

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const si = (v) => /^(si|sí|true|1)$/i.test(String(v || '').trim());
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'Agente';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function call(action, data, opts) {
    data = Object.assign({ action }, data || {});
    if (isDemo()) { await sleep(250); return Demo.handle(data); }
    const url = window.ESPIA_CONFIG.API_URL;
    const tries = (opts && opts.tries) || 3;
    let last;
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
        const j = await r.json();
        return j;
      } catch (e) { last = e; await sleep(800 * (i + 1)); }
    }
    return { ok: false, error: 'Sin conexión con el cuartel general. Revisa tu internet e inténtalo de nuevo.', detail: String(last) };
  }

  // Reduce la foto en el celular antes de subirla (más rápido con la señal del salón)
  function shrink(file, max, quality) {
    max = max || 2048; quality = quality || 0.86;
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No pudimos leer esa foto. Prueba con otra.')); };
      img.src = url;
    });
  }

  // QR (usa la librería qrcode-generator cargada en la página)
  function qrSvg(text, opts) {
    opts = opts || {};
    if (!window.qrcode) return '';
    const q = window.qrcode(0, 'M');
    q.addData(text); q.make();
    const n = q.getModuleCount(), m = opts.margin == null ? 2 : opts.margin, size = n + m * 2;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges" role="img" aria-label="Código QR">' +
      '<rect width="100%" height="100%" fill="' + (opts.bg || '#fff') + '"/><path d="' + d + '" fill="' + (opts.fg || '#111') + '"/></svg>';
  }

  // Dirección de la página del invitado (para los QR)
  function guestUrl(cfg) {
    if (cfg && cfg.spyUrl) return cfg.spyUrl;
    return new URL('./', location.href).href.replace(/[?#].*$/, '');
  }

  /* ---------------------------------------------------------------- */
  /*  Modo demostración: imita al servidor dentro de este navegador     */
  /* ---------------------------------------------------------------- */
  const EJEMPLOS = [
    ['Emoción', 'Una lágrima que alguien intenta disimular durante la ceremonia.', 15],
    ['Emoción', 'El abrazo más largo del día (cronómetro mental).', 15],
    ['Emoción', 'La cara de los papás en el momento del «sí, acepto».', 20],
    ['Emoción', 'Alguien mirando a su pareja como si fuera el primer día.', 15],
    ['Emoción', 'Las manos entrelazadas de una pareja con más de 30 años de casados.', 15],
    ['Emoción', 'El brindis que le haga un nudo en la garganta a media sala.', 15],
    ['Emoción', 'El primer momento en que los novios se quedan solos y respiran.', 20],
    ['Divertido', 'El paso de baile más arriesgado de la noche.', 10],
    ['Divertido', 'Alguien cantando con los ojos cerrados como si fuera su concierto.', 10],
    ['Divertido', 'La primera corbata amarrada en la cabeza.', 10],
    ['Divertido', 'Una selfie con el invitado de tu mesa al que menos conoces.', 10],
    ['Divertido', 'Alguien repitiendo postre convencido de que nadie lo ve.', 15],
    ['Divertido', 'El bostezo mejor disimulado de la ceremonia.', 15],
    ['Divertido', 'Un grupo intentando tomarse una selfie… y fracasando.', 10],
    ['Detalle', 'El ramo desde un ángulo que un fotógrafo jamás probaría.', 10],
    ['Detalle', 'Los zapatos de la novia cuando ya se los cambió por unos cómodos.', 15],
    ['Detalle', 'El pastel intacto, un minuto antes del primer corte.', 15],
    ['Detalle', 'El detalle de decoración en el que casi nadie se ha fijado.', 10],
    ['Detalle', 'Los anillos en un momento en que nadie los está mirando.', 15],
    ['Detalle', 'El menú de la cena junto a una copa a medio brindar.', 10],
    ['Detalle', 'El rincón más bonito del lugar, sin gente.', 10],
    ['Familia', 'Tres generaciones de la misma familia en una sola foto.', 15],
    ['Familia', 'La abuela bailando (o negándose a bailar con estilo).', 15],
    ['Familia', 'El primo pequeño vestido de grande por primera vez.', 10],
    ['Familia', 'Los hermanos de los novios en plena conspiración.', 15],
    ['Familia', 'Una foto con el pariente que vino desde más lejos.', 10],
    ['Familia', 'El niño o la niña que se adueñó de la pista de baile.', 10],
    ['Familia', 'Los papás de ambos novios brindando juntos.', 15]
  ];
  const CFG0 = {
    spyOpen: 'si', spyReveal: 'no', spyPerAgent: '5', spyShowRanking: 'si', spyShowNames: 'si', spyWalkins: 'si', spyBonus: '20',
    spyTitle: 'Misión: alto secreto',
    spyIntro: 'Agente: tú, sí, tú. Nadie puede conocer tus misiones. Cúmplelas sin que te cachen y sube aquí tus pruebas.',
    spyPrize: 'El cuartel general (los novios) sabrá recompensar al mejor agente.',
    spyUrl: '', name1: 'Novio', name2: 'Novia', hashtag: '#NuestraBoda'
  };
  // Invitados ficticios para probar: celular 5512345678 (familia) o 5587654321 (pareja)
  const GUESTS = [
    { id: 'demo01', label: 'Familia Ejemplo', phone: '5512345678', members: ['Ana Ejemplo', 'Luis Ejemplo', 'Acompañante 2 de Ana'], tables: ['Mesa 3', 'Mesa 3', 'Mesa 3'] },
    { id: 'demo02', label: 'Marta Prueba y Pablo Prueba', phone: '5587654321', members: ['Marta Prueba', 'Pablo Prueba'], tables: ['Mesa 3', 'Mesa 3'] }
  ];
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const tel = (t) => { const d = String(t || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
  const uid = () => Math.random().toString(36).slice(2, 10);
  const isPh = (n) => /^acompa[nñ]ante/i.test(n);

  const Demo = {
    load() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem('espia-demo') || 'null'); } catch (e) {}
      if (!s) s = { config: Object.assign({}, CFG0), missions: EJEMPLOS.map((e, i) => ({ id: 'm' + (i + 1), cat: e[0], text: e[1], pts: e[2], active: true })), agents: [], photos: [] };
      return s;
    },
    save(s) { try { localStorage.setItem('espia-demo', JSON.stringify(s)); } catch (e) { /* demo sin espacio: no pasa nada */ } },
    ranking(s) {
      const pts = {}; s.missions.forEach((m) => { pts[m.id] = m.pts; });
      const bono = parseInt(s.config.spyBonus, 10) || 0;
      return s.agents.map((a) => {
        const fs = s.photos.filter((f) => f.agent === a.id && f.status !== 'rechazada');
        const done = new Set(fs.map((f) => f.mission));
        const hechas = a.missions.filter((m) => done.has(m)).length;
        let score = 0; done.forEach((m) => { score += pts[m] || 0; });
        const complete = a.missions.length > 0 && hechas >= a.missions.length;
        return { agent: a.id, name: firstName(a.name), fullName: a.name, table: a.table, score: score + (complete ? bono : 0), done: hechas, total: a.missions.length, photos: fs.length, complete };
      }).filter((r) => r.photos > 0).sort((x, y) => y.score - x.score || y.done - x.done);
    },
    assign(s, table, n) {
      const act = s.missions.filter((m) => m.active);
      const enMesa = {}, total = {};
      s.agents.forEach((a) => a.missions.forEach((id) => { total[id] = (total[id] || 0) + 1; if (table && a.table === table) enMesa[id] = (enMesa[id] || 0) + 1; }));
      const rnd = {}; act.forEach((m) => { rnd[m.id] = Math.random(); });
      const cost = (m) => (enMesa[m.id] || 0) * 1000 + (total[m.id] || 0) + rnd[m.id];
      const byCat = {}; act.forEach((m) => { (byCat[m.cat] = byCat[m.cat] || []).push(m); });
      Object.values(byCat).forEach((l) => l.sort((a, b) => cost(a) - cost(b)));
      const cats = Object.keys(byCat).sort(() => Math.random() - 0.5);
      const out = [];
      while (out.length < n && cats.some((c) => byCat[c].length)) cats.forEach((c) => { if (out.length < n && byCat[c].length) out.push(byCat[c].shift().id); });
      return out;
    },
    state(s, a) {
      const rk = this.ranking(s);
      const me = rk.find((r) => r.agent === a.id);
      const res = {
        ok: true, config: s.config,
        agent: { id: a.id, token: a.token, name: a.name, table: a.table, score: me ? me.score : 0, place: me ? rk.indexOf(me) + 1 : 0, agents: rk.length },
        missions: a.missions.map((id) => {
          const m = s.missions.find((x) => x.id === id) || { id, cat: '', text: '(misión retirada)', pts: 0 };
          const fs = s.photos.filter((f) => f.agent === a.id && f.mission === id);
          return { id, cat: m.cat, text: m.text, pts: m.pts, photos: fs.map((f) => ({ id: f.id, url: f.data, status: f.status })), done: fs.some((f) => f.status !== 'rechazada') };
        })
      };
      if (si(s.config.spyShowRanking) || si(s.config.spyReveal)) res.ranking = rk.slice(0, 10).map((r) => ({ name: r.name, table: r.table, score: r.score, done: r.done, total: r.total, me: r.agent === a.id }));
      return res;
    },
    admin(s) {
      const rk = this.ranking(s); const by = {}; rk.forEach((r) => { by[r.agent] = r; });
      return {
        ok: true, config: s.config, folderUrl: '', missions: s.missions,
        agents: s.agents.map((a) => Object.assign({}, a, { token: undefined, score: (by[a.id] || {}).score || 0, done: (by[a.id] || {}).done || 0, photos: (by[a.id] || {}).photos || 0 })),
        photos: s.photos.slice().reverse().map((f) => Object.assign({}, f, { thumb: f.data, url: f.data, drive: '', data: undefined })),
        ranking: rk
      };
    },
    handle(p) {
      const s = this.load();
      const cfg = s.config;
      const save = () => this.save(s);
      const agent = () => s.agents.find((a) => a.id === p.agent && a.token === p.token);
      switch (p.action) {
        case 'spy_lookup': {
          const t = tel(p.phone), n = norm(p.name);
          const g = GUESTS.find((x) => (t && x.phone === t) || (n && x.members.some((m) => norm(m) === n)));
          if (!g) return { ok: true, guest: null, walkins: si(cfg.spyWalkins), config: cfg };
          return { ok: true, config: cfg, guest: { id: g.id, label: g.label, members: g.members.map((m, i) => ({ i, name: isPh(m) ? '' : m, placeholder: m, joined: s.agents.some((a) => a.id === g.id + '#' + i) })) } };
        }
        case 'spy_join': {
          let id, name, table;
          if (p.walkin) {
            name = String(p.name || '').trim();
            if (name.length < 2) return { ok: false, error: 'Escribe tu nombre' };
            id = 'w-' + norm(name).replace(/[^a-z0-9]+/g, '-'); table = String(p.table || '').trim();
          } else {
            const g = GUESTS.find((x) => x.id === p.gid);
            if (!g) return { ok: false, error: 'No encontramos tu invitación' };
            const i = parseInt(p.i, 10) || 0;
            name = String(p.memberName || '').trim() || g.members[i];
            if (isPh(name)) return { ok: false, error: 'Escribe tu nombre' };
            id = g.id + '#' + i; table = g.tables[i] || '';
          }
          let a = s.agents.find((x) => x.id === id);
          if (!a) { a = { id, name, table, missions: this.assign(s, table, parseInt(cfg.spyPerAgent, 10) || 5), token: uid() + uid(), created: new Date().toISOString(), seen: new Date().toISOString() }; s.agents.push(a); }
          else a.name = name;
          save(); return this.state(s, a);
        }
        case 'spy_me': { const a = agent(); return a ? this.state(s, a) : { ok: false, error: 'sesion' }; }
        case 'spy_upload': {
          if (!si(cfg.spyOpen)) return { ok: false, error: 'El cuartel general ya cerró la entrega de pruebas.' };
          const a = agent(); if (!a) return { ok: false, error: 'sesion' };
          if (!a.missions.includes(p.mission)) return { ok: false, error: 'Esa misión no es tuya' };
          const m = s.missions.find((x) => x.id === p.mission) || {};
          s.photos.push({ id: uid(), ts: new Date().toISOString(), agent: a.id, name: a.name, table: a.table, mission: p.mission, missionText: m.text, pts: m.pts, status: 'ok', data: p.thumb || p.data });
          save(); return this.state(s, a);
        }
        case 'spy_feed': {
          const rev = si(cfg.spyReveal), names = si(cfg.spyShowNames);
          const vis = s.photos.filter((f) => f.status === 'ok').slice(-80).reverse();
          const res = { ok: true, config: cfg, reveal: rev, total: vis.length,
            photos: vis.map((f) => ({ id: f.id, ts: f.ts, url: f.data, thumb: f.data, name: names ? firstName(f.name) : '', table: names ? f.table : '', mission: rev ? f.missionText : '' })),
            stats: { agents: s.agents.length, photos: s.photos.filter((f) => f.status !== 'rechazada').length } };
          if (si(cfg.spyShowRanking) || rev) res.ranking = this.ranking(s).slice(0, 10);
          return res;
        }
      }
      if (String(p.key || '') !== '1234') return { ok: false, error: 'Clave incorrecta (en la demostración es 1234)' };
      switch (p.action) {
        case 'spy_admin_all': return this.admin(s);
        case 'spy_admin_missions':
          s.missions = (p.missions || []).filter((m) => String(m.text || '').trim()).map((m) => ({ id: m.id || 'm' + uid(), cat: m.cat || 'Otra', text: String(m.text).trim(), pts: parseInt(m.pts, 10) || 10, active: m.active !== false }));
          save(); return this.admin(s);
        case 'spy_admin_photo': {
          const ids = p.ids || [p.id];
          s.photos.forEach((f) => { if (ids.includes(f.id)) f.status = p.status; });
          save(); return this.admin(s);
        }
        case 'spy_admin_config': Object.keys(p.config || {}).forEach((k) => { if (k in CFG0) cfg[k] = String(p.config[k]); }); save(); return this.admin(s);
        case 'spy_admin_reassign': {
          const a = s.agents.find((x) => x.id === p.agent); if (!a) return { ok: false, error: 'Agente no encontrado' };
          const done = new Set(s.photos.filter((f) => f.agent === a.id && f.status !== 'rechazada').map((f) => f.mission));
          const keep = a.missions.filter((m) => done.has(m));
          const n = parseInt(cfg.spyPerAgent, 10) || 5;
          const tmp = s.agents.filter((x) => x !== a).concat([{ table: a.table, missions: keep }]);
          const fresh = this.assign(Object.assign({}, s, { agents: tmp }), a.table, n + keep.length).filter((m) => !keep.includes(m)).slice(0, Math.max(0, n - keep.length));
          a.missions = keep.concat(fresh); save(); return this.admin(s);
        }
      }
      return { ok: false, error: 'Acción desconocida' };
    },
    reset() { localStorage.removeItem('espia-demo'); }
  };

  window.Espia = { call, isDemo, esc, si, firstName, shrink, qrSvg, guestUrl, Demo, params, sleep };
})();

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
    if (isDemo()) { Demo.R = await Reglas.cargar(); await sleep(250); return Demo.handle(data); }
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
  const CFG0 = {
    spyOpen: 'si', spyReveal: 'no', spyPerAgent: '5', spyShowRanking: 'si', spyShowNames: 'si', spyWalkins: 'si', spyBonus: '20', spyLegendRate: '1', spyPointsMode: 'instante',
    spyTitle: 'Misión: alto secreto',
    spyIntro: 'Agente: tú, sí, tú. Nadie puede conocer tus misiones. Cúmplelas sin que te cachen y sube aquí tus pruebas.',
    spyPrize: 'El cuartel general (los novios) sabrá recompensar al mejor agente.',
    spyUrl: '', spyIntroPhotos: '', spyIntroAt: '', spyTenienteKey: '0000', name1: 'Novio', name2: 'Novia', hashtag: '#NuestraBoda'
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
      if (!s) s = { config: Object.assign({}, CFG0), missions: this.R.espEjemplosMisiones_(), agents: [], photos: [] };
      if (!('spyTenienteKey' in s.config)) s.config.spyTenienteKey = CFG0.spyTenienteKey; // demos guardadas antes de esta clave
      if (!('spyIntroPhotos' in s.config)) { s.config.spyIntroPhotos = ''; s.config.spyIntroAt = ''; }
      if (!s.introData) s.introData = {};
      this._intro = s.introData; // fotos de la intro (en la demo cada "archivo de Drive" es su propio dato)
      return s;
    },
    // Ajustes públicos: la clave de teniente solo la ve el panel de los novios (spy_admin_*).
    pub(cfg) {
      const c = Object.assign({}, cfg); delete c.spyTenienteKey;
      c.spyIntroPhotos = this.R.espIntroLista_(c.spyIntroPhotos).map((id) => (this._intro || {})[id]).filter(Boolean);
      return c;
    },
    save(s) { try { localStorage.setItem('espia-demo', JSON.stringify(s)); } catch (e) { /* demo sin espacio: no pasa nada */ } },
    // Las reglas de puntos son las mismas de Espia.gs (js/reglas.js); aquí solo se muestra a quien ya subió fotos.
    ranking(s) {
      return this.R.espRankingPuro_(s.photos, s.missions, s.agents, s.config).filter((r) => r.photos > 0);
    },
    // El reparto es el mismo de Espia.gs (espAsignarPuro_); solo cambia de dónde sale la probabilidad de legendaria.
    assign(s, table, n) {
      const tasa = parseFloat(s.config.spyLegendRate);
      return this.R.espAsignarPuro_(s.agents, s.missions, table, n, isNaN(tasa) ? 1 : tasa, Math.random);
    },
    // Con la legendaria al 100 %, a quien entró antes sin legendaria se le agrega una (igual que Espia.gs)
    conLegendaria(s, a) {
      if (!(parseFloat(s.config.spyLegendRate) >= 1)) return false;
      const id = this.R.espLegendariaFaltante_(a, s.agents, s.missions, Math.random);
      if (!id) return false;
      a.missions = a.missions.concat([id]);
      return true;
    },
    // Alias de todos los agentes menos el indicado
    aliases(s, exceptoId) { return s.agents.filter((x) => x.id !== exceptoId && x.alias).map((x) => x.alias); },
    state(s, a) {
      const rk = this.ranking(s);
      const me = rk.find((r) => r.agent === a.id);
      const res = {
        ok: true, config: this.pub(s.config),
        agent: { id: a.id, token: a.token, name: a.name, table: a.table, alias: a.alias || '', avatar: a.avatar || null, needsProfile: !a.alias, score: me ? me.score : 0, pending: me ? me.pending : 0, place: me ? rk.indexOf(me) + 1 : 0, agents: rk.length },
        missions: a.missions.map((id) => {
          const m = s.missions.find((x) => x.id === id) || { id, cat: '', text: '(misión retirada)', pts: 0, mult: 1, when: '' };
          const fs = s.photos.filter((f) => f.agent === a.id && f.mission === id);
          return { id, cat: m.cat, text: m.text, pts: this.R.espPtsMision_(m), mult: m.mult || 1, when: m.when || '', photos: fs.map((f) => ({ id: f.id, url: f.data, status: this.R.espEstadoNorm_(f.status) })), done: fs.some((f) => this.R.espEstadoNorm_(f.status) !== 'rechazada') };
        })
      };
      if (!a.alias) res.agent.suggestedAlias = this.R.espAliasAzar_(this.aliases(s, a.id), Math.random);
      if (si(s.config.spyShowRanking) || si(s.config.spyReveal)) {
        // Mismo filtro que el servidor (espRankingPublico_ + espRankingInvitado_); aquí la selfie aprobada viaja como su propio dato.
        const data = {}; s.photos.forEach((f) => { data[f.id] = f.data; });
        res.ranking = this.R.espRankingInvitado_(this.R.espRankingPublico_(rk).slice(0, 10), s.agents, a.id, s.config, (f) => data[f] || '');
      }
      return res;
    },
    // Una sola decisión para el teniente y para el panel: estado, quién decidió y estado del avatar si es la selfie.
    decidir(s, ids, status, quien) {
      const R = this.R, est = R.espEstadoDecision_(status);
      const hecho = ids.reduce((fs, id) => R.espDecidirPuro_(fs, id, est), s.photos);
      hecho.forEach((f, i) => {
        if (f === s.photos[i]) return;
        s.photos[i] = Object.assign(f, { decided: quien + ' ' + new Date().toISOString() });
        const a = f.mission === '_avatar' && s.agents.find((x) => x.id === f.agent);
        const nuevo = a && R.espAvatarConEstado_(a.avatar, f.id, est);
        if (nuevo) a.avatar = nuevo;
      });
    },
    admin(s) {
      const rk = this.ranking(s); const by = {}; rk.forEach((r) => { by[r.agent] = r; });
      return {
        ok: true, config: s.config, folderUrl: '', missions: s.missions, suggested: this.R.espEjemplosMisiones_(),
        intro: this.R.espIntroLista_(s.config.spyIntroPhotos).map((id) => ({ id, url: s.introData[id] || '' })),
        agents: s.agents.map((a) => Object.assign({}, a, { token: undefined, score: (by[a.id] || {}).score || 0, done: (by[a.id] || {}).done || 0, photos: (by[a.id] || {}).photos || 0 })),
        pending: this.R.espPendientesPanel_(s.photos.map((f) => Object.assign({}, f, { file: f.id })), s.agents),
        photos: s.photos.slice().reverse().map((f) => Object.assign({}, f, { status: this.R.espEstadoNorm_(f.status), thumb: f.data, url: f.data, drive: '', data: undefined })),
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
          if (!g) return { ok: true, guest: null, walkins: si(cfg.spyWalkins), config: this.pub(cfg) };
          return { ok: true, config: this.pub(cfg), guest: { id: g.id, label: g.label, members: g.members.map((m, i) => ({ i, name: isPh(m) ? '' : m, placeholder: m, joined: s.agents.some((a) => a.id === g.id + '#' + i) })) } };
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
          this.conLegendaria(s, a);
          save(); return this.state(s, a);
        }
        case 'spy_me': { const a = agent(); if (!a) return { ok: false, error: 'sesion' }; if (this.conLegendaria(s, a)) save(); return this.state(s, a); }
        case 'spy_upload': {
          if (!si(cfg.spyOpen)) return { ok: false, error: 'El cuartel general ya cerró la entrega de pruebas.' };
          const a = agent(); if (!a) return { ok: false, error: 'sesion' };
          if (!a.missions.includes(p.mission)) return { ok: false, error: 'Esa misión no es tuya' };
          const img = this.R.espImagenDe_(p.data);
          if (!img.ok) return { ok: false, error: this.R.espErrorImagen_(img, 'foto') };
          const m = s.missions.find((x) => x.id === p.mission) || {};
          s.photos.push({ id: uid(), ts: new Date().toISOString(), agent: a.id, name: a.name, table: a.table, mission: p.mission, missionText: m.text, pts: m.pts, status: 'pendiente', data: p.thumb || p.data });
          save(); return this.state(s, a);
        }
        case 'spy_alias_suggest': {
          const a = agent(); if (!a) return { ok: false, error: 'sesion' };
          return { ok: true, alias: this.R.espAliasAzar_(this.aliases(s, a.id), Math.random) };
        }
        case 'spy_profile': {
          const a = agent(); if (!a) return { ok: false, error: 'sesion' };
          const alias = this.R.espAliasLimpio_(p.alias, this.aliases(s, a.id));
          if (!alias) return { ok: false, error: 'Escribe un alias de al menos 2 letras.' };
          const avatar = this.R.espAvatarLimpio_(p.avatar);
          if (!avatar) return { ok: false, error: 'Ese avatar no es válido.' };
          if (avatar.s === 'b') {
            if (!(a.avatar && a.avatar.s === 'b' && a.avatar.f === avatar.f)) return { ok: false, error: 'Primero toma tu selfie.' };
            avatar.st = a.avatar.st;
          }
          a.alias = alias; a.avatar = avatar;
          save(); return this.state(s, a);
        }
        case 'spy_profile_selfie': {
          const a = agent(); if (!a) return { ok: false, error: 'sesion' };
          const R = this.R, img = R.espImagenDe_(p.data);
          if (!img.ok) return { ok: false, error: R.espErrorImagen_(img, 'selfie') };
          const h = R.ESP_AVATAR_A.h.includes(p.h) ? p.h : 'fedora', g = R.ESP_AVATAR_A.g.includes(p.g) ? p.g : 'oscuros';
          const f = uid();
          s.photos.push({ id: f, ts: new Date().toISOString(), agent: a.id, name: a.name, table: a.table, mission: '_avatar', missionText: 'Selfie de avatar', pts: 0, status: 'pendiente', data: p.thumb || p.data });
          a.avatar = { s: 'b', f, st: 'pendiente', h, g };
          save(); return this.state(s, a);
        }
        case 'spy_lt_login': case 'spy_lt_queue': case 'spy_lt_decide': case 'spy_lt_alias': {
          // Mismas reglas que el servidor (espAccesoTeniente_, espDecidirPuro_, espColaPura_); aquí la foto es su propio dato.
          const R = this.R;
          const acc = R.espAccesoTeniente_({ spyTenienteKey: cfg.spyTenienteKey, adminPin: '1234' }, p);
          if (!acc.ok) return { ok: false, error: acc.error };
          const cola = () => {
            const c = R.espColaPura_(s.photos.map((f) => Object.assign({}, f, { file: f.id })), s.agents, s.missions);
            const data = {}; s.photos.forEach((f) => { data[f.id] = f.data; });
            c.pending.forEach((f) => { f.url = f.thumb = data[f.file]; delete f.file; });
            return Object.assign(c, { ok: true });
          };
          if (p.action === 'spy_lt_login') return { ok: true, config: { spyTitle: cfg.spyTitle, spyPointsMode: cfg.spyPointsMode } };
          if (p.action === 'spy_lt_queue') return cola();
          if (p.action === 'spy_lt_alias') {
            // Como el servidor: llega el id de la foto y el agente se busca aquí (la cola no lleva ids de agente).
            const foto = s.photos.find((f) => f.id === p.id);
            const a = foto && s.agents.find((x) => x.id === foto.agent); if (!a) return { ok: false, error: 'Agente no encontrado' };
            a.alias = R.espAliasAzar_(this.aliases(s, a.id), Math.random);
            save(); return Object.assign(cola(), { alias: a.alias });
          }
          if (!R.espEstadoDecision_(p.status)) return { ok: false, error: 'Estado no válido' };
          this.decidir(s, [p.id], p.status, acc.quien);
          save(); return cola();
        }
        case 'spy_feed': {
          // Mismo cálculo que el servidor (espFeedPuro_); aquí la "foto" es su propio dato en la demostración.
          const data = {}; s.photos.forEach((f) => { data[f.id] = f.data; });
          const out = this.R.espFeedPuro_(s.photos.map((f) => Object.assign({}, f, { file: f.id })), s.agents, s.missions, cfg, (f) => data[f] || '');
          out.photos.forEach((f) => { f.url = f.thumb = data[f.id]; delete f.file; });
          return Object.assign(out, { ok: true, config: this.pub(cfg), reveal: si(cfg.spyReveal), total: out.photos.length, intro: { photos: this.pub(cfg).spyIntroPhotos, at: cfg.spyIntroAt || '' } });
        }
      }
      if (String(p.key || '') !== '1234') return { ok: false, error: 'Clave incorrecta (en la demostración es 1234)' };
      switch (p.action) {
        case 'spy_admin_all': return this.admin(s);
        case 'spy_admin_missions':
          s.missions = (p.missions || []).filter((m) => String(m.text || '').trim()).map((m) => ({ id: m.id || 'm' + uid(), cat: m.cat || 'Otra', text: String(m.text).trim(), pts: parseInt(m.pts, 10) || 10, active: m.active !== false, mult: this.R.espMultNorm_(m.mult), when: String(m.when || '').trim().slice(0, 80) }));
          save(); return this.admin(s);
        case 'spy_admin_photo': {
          const ids = p.ids || [p.id];
          if (!this.R.espEstadoDecision_(p.status)) return { ok: false, error: 'Estado no válido' };
          this.decidir(s, ids, p.status, 'novios');
          save(); return this.admin(s);
        }
        case 'spy_admin_config': {
          const limpio = this.R.espConfigLimpia_(p.config || {});
          Object.keys(limpio).forEach((k) => { if (k in CFG0) cfg[k] = String(limpio[k]); });
          save(); return this.admin(s);
        }
        case 'spy_admin_intro_upload': {
          const actuales = this.R.espIntroLista_(cfg.spyIntroPhotos);
          if (actuales.length >= 12) return { ok: false, error: 'Ya hay 12 fotos en la intro. Quita alguna para subir otra.' };
          const img = this.R.espImagenDe_(p.data);
          if (!img.ok) return { ok: false, error: this.R.espErrorImagen_(img, 'foto') };
          const id = 'i' + uid() + uid();
          s.introData[id] = p.data; cfg.spyIntroPhotos = this.R.espIntroAgregar_(actuales.join(','), id, 12);
          save(); return this.admin(s);
        }
        case 'spy_admin_intro_remove': {
          const l = this.R.espIntroLista_(cfg.spyIntroPhotos);
          if (!l.includes(String(p.fileId || ''))) return { ok: false, error: 'Esa foto ya no está en la intro.' };
          cfg.spyIntroPhotos = this.R.espIntroQuitar_(l.join(','), p.fileId); delete s.introData[p.fileId];
          save(); return this.admin(s);
        }
        case 'spy_admin_intro_play': cfg.spyIntroAt = new Date().toISOString(); save(); return this.admin(s);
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

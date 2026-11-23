/**
 * El invitado espía — Backend (Google Apps Script)
 *
 * Vive en el MISMO proyecto de Apps Script que la web de la boda (Codigo.gs),
 * así reconoce a los invitados por su celular y sabe en qué mesa están.
 *
 * CÓMO INSTALAR:
 *  1. Abre tu Google Sheets de la boda → Extensiones → Apps Script.
 *  2. Junto a "Archivos" pulsa ＋ → Secuencia de comandos → nómbrala "Espia". Pega TODO este archivo. Guarda.
 *  3. En Codigo.gs, dentro de la función enrutar_, justo después de la línea
 *       if (accion === 'lookup') return buscar_(p);
 *     agrega esta línea:
 *       if (String(accion).indexOf('spy_') === 0) return espia_(p);
 *     (el Codigo.gs de la carpeta boda-julio-y-yami ya la trae).
 *  4. Elige la función "configurarEspia" → ▶ Ejecutar (acepta permisos de Drive si los pide).
 *     Se crean las pestañas "App Espía Misiones", "App Espía Agentes" y "App Espía Fotos"
 *     y la carpeta de Drive "Boda - Misiones del espía". Tus otras pestañas no se tocan.
 *  5. Implementar → Gestionar implementaciones → ✏️ → Versión: "Nueva versión" → Implementar.
 *     (La URL /exec sigue siendo la misma de la web de la boda.)
 */

var ESP_MISIONES = 'App Espía Misiones';
var ESP_AGENTES = 'App Espía Agentes';
var ESP_FOTOS = 'App Espía Fotos';
var ESP_CARPETA = 'Boda - Misiones del espía';

var ESP_COL_MISIONES = ['ID', 'Categoría', 'Misión', 'Puntos', 'Activa'];
var ESP_COL_AGENTES = ['Agente', 'Nombre', 'Mesa', 'Misiones asignadas', 'Token', 'Alta', 'Último acceso'];
var ESP_COL_FOTOS = ['ID', 'Fecha', 'Agente', 'Nombre', 'Mesa', 'ID misión', 'Misión', 'Puntos', 'Archivo (Drive)', 'Estado'];

// Ajustes del juego (se guardan en "App Configuracion" con el prefijo spy)
var ESP_CONFIG_INICIAL = {
  spyOpen: 'si',            // si = se pueden subir fotos
  spyReveal: 'no',          // si = ya se revelaron las misiones (pantalla y ranking completo)
  spyPerAgent: '5',         // misiones por agente
  spyShowRanking: 'si',     // ranking visible para invitados y en la pantalla
  spyShowNames: 'si',       // mostrar el nombre del agente en la pantalla
  spyWalkins: 'si',         // permitir entrar con nombre si no aparece en la lista
  spyBonus: '20',           // puntos extra por completar todas
  spyTitle: 'Misión: alto secreto',
  spyIntro: 'Agente: tú, sí, tú. Nadie puede conocer tus misiones. Cúmplelas sin que te cachen y sube aquí tus pruebas.',
  spyPrize: 'El cuartel general (los novios) sabrá recompensar al mejor agente.',
  spyUrl: ''                // dirección pública de la página (para los QR)
};

var ESP_EJEMPLOS = [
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

/* ------------------------------------------------------------------ */
/*  Instalación                                                         */
/* ------------------------------------------------------------------ */

function configurarEspia() {
  // Los ajustes no se escriben aquí: si faltan, el juego usa ESP_CONFIG_INICIAL y el panel los guarda.
  espHoja_(ESP_MISIONES, ESP_COL_MISIONES);
  espHoja_(ESP_AGENTES, ESP_COL_AGENTES);
  espHoja_(ESP_FOTOS, ESP_COL_FOTOS);
  try { espCarpeta_(); } catch (e) { Logger.log('Drive no disponible por ahora: ' + e); }
  Logger.log('¡El invitado espía está listo! Ahora: Implementar → Gestionar implementaciones → ✏️ → Nueva versión.');
}

// Abre la hoja "en limpio" por su ID. Desde el editor, getActive() recuerda la última pestaña
// que tenías abierta; si esa pestaña ya no existe, Google responde "No se encontró la hoja ####".
var ESP_LIBRO = null;
function espLibro_() {
  if (ESP_LIBRO) return ESP_LIBRO;
  var activo = SpreadsheetApp.getActive();
  try { ESP_LIBRO = SpreadsheetApp.openById(activo.getId()); } catch (e) { ESP_LIBRO = activo; }
  return ESP_LIBRO;
}

function espHoja_(nombre, columnas) {
  var ss = espLibro_();
  var sh = null;
  ss.getSheets().forEach(function (s) { if (!sh && s.getName() === nombre) sh = s; });
  if (!sh) sh = ss.insertSheet(nombre, ss.getSheets().length);
  if (sh.getLastRow() === 0) {
    sh.appendRow(columnas);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, columnas.length).setFontWeight('bold').setBackground('#f3ead9');
    // Pestaña de misiones nueva: arranca con las 28 de ejemplo
    if (nombre === ESP_MISIONES) {
      var filas = ESP_EJEMPLOS.map(function (e, i) { return ['m' + (i + 1), e[0], e[1], String(e[2]), 'si']; });
      sh.getRange(2, 1, filas.length, 5).setNumberFormat('@').setValues(filas);
    }
  }
  return sh;
}

function espCarpeta_() {
  var it = DriveApp.getFoldersByName(ESP_CARPETA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(ESP_CARPETA);
}

/* ------------------------------------------------------------------ */
/*  Rutas                                                               */
/* ------------------------------------------------------------------ */

function espia_(p) {
  var a = p.action;
  if (a === 'spy_lookup') return espBuscar_(p);
  if (a === 'spy_join') return conBloqueo_(function () { return espEntrar_(p); });
  if (a === 'spy_me') return espYo_(p);
  if (a === 'spy_upload') return espSubir_(p);
  if (a === 'spy_feed') return espFeed_(p);

  var cfg = leerConfig_();
  if (!cfg.adminPin || String(p.key || '') !== String(cfg.adminPin)) return { ok: false, error: 'Clave incorrecta' };
  switch (a) {
    case 'spy_admin_all': return espAdminTodo_();
    case 'spy_admin_missions': return conBloqueo_(function () { return espGuardarMisiones_(p.missions || []); });
    case 'spy_admin_photo': return conBloqueo_(function () { return espEstadoFoto_(p.ids || [p.id], p.status); });
    case 'spy_admin_config': return conBloqueo_(function () { return espGuardarConfig_(p.config || {}); });
    case 'spy_admin_reassign': return conBloqueo_(function () { return espReasignar_(p.agent); });
  }
  return { ok: false, error: 'Acción desconocida' };
}

/* ------------------------------------------------------------------ */
/*  Lectura de pestañas                                                 */
/* ------------------------------------------------------------------ */

function espFilas_(nombre, columnas) {
  var sh = espHoja_(nombre, columnas);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, columnas.length).getDisplayValues();
}

function espConfig_() {
  var cfg = leerConfig_(), out = {};
  Object.keys(ESP_CONFIG_INICIAL).forEach(function (k) { out[k] = cfg[k] !== undefined && cfg[k] !== '' ? cfg[k] : ESP_CONFIG_INICIAL[k]; });
  out.name1 = cfg.name1 || '';
  out.name2 = cfg.name2 || '';
  out.hashtag = cfg.hashtag || '';
  return out;
}

function espSi_(v) { return /^(si|sí|true|1)$/i.test(String(v || '').trim()); }

function espMisiones_() {
  return espFilas_(ESP_MISIONES, ESP_COL_MISIONES).filter(function (r) { return r[0] && r[2]; }).map(function (r) {
    return { id: r[0], cat: r[1] || 'Otra', text: r[2], pts: parseInt(r[3], 10) || 10, active: espSi_(r[4] || 'si') };
  });
}

function espAgentes_() {
  return espFilas_(ESP_AGENTES, ESP_COL_AGENTES).map(function (r, i) {
    return { row: i + 2, id: r[0], name: r[1], table: r[2], missions: String(r[3] || '').split(',').filter(String), token: r[4], created: r[5], seen: r[6] };
  }).filter(function (a) { return a.id; });
}

function espFotos_() {
  return espFilas_(ESP_FOTOS, ESP_COL_FOTOS).map(function (r, i) {
    return { row: i + 2, id: r[0], ts: r[1], agent: r[2], name: r[3], table: r[4], mission: r[5], missionText: r[6], pts: parseInt(r[7], 10) || 0, file: r[8], status: r[9] || 'ok' };
  }).filter(function (f) { return f.id; });
}

/* ------------------------------------------------------------------ */
/*  Mesas (del plano de la web de la boda)                              */
/* ------------------------------------------------------------------ */

function espMesaDe_(clave) {
  var plano = leerPlano_();
  if (!plano || !plano.seats || !plano.seats[clave]) return '';
  var a = plano.seats[clave];
  var t = (plano.tables || []).filter(function (x) { return x.id === a.t; })[0];
  return t ? String(t.name || '') : '';
}

/* ------------------------------------------------------------------ */
/*  Invitado: identificarse                                             */
/* ------------------------------------------------------------------ */

function espPrimerNombre_(n) { return String(n || '').trim().split(/\s+/)[0] || 'Agente'; }

function espBuscar_(p) {
  var cfg = espConfig_();
  var lista = leerInvitados_();
  var g = encontrar_(lista, { phone: p.phone, name: p.name });
  if (!g) return { ok: true, guest: null, walkins: espSi_(cfg.spyWalkins), config: cfg };
  var ms = miembros_(g), idx = asistentesIdx_(g);
  if (!idx.length) idx = ms.map(function (_, i) { return i; });
  var agentes = {};
  espAgentes_().forEach(function (a) { agentes[a.id] = true; });
  return {
    ok: true, config: cfg,
    guest: {
      id: g.id, label: etiqueta_(g),
      members: idx.map(function (i) { return { i: i, name: esMarcador_(ms[i]) ? '' : ms[i], placeholder: ms[i], joined: !!agentes[g.id + '#' + i] }; })
    }
  };
}

function espEntrar_(p) {
  var cfg = espConfig_();
  var agenteId, nombre, mesa;
  if (p.walkin) {
    if (!espSi_(cfg.spyWalkins)) return { ok: false, error: 'Pide ayuda a los novios para entrar al juego.' };
    nombre = String(p.name || '').trim().slice(0, 60);
    if (nombre.length < 2) return { ok: false, error: 'Escribe tu nombre' };
    agenteId = 'w-' + normalizar_(nombre).replace(/[^a-z0-9]+/g, '-') + '-' + normTel_(p.phone || '').slice(-4);
    mesa = String(p.table || '').trim().slice(0, 40);
  } else {
    var lista = leerInvitados_();
    var g = lista.filter(function (x) { return x.id === p.gid; })[0];
    if (!g) return { ok: false, error: 'No encontramos tu invitación' };
    // Solo puede entrar quien conoce el celular o un nombre del grupo
    var ok = (normTel_(p.phone) && telefonos_(g.phone).indexOf(normTel_(p.phone)) >= 0) ||
      (p.name && miembros_(g).some(function (m) { return normalizar_(m) === normalizar_(p.name); }));
    if (!ok) return { ok: false, error: 'Los datos no coinciden con la invitación' };
    var i = parseInt(p.i, 10) || 0;
    var ms = miembros_(g);
    if (i < 0 || i >= ms.length) return { ok: false, error: 'Elige quién eres' };
    nombre = String(p.memberName || '').trim() || ms[i];
    if (esMarcador_(nombre)) return { ok: false, error: 'Escribe tu nombre' };
    agenteId = g.id + '#' + i;
    mesa = espMesaDe_(agenteId);
  }

  var agentes = espAgentes_();
  var ag = agentes.filter(function (a) { return a.id === agenteId; })[0];
  var sh = espHoja_(ESP_AGENTES, ESP_COL_AGENTES);
  var ahora = new Date().toISOString();
  if (!ag) {
    var misiones = espAsignar_(agentes, mesa, parseInt(cfg.spyPerAgent, 10) || 5);
    ag = { id: agenteId, name: nombre, table: mesa, missions: misiones, token: Utilities.getUuid().replace(/-/g, ''), created: ahora, seen: ahora };
    sh.appendRow([ag.id, ag.name, ag.table, ag.missions.join(','), ag.token, ag.created, ag.seen]);
    sh.getRange(sh.getLastRow(), 1, 1, ESP_COL_AGENTES.length).setNumberFormat('@');
  } else {
    // Ya era agente (otro celular o volvió a entrar): mismas misiones, mesa al día
    if (!ag.table && mesa) ag.table = mesa;
    sh.getRange(ag.row, 2, 1, 2).setValues([[nombre, ag.table]]);
    sh.getRange(ag.row, 7).setValue(ahora);
    ag.name = nombre;
  }
  return espEstado_(ag, cfg);
}

// Reparte misiones: las menos usadas en su mesa, luego las menos usadas en general, mezclando categorías
function espAsignar_(agentes, mesa, n) {
  var activas = espMisiones_().filter(function (m) { return m.active; });
  var enMesa = {}, total = {};
  agentes.forEach(function (a) {
    a.missions.forEach(function (id) {
      total[id] = (total[id] || 0) + 1;
      if (mesa && a.table === mesa) enMesa[id] = (enMesa[id] || 0) + 1;
    });
  });
  var azar = {};
  activas.forEach(function (m) { azar[m.id] = Math.random(); });
  function costo(m) { return (enMesa[m.id] || 0) * 1000 + (total[m.id] || 0) + azar[m.id]; }
  var porCat = {};
  activas.forEach(function (m) { (porCat[m.cat] = porCat[m.cat] || []).push(m); });
  Object.keys(porCat).forEach(function (c) { porCat[c].sort(function (a, b) { return costo(a) - costo(b); }); });
  var cats = Object.keys(porCat).sort(function () { return Math.random() - 0.5; });
  var elegidas = [];
  while (elegidas.length < n && cats.some(function (c) { return porCat[c].length; })) {
    cats.forEach(function (c) { if (elegidas.length < n && porCat[c].length) elegidas.push(porCat[c].shift().id); });
  }
  return elegidas;
}

function espReasignar_(agenteId) {
  var cfg = espConfig_();
  var agentes = espAgentes_();
  var ag = agentes.filter(function (a) { return a.id === agenteId; })[0];
  if (!ag) return { ok: false, error: 'Agente no encontrado' };
  var hechas = {};
  espFotos_().forEach(function (f) { if (f.agent === ag.id && f.status !== 'rechazada') hechas[f.mission] = true; });
  var conservar = ag.missions.filter(function (id) { return hechas[id]; });
  var otros = agentes.filter(function (a) { return a.id !== ag.id; });
  var nuevas = espAsignar_(otros.concat([{ table: ag.table, missions: conservar }]), ag.table, (parseInt(cfg.spyPerAgent, 10) || 5) + conservar.length)
    .filter(function (id) { return conservar.indexOf(id) < 0; })
    .slice(0, Math.max(0, (parseInt(cfg.spyPerAgent, 10) || 5) - conservar.length));
  ag.missions = conservar.concat(nuevas);
  espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 4).setNumberFormat('@').setValue(ag.missions.join(','));
  return espAdminTodo_();
}

function espAgenteValido_(p) {
  var ag = espAgentes_().filter(function (a) { return a.id === p.agent; })[0];
  if (!ag || !p.token || ag.token !== p.token) return null;
  return ag;
}

/* ------------------------------------------------------------------ */
/*  Invitado: estado, fotos y puntos                                    */
/* ------------------------------------------------------------------ */

function espPuntos_(fotos, misiones, bono) {
  // Cuenta una vez cada misión con foto aceptada (oculta también cuenta; rechazada no)
  var porAgente = {}, pts = {};
  misiones.forEach(function (m) { pts[m.id] = m.pts; });
  fotos.forEach(function (f) {
    if (f.status === 'rechazada') return;
    var a = porAgente[f.agent] = porAgente[f.agent] || { name: f.name, table: f.table, done: {}, score: 0, photos: 0 };
    a.photos++;
    if (!a.done[f.mission]) { a.done[f.mission] = true; a.score += pts[f.mission] != null ? pts[f.mission] : f.pts; }
  });
  return porAgente;
}

function espRanking_(fotos, misiones, agentes, bono) {
  var pa = espPuntos_(fotos, misiones);
  var asig = {};
  agentes.forEach(function (a) { asig[a.id] = a; });
  return Object.keys(pa).map(function (id) {
    var a = pa[id], ag = asig[id];
    var total = ag ? ag.missions.length : 0;
    var hechas = ag ? ag.missions.filter(function (m) { return a.done[m]; }).length : Object.keys(a.done).length;
    var completo = total > 0 && hechas >= total;
    return { agent: id, name: espPrimerNombre_(ag ? ag.name : a.name), fullName: ag ? ag.name : a.name, table: ag ? ag.table : a.table,
      score: a.score + (completo ? bono : 0), done: hechas, total: total, photos: a.photos, complete: completo };
  }).sort(function (x, y) { return y.score - x.score || y.done - x.done; });
}

function espEstado_(ag, cfg) {
  cfg = cfg || espConfig_();
  var misiones = espMisiones_();
  var porId = {};
  misiones.forEach(function (m) { porId[m.id] = m; });
  var fotos = espFotos_();
  var mias = fotos.filter(function (f) { return f.agent === ag.id; });
  var bono = parseInt(cfg.spyBonus, 10) || 0;
  var ranking = espRanking_(fotos, misiones, espAgentes_(), bono);
  var yo = ranking.filter(function (r) { return r.agent === ag.id; })[0];
  var res = {
    ok: true, config: cfg,
    agent: { id: ag.id, token: ag.token, name: ag.name, table: ag.table, score: yo ? yo.score : 0, place: yo ? ranking.indexOf(yo) + 1 : 0, agents: ranking.length },
    missions: ag.missions.map(function (id) {
      var m = porId[id] || { id: id, cat: '', text: '(misión retirada)', pts: 0 };
      var fs = mias.filter(function (f) { return f.mission === id; });
      return { id: id, cat: m.cat, text: m.text, pts: m.pts,
        photos: fs.map(function (f) { return { id: f.id, url: espUrl_(f.file, 600), status: f.status }; }),
        done: fs.some(function (f) { return f.status !== 'rechazada'; }) };
    })
  };
  if (espSi_(cfg.spyShowRanking) || espSi_(cfg.spyReveal)) {
    res.ranking = ranking.slice(0, 10).map(function (r) { return { name: r.name, table: r.table, score: r.score, done: r.done, total: r.total, me: r.agent === ag.id }; });
  }
  return res;
}

function espYo_(p) {
  var ag = espAgenteValido_(p);
  if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
  return espEstado_(ag);
}

function espUrl_(fileId, w) { return fileId ? 'https://lh3.googleusercontent.com/d/' + fileId + '=w' + (w || 1600) : ''; }

function espSubir_(p) {
  var cfg = espConfig_();
  if (!espSi_(cfg.spyOpen)) return { ok: false, error: 'El cuartel general ya cerró la entrega de pruebas.' };
  var ag = espAgenteValido_(p);
  if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
  if (ag.missions.indexOf(p.mission) < 0) return { ok: false, error: 'Esa misión no es tuya' };
  var m = espMisiones_().filter(function (x) { return x.id === p.mission; })[0] || { text: '', pts: 0 };
  var mt = String(p.data || '').match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
  if (!mt) return { ok: false, error: 'La foto no es válida' };
  var ext = mt[1].indexOf('png') >= 0 ? 'png' : 'jpg';
  var nombre = espPrimerNombre_(ag.name) + ' - ' + (ag.table || 'sin mesa') + ' - ' + p.mission + ' - ' +
    Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HHmmss') + '.' + ext;
  var blob = Utilities.newBlob(Utilities.base64Decode(mt[2]), mt[1], nombre.replace(/[\\\/:*?"<>|#]+/g, '_'));
  var archivo = espCarpeta_().createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  archivo.setDescription('Misión: ' + m.text);
  conBloqueo_(function () {
    var sh = espHoja_(ESP_FOTOS, ESP_COL_FOTOS);
    sh.appendRow([nuevoId_(), new Date().toISOString(), ag.id, ag.name, ag.table, p.mission, m.text, m.pts, archivo.getId(), 'ok']);
    sh.getRange(sh.getLastRow(), 1, 1, ESP_COL_FOTOS.length).setNumberFormat('@');
    espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 7).setValue(new Date().toISOString());
  });
  return espEstado_(ag, cfg);
}

/* ------------------------------------------------------------------ */
/*  Pantalla (proyector): fotos en vivo                                 */
/* ------------------------------------------------------------------ */

function espFeed_(p) {
  var cfg = espConfig_();
  var revelar = espSi_(cfg.spyReveal);
  var misiones = espMisiones_();
  var fotos = espFotos_();
  var visibles = fotos.filter(function (f) { return f.status === 'ok'; }).slice(-80).reverse();
  var res = {
    ok: true, config: cfg, total: visibles.length, reveal: revelar,
    photos: visibles.map(function (f) {
      return { id: f.id, ts: f.ts, url: espUrl_(f.file, 1600), thumb: espUrl_(f.file, 400),
        name: espSi_(cfg.spyShowNames) ? espPrimerNombre_(f.name) : '', table: espSi_(cfg.spyShowNames) ? f.table : '',
        mission: revelar ? f.missionText : '' };
    }),
    stats: { agents: espAgentes_().length, photos: fotos.filter(function (f) { return f.status !== 'rechazada'; }).length }
  };
  if (espSi_(cfg.spyShowRanking) || revelar) {
    res.ranking = espRanking_(fotos, misiones, espAgentes_(), parseInt(cfg.spyBonus, 10) || 0).slice(0, 10)
      .map(function (r) { return { name: r.name, table: r.table, score: r.score, done: r.done, total: r.total }; });
  }
  return res;
}

/* ------------------------------------------------------------------ */
/*  Panel de los novios                                                 */
/* ------------------------------------------------------------------ */

function espAdminTodo_() {
  var cfg = espConfig_();
  var misiones = espMisiones_(), agentes = espAgentes_(), fotos = espFotos_();
  var ranking = espRanking_(fotos, misiones, agentes, parseInt(cfg.spyBonus, 10) || 0);
  var porAgente = {};
  ranking.forEach(function (r) { porAgente[r.agent] = r; });
  var carpeta = '';
  try { carpeta = espCarpeta_().getUrl(); } catch (e) {}
  return {
    ok: true, config: cfg, folderUrl: carpeta, missions: misiones,
    agents: agentes.map(function (a) {
      var r = porAgente[a.id] || {};
      return { id: a.id, name: a.name, table: a.table, missions: a.missions, created: a.created, seen: a.seen, score: r.score || 0, done: r.done || 0, photos: r.photos || 0 };
    }),
    photos: fotos.slice().reverse().map(function (f) {
      return { id: f.id, ts: f.ts, agent: f.agent, name: f.name, table: f.table, mission: f.mission, missionText: f.missionText, pts: f.pts,
        status: f.status, file: f.file, thumb: espUrl_(f.file, 500), url: espUrl_(f.file, 2000), drive: f.file ? 'https://drive.google.com/file/d/' + f.file + '/view' : '' };
    }),
    ranking: ranking
  };
}

function espGuardarMisiones_(lista) {
  var sh = espHoja_(ESP_MISIONES, ESP_COL_MISIONES);
  var usados = {};
  var filas = lista.filter(function (m) { return String(m.text || '').trim(); }).map(function (m) {
    var id = String(m.id || '').trim();
    if (!id || usados[id]) id = 'm' + nuevoId_();
    usados[id] = true;
    return [id, String(m.cat || 'Otra').trim(), String(m.text).trim(), parseInt(m.pts, 10) || 10, m.active === false || m.active === 'no' ? 'no' : 'si'];
  });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, ESP_COL_MISIONES.length).clearContent();
  if (filas.length) {
    var r = sh.getRange(2, 1, filas.length, ESP_COL_MISIONES.length);
    r.setNumberFormat('@');
    r.setValues(filas.map(function (f) { return f.map(String); }));
  }
  return espAdminTodo_();
}

function espEstadoFoto_(ids, estado) {
  if (['ok', 'oculta', 'rechazada'].indexOf(estado) < 0) return { ok: false, error: 'Estado no válido' };
  var quiero = {};
  ids.forEach(function (id) { quiero[id] = true; });
  var sh = espHoja_(ESP_FOTOS, ESP_COL_FOTOS);
  espFotos_().forEach(function (f) { if (quiero[f.id]) sh.getRange(f.row, 10).setValue(estado); });
  return espAdminTodo_();
}

function espGuardarConfig_(c) {
  var limpio = {};
  Object.keys(c).forEach(function (k) { if (ESP_CONFIG_INICIAL.hasOwnProperty(k)) limpio[k] = c[k]; });
  guardarConfig_(limpio);
  return espAdminTodo_();
}

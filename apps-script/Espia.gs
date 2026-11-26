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
 *     (el Codigo.gs de la web de la boda ya la trae).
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

var ESP_COL_MISIONES = ['ID', 'Categoría', 'Misión', 'Puntos', 'Activa', 'Multiplicador', 'Cuándo'];
var ESP_COL_AGENTES = ['Agente', 'Nombre', 'Mesa', 'Misiones asignadas', 'Token', 'Alta', 'Último acceso', 'Alias', 'Avatar'];
var ESP_COL_FOTOS = ['ID', 'Fecha', 'Agente', 'Nombre', 'Mesa', 'ID misión', 'Misión', 'Puntos', 'Archivo (Drive)', 'Estado', 'Decidió'];

// Ajustes del juego (se guardan en "App Configuracion" con el prefijo spy)
var ESP_CONFIG_INICIAL = {
  spyOpen: 'si',            // si = se pueden subir fotos
  spyReveal: 'no',          // si = ya se revelaron las misiones (pantalla y ranking completo)
  spyPerAgent: '5',         // misiones por agente
  spyShowRanking: 'si',     // ranking visible para invitados y en la pantalla
  spyShowNames: 'si',       // mostrar el nombre del agente en la pantalla
  spyWalkins: 'si',         // permitir entrar con nombre si no aparece en la lista
  spyBonus: '20',           // puntos extra por completar todas
  spyLegendRate: '1',       // probabilidad (0 a 1) de que un agente reciba además una misión legendaria (1 = todos)
  spyPointsMode: 'instante', // instante = la foto suma al subirla; aprobar = suma cuando los novios la aprueban
  spyTitle: 'Misión: alto secreto',
  spyIntro: 'Agente: tú, sí, tú. Nadie puede conocer tus misiones. Cúmplelas sin que te cachen y sube aquí tus pruebas.',
  spyPrize: 'El cuartel general (los novios) sabrá recompensar al mejor agente.',
  spyUrl: '',               // dirección pública de la página (para los QR)
  spyIntroPhotos: '',       // ids de Drive de las fotos de los novios para la intro, separados por coma (se envían como direcciones)
  spyIntroAt: '',           // ISO del último "Iniciar intro": la pantalla en vivo lo usa como disparador
  spyTenienteKey: ''        // clave de los tenientes (vacía = no hay tenientes). Se guarda en propiedades del script, no en la hoja; nunca sale en respuestas públicas
};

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

var ESP_ENCABEZADOS_OK = {}; // pestañas cuyo encabezado ya se revisó en esta ejecución
var ESP_HOJAS = {};           // pestañas ya abiertas en esta ejecución (no se vuelve a pedir getSheets())
function espHoja_(nombre, columnas) {
  if (ESP_HOJAS[nombre]) return ESP_HOJAS[nombre];
  var ss = espLibro_();
  var sh = null;
  ss.getSheets().forEach(function (s) { if (!sh && s.getName() === nombre) sh = s; });
  if (!sh) sh = ss.insertSheet(nombre, ss.getSheets().length);
  if (sh.getLastRow() === 0) {
    sh.appendRow(columnas);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, columnas.length).setFontWeight('bold').setBackground('#f3ead9');
    // Pestaña de misiones nueva: arranca con la lista sugerida v2
    if (nombre === ESP_MISIONES) {
      var filas = espEjemplosMisiones_().map(function (m) { return [m.id, m.cat, m.text, String(m.pts), 'si', String(m.mult), m.when]; });
      sh.getRange(2, 1, filas.length, columnas.length).setNumberFormat('@').setValues(filas);
    }
  } else if (!ESP_ENCABEZADOS_OK[nombre] && (sh.getLastColumn() < columnas.length || String(sh.getRange(1, columnas.length).getValue()) !== columnas[columnas.length - 1])) {
    // Hoja de una versión anterior con menos columnas (o sin el último título): se agregan los títulos nuevos
    if (sh.getMaxColumns() < columnas.length) sh.insertColumnsAfter(sh.getMaxColumns(), columnas.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, columnas.length).setValues([columnas]).setFontWeight('bold').setBackground('#f3ead9');
  }
  ESP_ENCABEZADOS_OK[nombre] = true;
  ESP_HOJAS[nombre] = sh;
  return sh;
}

function espCarpeta_() {
  var it = DriveApp.getFoldersByName(ESP_CARPETA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(ESP_CARPETA);
}

// Dirección de la carpeta para el panel; se recuerda 6 horas para no buscarla en Drive en cada consulta.
function espCarpetaUrl_() {
  var cache = null, url = '';
  try { cache = CacheService.getScriptCache(); url = cache.get('espia-carpeta') || ''; } catch (e) {}
  if (url) return url;
  try { url = espCarpeta_().getUrl(); } catch (e) { return ''; }
  try { if (cache && url) cache.put('espia-carpeta', url, 21600); } catch (e) {}
  return url;
}

/* ------------------------------------------------------------------ */
/*  Memoria por ejecución y bloqueo                                     */
/* ------------------------------------------------------------------ */

// Cada petición lee cada pestaña una sola vez (agentes, fotos, misiones, ajustes).
// Lo leído se olvida al entrar y al salir del bloqueo: adentro se lee en limpio y la respuesta ve lo escrito.
var ESP_MEMO = {};
function espMemo_(clave, fn) {
  if (!ESP_MEMO.hasOwnProperty(clave)) ESP_MEMO[clave] = fn();
  return ESP_MEMO[clave];
}
function espOlvidar_() { ESP_MEMO = {}; }

// El bloqueo del script (compartido con la web de la boda) solo para leer-modificar-escribir la hoja.
// fn devuelve {ok: true, …} o un error; la respuesta completa se arma después, ya sin el bloqueo.
function espBloqueo_(fn) {
  espOlvidar_();
  try { return conBloqueo_(fn); } finally { espOlvidar_(); espFeedOlvidar_(); }
}

/* ------------------------------------------------------------------ */
/*  Rutas                                                               */
/* ------------------------------------------------------------------ */

function espia_(p) {
  var a = p.action;
  if (a === 'spy_lookup') return espBuscar_(p);
  if (a === 'spy_join') return espEntrar_(p);
  if (a === 'spy_me') return espYo_(p);
  if (a === 'spy_upload') return espSubir_(p);
  if (a === 'spy_feed') return espFeed_(p);
  if (a === 'spy_alias_suggest') return espAliasSugerir_(p);
  if (a === 'spy_profile') return espPerfil_(p);
  if (a === 'spy_profile_selfie') return espPerfilSelfie_(p);
  if (String(a).indexOf('spy_lt_') === 0) return espTeniente_(p);

  var cfg = espLeerConfig_();
  if (!cfg.adminPin || String(p.key || '') !== String(cfg.adminPin)) return { ok: false, error: 'Clave incorrecta' };
  var r;
  switch (a) {
    case 'spy_admin_all': return espAdminTodo_();
    case 'spy_admin_missions': r = espBloqueo_(function () { return espGuardarMisiones_(p.missions || []); }); break;
    case 'spy_admin_photo': r = espBloqueo_(function () { return espDecidir_(p.ids || [p.id], p.status, 'novios'); }); break;
    case 'spy_admin_config': r = espBloqueo_(function () { return espGuardarConfig_(p.config || {}); }); break;
    case 'spy_admin_reassign': r = espBloqueo_(function () { return espReasignar_(p.agent); }); break;
    case 'spy_admin_intro_upload': r = espIntroSubir_(p.data); break;
    case 'spy_admin_intro_remove': r = espIntroQuitarFoto_(p.fileId); break;
    case 'spy_admin_intro_play': r = espBloqueo_(function () { guardarConfig_({ spyIntroAt: new Date().toISOString() }); return { ok: true }; }); break;
    default: return { ok: false, error: 'Acción desconocida' };
  }
  return r && r.ok ? espAdminTodo_() : r;
}

/* ------------------------------------------------------------------ */
/*  Lectura de pestañas                                                 */
/* ------------------------------------------------------------------ */

function espFilas_(nombre, columnas) {
  var sh = espHoja_(nombre, columnas);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, columnas.length).getDisplayValues();
}

// La clave de teniente vive en las propiedades del script, NO en "App Configuracion": esa pestaña la lee
// la acción pública de la web de la boda (Codigo.gs) y la clave se vería desde fuera.
var ESP_PROP_TENIENTE = 'ESPIA_TENIENTE_KEY';
function espClaveTeniente_() {
  try { return String(PropertiesService.getScriptProperties().getProperty(ESP_PROP_TENIENTE) || ''); } catch (e) { return ''; }
}

// Ajustes con la clave de teniente (de las propiedades del script) para decidir el acceso.
function espLeerConfig_() { return espMemo_('leerConfig', leerConfig_); }

function espCfgAcceso_() {
  var cfg = espLeerConfig_(), c = {};
  Object.keys(cfg).forEach(function (k) { c[k] = cfg[k]; });
  c.spyTenienteKey = espClaveTeniente_();
  return c;
}

// conClave = true solo para el panel de los novios: la clave de teniente nunca va en respuestas públicas.
function espConfig_(conClave) {
  return espMemo_(conClave ? 'cfgPanel' : 'cfg', function () { return espConfigLeer_(conClave); });
}
function espConfigLeer_(conClave) {
  var cfg = espLeerConfig_(), out = {};
  Object.keys(ESP_CONFIG_INICIAL).forEach(function (k) { out[k] = cfg[k] !== undefined && cfg[k] !== '' ? cfg[k] : ESP_CONFIG_INICIAL[k]; });
  out.name1 = cfg.name1 || '';
  out.name2 = cfg.name2 || '';
  out.hashtag = cfg.hashtag || '';
  if (conClave) out.spyTenienteKey = espClaveTeniente_(); else { delete out.spyTenienteKey; out.spyIntroPhotos = espIntroUrls_(out.spyIntroPhotos, 1600); }
  return out;
}

function espSi_(v) { return /^(si|sí|true|1)$/i.test(String(v || '').trim()); }

function espMisiones_() {
  return espMemo_('misiones', function () {
    return espFilas_(ESP_MISIONES, ESP_COL_MISIONES).filter(function (r) { return r[0] && r[2]; }).map(espMisionDeFila_);
  });
}

function espAgentes_() {
  return espMemo_('agentes', function () {
    return espFilas_(ESP_AGENTES, ESP_COL_AGENTES).map(function (r, i) {
      return { row: i + 2, id: r[0], name: r[1], table: r[2], missions: String(r[3] || '').split(',').filter(String), token: r[4], created: r[5], seen: r[6], alias: String(r[7] || ''), avatar: espAvatarDeCelda_(r[8]) };
    }).filter(function (a) { return a.id; });
  });
}

function espAvatarDeCelda_(v) {
  if (!v) return null;
  try { return espAvatarLimpio_(JSON.parse(String(v))); } catch (e) { return null; }
}

function espFotos_() {
  return espMemo_('fotos', function () {
    return espFilas_(ESP_FOTOS, ESP_COL_FOTOS).map(function (r, i) {
      return { row: i + 2, id: r[0], ts: r[1], agent: r[2], name: r[3], table: r[4], mission: r[5], missionText: r[6], pts: parseInt(r[7], 10) || 0, file: r[8], status: r[9] || 'ok', decided: String(r[10] || '') };
    }).filter(function (f) { return f.id; });
  });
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

  var r = espBloqueo_(function () {
    var agentes = espAgentes_();
    var ag = agentes.filter(function (a) { return a.id === agenteId; })[0];
    var sh = espHoja_(ESP_AGENTES, ESP_COL_AGENTES);
    var ahora = new Date().toISOString();
    if (!ag) {
      var misiones = espAsignar_(agentes, mesa, parseInt(cfg.spyPerAgent, 10) || 5, cfg);
      ag = { id: agenteId, name: nombre, table: mesa, missions: misiones, token: Utilities.getUuid().replace(/-/g, ''), created: ahora, seen: ahora, alias: '', avatar: null };
      sh.appendRow([ag.id, ag.name, ag.table, ag.missions.join(','), ag.token, ag.created, ag.seen, '', '']);
      sh.getRange(sh.getLastRow(), 1, 1, ESP_COL_AGENTES.length).setNumberFormat('@');
    } else {
      // Ya era agente (otro celular o volvió a entrar): mismas misiones, mesa al día
      if (!ag.table && mesa) ag.table = mesa;
      sh.getRange(ag.row, 2, 1, 2).setValues([[nombre, ag.table]]);
      sh.getRange(ag.row, 7).setValue(ahora);
      ag.name = nombre;
    }
    return { ok: true, ag: ag };
  });
  if (!r || !r.ok) return r;
  return espEstado_(espConLegendaria_(r.ag) || r.ag);
}

// Reparte misiones (ver espAsignarPuro_); la probabilidad de legendaria viene de los ajustes.
function espAsignar_(agentes, mesa, n, cfg) {
  var tasa = parseFloat((cfg || espConfig_()).spyLegendRate);
  if (isNaN(tasa)) tasa = 1;
  return espAsignarPuro_(agentes, espMisiones_(), mesa, n, tasa, Math.random);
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
  var nuevas = espAsignar_(otros.concat([{ table: ag.table, missions: conservar }]), ag.table, (parseInt(cfg.spyPerAgent, 10) || 5) + conservar.length, cfg)
    .filter(function (id) { return conservar.indexOf(id) < 0; })
    .slice(0, Math.max(0, (parseInt(cfg.spyPerAgent, 10) || 5) - conservar.length));
  ag.missions = conservar.concat(nuevas);
  espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 4).setNumberFormat('@').setValue(ag.missions.join(','));
  return { ok: true };
}

function espAgenteValido_(p) {
  var ag = espAgentes_().filter(function (a) { return a.id === p.agent; })[0];
  if (!ag || !p.token || ag.token !== p.token) return null;
  return ag;
}

/* ------------------------------------------------------------------ */
/*  Invitado: estado, fotos y puntos                                    */
/* ------------------------------------------------------------------ */

/* === REGLAS PURAS === */
// Sin SpreadsheetApp, DriveApp, Utilities ni Session: js/reglas.js carga este bloque en el navegador
// para las pruebas y la demostración. Toda constante que usen estas funciones va aquí dentro.

var ESP_ESTADOS = ['pendiente', 'ok', 'privada', 'rechazada'];

// Lista sugerida v2: [categoría, texto, puntos, multiplicador, cuándo]. Sin misiones de ceremonia.
var ESP_EJEMPLOS = [
  ['Pista', 'Alguien bailando como si nadie lo viera.', 15, 1, ''],
  ['Pista', 'La víbora de la mar vista desde adentro.', 20, 1, 'en la pista'],
  ['Pista', 'El paso de baile más arriesgado de la noche.', 10, 1, ''],
  ['Pista', 'Alguien cantando con los ojos cerrados como si fuera su concierto.', 10, 1, ''],
  ['Pista', 'La pista llena, vista desde el lugar más alto que encuentres.', 15, 1, ''],
  ['Pista', 'Una pareja bailando pegadito una canción movida sin saber el paso.', 10, 1, ''],
  ['Los novios', 'Los novios riéndose sin posar.', 20, 1, ''],
  ['Los novios', 'Los novios abrazados sin saber que los estás viendo.', 20, 1, ''],
  ['Los novios', 'Una lágrima que alguno de los dos intenta disimular.', 15, 1, ''],
  ['Los novios', 'Los novios escapándose un minuto para respirar a solas.', 20, 1, ''],
  ['Los novios', 'Los zapatos de la novia cuando ya se los cambió por unos cómodos.', 15, 1, ''],
  ['Los novios', 'Los novios brindando con sus papás.', 15, 1, ''],
  ['Momentos clave', 'El brindis de entrada.', 15, 1, '19:45'],
  ['Momentos clave', 'El primer baile visto desde atrás de alguien.', 20, 1, '21:00'],
  ['Momentos clave', 'El pastel intacto, antes del primer corte.', 15, 1, ''],
  ['Momentos clave', 'Alguien en la fogata.', 15, 1, 'después de la 1:00'],
  ['Momentos clave', 'El ramo en el aire, justo cuando sale volando.', 20, 1, ''],
  ['Momentos clave', 'El brindis que le haga un nudo en la garganta a media sala.', 15, 1, ''],
  ['Chuscas', 'Un invitado tomando un shot.', 10, 1, ''],
  ['Chuscas', 'Alguien tirado en el piso.', 15, 1, ''],
  ['Chuscas', 'Alguien repitiendo postre convencido de que nadie lo ve.', 10, 1, ''],
  ['Chuscas', 'La primera corbata amarrada en la cabeza.', 10, 1, ''],
  ['Chuscas', 'Alguien dormido en una silla, con todo y música.', 15, 1, ''],
  ['Chuscas', 'Un grupo intentando tomarse una selfie... y fracasando.', 10, 1, ''],
  ['Cazar invitados', 'Un invitado que no conoces tomando un shot.', 15, 1, ''],
  ['Cazar invitados', 'Una selfie con el invitado de tu mesa al que menos conoces.', 10, 1, ''],
  ['Cazar invitados', 'Tres generaciones de la misma familia en una sola foto.', 15, 1, ''],
  ['Cazar invitados', 'Una foto con el invitado que vino desde más lejos.', 10, 1, ''],
  ['Cazar invitados', 'Dos invitados vestidos casi igual, sin ponerse de acuerdo.', 10, 1, ''],
  ['Cazar invitados', 'Un invitado brindando con alguien que acaba de conocer.', 10, 1, ''],
  ['Legendaria', 'El velo de la novia en otra cabeza.', 10, 3, ''],
  ['Legendaria', 'Alguien con el ramo.', 10, 2, ''],
  ['Legendaria', 'La novia en el piso.', 10, 3, ''],
  ['Legendaria', 'El novio en el piso.', 10, 3, ''],
  ['Legendaria', 'Se le cayó la cheve o el pisto a alguien.', 10, 2, ''],
  ['Legendaria', 'Alguien vomitando.', 10, 2, ''],
  ['Legendaria', 'Alguien fumando mota.', 10, 2, '']
];

// Lista sugerida como misiones; los ids llevan prefijo propio para no chocar con las que ya existan.
function espEjemplosMisiones_() {
  return ESP_EJEMPLOS.map(function (e, i) { return { id: 'v2-' + (i + 1), cat: e[0], text: e[1], pts: e[2], active: true, mult: e[3], when: e[4] }; });
}

// Multiplicador: solo 1 (normal), 2 o 3 (legendaria). Vacío o inválido = 1.
function espMultNorm_(v) { var n = Number(v); return n === 2 || n === 3 ? n : 1; }

// Una fila de la pestaña de misiones. Las filas de la versión 1 no traen las dos columnas nuevas.
function espMisionDeFila_(r) {
  return { id: r[0], cat: r[1] || 'Otra', text: r[2], pts: parseInt(r[3], 10) || 10, active: /^(si|sí|true|1)$/i.test(String(r[4] || 'si').trim()),
    mult: espMultNorm_(r[5]), when: String(r[6] == null ? '' : r[6]).trim() };
}

// Una misión es normal (cuenta para el bono) cuando su multiplicador es 1.
function espEsNormal_(def) { return !def || Number(def.mult || 1) === 1; }

// Reparto: n misiones normales (las menos usadas en la mesa, luego en general, mezclando categorías)
// y, con probabilidad tasaLeyenda, una legendaria más (una que nadie de la mesa tenga y la menos repartida).
// rnd: () => número en [0, 1). La primera llamada decide si toca legendaria.
function espAsignarPuro_(agentes, misiones, mesa, n, tasaLeyenda, rnd) {
  rnd = rnd || Math.random;
  var quiereLeyenda = rnd() < (Number(tasaLeyenda) || 0);
  var activas = misiones.filter(function (m) { return m.active; });
  var enMesa = {}, total = {};
  agentes.forEach(function (a) {
    a.missions.forEach(function (id) {
      total[id] = (total[id] || 0) + 1;
      if (mesa && a.table === mesa) enMesa[id] = (enMesa[id] || 0) + 1;
    });
  });
  var azar = {};
  activas.forEach(function (m) { azar[m.id] = rnd(); });
  function costo(m) { return (enMesa[m.id] || 0) * 1000 + (total[m.id] || 0) + azar[m.id]; }
  function porCosto(a, b) { return costo(a) - costo(b); }
  var porCat = {};
  activas.filter(espEsNormal_).forEach(function (m) { (porCat[m.cat] = porCat[m.cat] || []).push(m); });
  Object.keys(porCat).forEach(function (c) { porCat[c].sort(porCosto); });
  var cats = Object.keys(porCat).sort(function () { return rnd() - 0.5; });
  var elegidas = [];
  while (elegidas.length < n && cats.some(function (c) { return porCat[c].length; })) {
    cats.forEach(function (c) { if (elegidas.length < n && porCat[c].length) elegidas.push(porCat[c].shift().id); });
  }
  if (quiereLeyenda) {
    var leyenda = espLegendariaFaltante_({ table: mesa, missions: elegidas }, agentes, activas, rnd);
    if (leyenda) elegidas.push(leyenda);
  }
  return elegidas;
}

// La legendaria que le toca a un agente que todavía no tiene una ('' si ya tiene o no hay activas):
// la que nadie de su mesa tenga y, entre esas, la menos repartida.
function espLegendariaFaltante_(agente, agentes, misiones, rnd) {
  rnd = rnd || Math.random;
  var porId = {};
  misiones.forEach(function (m) { porId[m.id] = m; });
  var tiene = (agente.missions || []).some(function (id) { return porId[id] && !espEsNormal_(porId[id]); });
  if (tiene) return '';
  var enMesa = {}, total = {};
  agentes.forEach(function (a) {
    if (a.id && a.id === agente.id) return;
    (a.missions || []).forEach(function (id) {
      total[id] = (total[id] || 0) + 1;
      if (agente.table && a.table === agente.table) enMesa[id] = (enMesa[id] || 0) + 1;
    });
  });
  var candidatas = misiones.filter(function (m) { return m.active && !espEsNormal_(m); }).map(function (m) {
    return { id: m.id, costo: (enMesa[m.id] || 0) * 1000 + (total[m.id] || 0) + rnd() };
  });
  if (!candidatas.length) return '';
  candidatas.sort(function (a, b) { return a.costo - b.costo; });
  return candidatas[0].id;
}

function espPrimerNombre_(n) { return String(n || '').trim().split(/\s+/)[0] || 'Agente'; }

// Estado de una foto. Las filas de la versión 1 traen '' (= ok) u 'oculta' (= privada).
function espEstadoNorm_(s) {
  s = String(s == null ? '' : s).trim();
  if (s === '') return 'ok';
  if (s === 'oculta') return 'privada';
  return ESP_ESTADOS.indexOf(s) >= 0 ? s : 'pendiente';
}

// ¿Una foto en ese estado suma puntos? instante: todo menos rechazada; aprobar: solo ok o privada.
function espCuenta_(estado, modo) {
  if (modo === 'aprobar') return estado === 'ok' || estado === 'privada';
  return estado !== 'rechazada';
}

function espPtsMision_(m) { return (parseInt(m.pts, 10) || 0) * (m.mult || 1); }

// Ranking calculado siempre desde el estado actual de las fotos.
// fotos: {agent, mission, status}; misiones: {id, pts, mult}; agentes: {id, name, alias, table, missions}.
function espRankingPuro_(fotos, misiones, agentes, cfg) {
  cfg = cfg || {};
  var modo = cfg.spyPointsMode === 'aprobar' ? 'aprobar' : 'instante';
  var bono = parseInt(cfg.spyBonus, 10) || 0;
  var porId = {}, asig = {}, por = {}, orden = [];
  misiones.forEach(function (m) { porId[m.id] = m; });
  agentes.forEach(function (a) { asig[a.id] = a; });
  function de(id, f) {
    if (!por[id]) { por[id] = { name: f ? f.name : '', table: f ? f.table : '', ms: {}, photos: 0, contadas: 0 }; orden.push(id); }
    return por[id];
  }
  agentes.forEach(function (a) { de(a.id); });
  fotos.forEach(function (f) {
    if (String(f.mission).charAt(0) === '_') return;
    var est = espEstadoNorm_(f.status);
    if (est === 'rechazada') return;
    var a = de(f.agent, f);
    var m = a.ms[f.mission] = a.ms[f.mission] || { cuenta: false, pendiente: false, pts: f.pts };
    a.photos++;
    if (espCuenta_(est, modo)) a.contadas++;
    if (est === 'pendiente') m.pendiente = true; else m.cuenta = true;
  });
  return orden.map(function (id) {
    var a = por[id], ag = asig[id], score = 0, pending = 0, done = 0;
    var propias = ag ? ag.missions : null;
    Object.keys(a.ms).forEach(function (mid) {
      var m = a.ms[mid], def = porId[mid];
      var pts = def ? espPtsMision_(def) : (parseInt(m.pts, 10) || 0);
      var normal = espEsNormal_(def);
      var valida = m.cuenta || (m.pendiente && espCuenta_('pendiente', modo));
      if (m.pendiente && !m.cuenta) pending += pts;
      if (valida) { score += pts; if (normal && (!propias || propias.indexOf(mid) >= 0)) done++; }
    });
    var total = 0;
    if (propias) propias.forEach(function (mid) { if (espEsNormal_(porId[mid])) total++; });
    var completo = total > 0 && done >= total;
    var nombre = ag ? ag.name : a.name;
    return { agent: id, alias: ag && ag.alias ? ag.alias : '', name: espPrimerNombre_(nombre), fullName: nombre || '',
      table: ag ? ag.table : a.table, score: score + (completo ? bono : 0), pending: pending, done: done, total: total,
      photos: a.photos, counted: a.contadas, complete: completo };
  }).sort(function (x, y) { return y.score - x.score || y.done - x.done; });
}

// Ranking que pueden ver todos (pantalla y celulares): solo quien ya tiene puntos o alguna foto que cuenta.
// En modo aprobar, una foto pendiente todavía no pone a nadie en el ranking público.
function espRankingPublico_(filas) {
  return (filas || []).filter(function (r) { return r.score > 0 || r.counted > 0; });
}
/* ---- Identidad del agente: alias y avatar ---- */
var ESP_ALIAS_A = ['Zorro', 'Halcón', 'Sombra', 'Búho', 'Lince', 'Cuervo', 'Pantera', 'Coyote', 'Lobo', 'Gato', 'Águila', 'Serpiente', 'Escorpión', 'Jaguar', 'Murciélago', 'Tigre', 'Cóndor', 'Víbora', 'Fantasma', 'Cobra', 'Mapache', 'Tejón', 'Colibrí', 'Venado', 'Leopardo', 'Mirlo'];
// Adjetivos invariables (iguales en masculino y femenino): combinan bien con cualquier sustantivo de ESP_ALIAS_A.
var ESP_ALIAS_B = ['Elegante', 'Veloz', 'Audaz', 'Sutil', 'Fugaz', 'Imperial', 'Brillante', 'Tenaz', 'Gris', 'Azul', 'Fiel', 'Letal', 'Feroz', 'Sagaz', 'Ágil', 'Valiente', 'Inteligente', 'Implacable', 'Leal', 'Hábil', 'Infalible', 'Incansable', 'Cómplice', 'Vigilante', 'Paciente', 'Genial', 'Indomable', 'Cordial'];
var ESP_EMBLEMAS = ['🦊', '🦉', '🐍', '🌹', '🎩', '🕶️', '🐺', '🦅', '🐈‍⬛', '🕵️', '🗝️', '🃏', '🎲', '🌙', '⭐', '🐆'];
var ESP_AVATAR_A = { h: ['fedora', 'boina', 'ninguno'], g: ['oscuros', 'lupa', 'antifaz'], x: ['bigote', 'mono', 'audifono'], c: ['#7a5c3a', '#2a2e38', '#5a6b8a', '#8a3a3a'] };
var ESP_AVATAR_ESTADOS = ['pendiente', 'ok', 'rechazada'];

// Sin acentos, en minúsculas y sin espacios de más (para comparar alias)
function espAliasClave_(t) {
  var s = String(t || '').toLowerCase();
  if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return s.replace(/\s+/g, ' ').trim();
}

// ¿El carácter (código UTF-16) puede ir junto a un ZWJ dentro de un emoji compuesto?
function espEmojiVecino_(c) { return (c >= 0xD800 && c <= 0xDFFF) || c === 0xFE0F || (c >= 0x2000 && c <= 0x2BFF); }

// Alias libre: quita controles, invisibles (ancho cero, marcas de dirección) y espacios de más, recorta a 28;
// null si queda muy corto. El ZWJ (U+200D) solo se queda entre dos emojis (🐈‍⬛). Si ya lo usa otro agente, agrega " 2", " 3"…
function espAliasLimpio_(txt, usados) {
  var base = String(txt == null ? '' : txt).replace(/[\t\n\r]+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/[​‌‎‏‪-‮⁦-⁩﻿]/g, '')
    .replace(/‍/g, function (m, i, s) { return espEmojiVecino_(s.charCodeAt(i - 1)) && espEmojiVecino_(s.charCodeAt(i + 1)) ? m : ''; })
    .replace(/\s+/g, ' ').trim();
  if (base.length > 28) base = base.slice(0, 28).replace(/[\ud800-\udbff]$/, '').trim();
  if (base.length < 2) return null;
  var tomados = {};
  (usados || []).forEach(function (u) { tomados[espAliasClave_(u)] = true; });
  var cand = base, n = 1;
  while (tomados[espAliasClave_(cand)]) {
    n++;
    var suf = ' ' + n;
    cand = base.slice(0, 28 - suf.length).replace(/[\ud800-\udbff]$/, '').trim() + suf;
  }
  return cand;
}

// Alias sugerido: "Zorro Plateado". rnd() devuelve un número en [0, 1) (se inyecta para probar).
function espAliasAzar_(usados, rnd) {
  var tomados = {};
  (usados || []).forEach(function (u) { tomados[espAliasClave_(u)] = true; });
  var libres = [], todas = [];
  ESP_ALIAS_A.forEach(function (a) {
    ESP_ALIAS_B.forEach(function (b) {
      var c = a + ' ' + b;
      todas.push(c);
      if (!tomados[espAliasClave_(c)]) libres.push(c);
    });
  });
  var pick = function (l) { return l[Math.min(l.length - 1, Math.floor(rnd() * l.length))]; };
  if (libres.length) return pick(libres);
  var base = pick(todas), n = 2;
  while (tomados[espAliasClave_(base + ' ' + n)]) n++;
  return base + ' ' + n;
}

function espEnLista_(v, lista) { return lista.indexOf(v) >= 0; }

// Avatar válido o null. Estilos: a = armado (sombrero, lentes, extra, color), b = selfie con sombrero y lentes, c = emblema.
function espAvatarLimpio_(o) {
  if (!o || typeof o !== 'object') return null;
  var A = ESP_AVATAR_A;
  if (o.s === 'a') {
    if (!espEnLista_(o.h, A.h) || !espEnLista_(o.g, A.g) || !espEnLista_(o.x, A.x) || !espEnLista_(o.c, A.c)) return null;
    return { s: 'a', h: o.h, g: o.g, x: o.x, c: o.c };
  }
  if (o.s === 'b') {
    var f = String(o.f || '');
    if (!f || f.length > 200 || !espEnLista_(o.st, ESP_AVATAR_ESTADOS) || !espEnLista_(o.h, A.h) || !espEnLista_(o.g, A.g)) return null;
    return { s: 'b', f: f, st: o.st, h: o.h, g: o.g };
  }
  if (o.s === 'c') {
    if (!espEnLista_(o.e, ESP_EMBLEMAS)) return null;
    return { s: 'c', e: o.e };
  }
  return null;
}
/* ---- Feed público de la pantalla ---- */
var ESP_ALIAS_SECRETO = 'Agente secreto';

// Lo que la pantalla puede mostrar: solo fotos aprobadas (no selfies), con alias y nunca el nombre real.
// fotos: {id, ts, file, agent, mission, missionText, status}; agentes: {id, alias, table, avatar, missions}.
// urlDe(archivo): dirección de la selfie aprobada; el avatar público lleva url y nunca el id del archivo (f).
function espFeedPuro_(fotos, agentes, misiones, cfg, urlDe) {
  cfg = cfg || {};
  var revelar = /^(si|sí|true|1)$/i.test(String(cfg.spyReveal || '').trim());
  var nombres = /^(si|sí|true|1)$/i.test(String(cfg.spyShowNames || '').trim());
  var ranking = /^(si|sí|true|1)$/i.test(String(cfg.spyShowRanking || '').trim());
  var porAg = {}, porMis = {}, selfie = {};
  agentes.forEach(function (a) { porAg[a.id] = a; });
  misiones.forEach(function (m) { porMis[m.id] = m; });
  fotos.forEach(function (f) {
    if (f.mission === '_avatar' && f.file) selfie[f.agent + '|' + f.file] = espEstadoNorm_(f.status);
  });
  // Avatar público: la selfie solo se muestra si ya fue aprobada; si no, el emblema genérico.
  function avatarPublico(a) {
    var v = a ? espAvatarLimpio_(a.avatar) : null;
    if (!v) return { s: 'c', e: '\uD83D\uDD75\uFE0F' };
    if (v.s !== 'b') return v;
    var est = selfie[a.id + '|' + v.f] || v.st;
    if (est !== 'ok') return { s: 'c', e: '\uD83D\uDD75\uFE0F' };
    return { s: 'b', url: urlDe ? String(urlDe(v.f) || '') : '', h: v.h, g: v.g };
  }
  function aliasDe(a) { return a && a.alias ? a.alias : ESP_ALIAS_SECRETO; }
  var visibles = fotos.filter(function (f) {
    return f.mission !== '_avatar' && espEstadoNorm_(f.status) === 'ok';
  }).slice(-80).reverse();
  var out = {
    photos: visibles.map(function (f) {
      var a = porAg[f.agent], def = porMis[f.mission];
      return { id: f.id, ts: f.ts, file: f.file || '', alias: aliasDe(a), avatar: avatarPublico(a),
        table: nombres && a ? String(a.table || '') : '', legendary: !espEsNormal_(def),
        mission: revelar ? String(def ? def.text : (f.missionText || '')) : '' };
    }),
    stats: {
      agents: agentes.length,
      photos: fotos.filter(function (f) { return f.mission !== '_avatar' && espEstadoNorm_(f.status) !== 'rechazada'; }).length
    }
  };
  if (ranking || revelar) {
    out.ranking = espRankingPublico_(espRankingPuro_(fotos, misiones, agentes, cfg)).slice(0, 10)
      .map(function (r) {
        var a = porAg[r.agent];
        return { alias: aliasDe(a), avatar: avatarPublico(a), table: nombres && a ? String(a.table || '') : '',
          score: r.score, done: r.done, total: r.total };
      });
  }
  return out;
}

// Avatar que pueden ver otros: la selfie solo si ya fue aprobada; si no, el emblema genérico.
function espAvatarSoloAprobado_(av) {
  var v = espAvatarLimpio_(av);
  if (!v || (v.s === 'b' && v.st !== 'ok')) return { s: 'c', e: '🕵️' };
  return v;
}

// Ranking que ve el invitado en su celular: alias y avatar público, nunca el nombre real.
// filas: salida de espRankingPuro_; agentes: {id, alias, table, avatar}; la mesa solo si spyShowNames.
// urlDe(archivo): dirección de la selfie aprobada (el avatar no lleva el id del archivo).
function espRankingInvitado_(filas, agentes, yoId, cfg, urlDe) {
  cfg = cfg || {};
  var mesas = /^(si|sí|true|1)$/i.test(String(cfg.spyShowNames || '').trim());
  var porAg = {};
  (agentes || []).forEach(function (a) { porAg[a.id] = a; });
  return (filas || []).map(function (r) {
    var a = porAg[r.agent];
    var av = espAvatarSoloAprobado_(a ? a.avatar : null);
    if (av.s === 'b') av = { s: 'b', st: 'ok', url: urlDe ? String(urlDe(av.f) || '') : '', h: av.h, g: av.g };
    return { alias: a && a.alias ? a.alias : ESP_ALIAS_SECRETO, avatar: av,
      table: mesas && a ? String(a.table || '') : '', score: r.score, done: r.done, total: r.total, me: r.agent === yoId };
  });
}
/* ---- Teniente: acceso, decisiones y cola de fotos ---- */

// Quién decide y con qué clave. La clave de teniente (lkey) solo sirve si los novios ya la crearon;
// la clave de los novios (key = adminPin) siempre abre. Una clave vacía nunca es válida.
function espAccesoTeniente_(cfg, p) {
  cfg = cfg || {}; p = p || {};
  var clave = String(cfg.spyTenienteKey == null ? '' : cfg.spyTenienteKey);
  var pin = String(cfg.adminPin == null ? '' : cfg.adminPin);
  if (pin && String(p.key == null ? '' : p.key) === pin) return { ok: true, quien: 'novios' };
  if (clave && String(p.lkey == null ? '' : p.lkey) === clave) return { ok: true, quien: 'teniente' };
  if (!clave) return { ok: false, error: 'Los novios aún no crean la clave de teniente' };
  return { ok: false, error: 'Clave incorrecta' };
}

// Estado válido para decidir ('oculta' de la versión 1 = privada) o '' si no lo es.
function espEstadoDecision_(s) {
  s = String(s == null ? '' : s).trim();
  if (s === 'oculta') s = 'privada';
  return ESP_ESTADOS.indexOf(s) >= 0 ? s : '';
}

// Copia de las fotos con ese estado en la foto indicada. Estado inválido o id inexistente: sin cambios.
function espDecidirPuro_(fotos, id, status) {
  var est = espEstadoDecision_(status);
  return fotos.map(function (f) {
    if (!est || f.id !== id) return f;
    var c = {};
    Object.keys(f).forEach(function (k) { c[k] = f[k]; });
    c.status = est;
    return c;
  });
}

// Estado de una selfie decidida, visto desde el avatar: ok y pendiente se quedan; privada se trata como rechazada.
function espAvatarEstadoDe_(status) {
  var est = espEstadoDecision_(status);
  return est === 'ok' || est === 'pendiente' ? est : 'rechazada';
}

// Avatar con el estado nuevo si es la selfie indicada (f = archivo); si no, null (nada que actualizar).
function espAvatarConEstado_(avatar, ref, status) {
  if (!avatar || avatar.s !== 'b' || !ref || avatar.f !== ref) return null;
  var c = {};
  Object.keys(avatar).forEach(function (k) { c[k] = avatar[k]; });
  c.st = espAvatarEstadoDe_(status);
  return c;
}

// ¿Es esta fila la selfie del avatar actual del agente? Las selfies anteriores (retomadas o de antes de
// cambiar a otro estilo) ya no se revisan ni cuentan como pendientes.
function espSelfieVigente_(f, ag) {
  var av = ag && ag.avatar;
  return !!(f && f.file && av && av.s === 'b' && av.f === f.file);
}

// Pendientes que ve el panel: fotos de misión pendientes y solo la selfie vigente de cada agente.
function espPendientesPanel_(fotos, agentes) {
  var porAg = {};
  (agentes || []).forEach(function (a) { porAg[a.id] = a; });
  return (fotos || []).filter(function (f) {
    return espEstadoNorm_(f.status) === 'pendiente' && (f.mission !== '_avatar' || espSelfieVigente_(f, porAg[f.agent]));
  }).length;
}

// Cola del teniente: fotos pendientes (la más vieja primero; incluye la selfie vigente) y cuentas de las fotos de misión.
// Nunca lleva nombre, celular ni id del agente (el de un walk-in lleva su nombre). Cada foto lleva file; el servidor lo cambia por url y thumb.
function espColaPura_(fotos, agentes, misiones) {
  var porAg = {}, porMis = {};
  agentes.forEach(function (a) { porAg[a.id] = a; });
  misiones.forEach(function (m) { porMis[m.id] = m; });
  var counts = { pendiente: 0, ok: 0, privada: 0, rechazada: 0 };
  var pend = [];
  fotos.forEach(function (f, i) {
    var est = espEstadoNorm_(f.status), selfie = f.mission === '_avatar';
    if (!selfie) counts[est]++;
    if (est !== 'pendiente') return;
    var a = porAg[f.agent], def = porMis[f.mission];
    if (selfie && !espSelfieVigente_(f, a)) return;
    pend.push({ i: i, v: { id: f.id, ts: f.ts, file: f.file || '', alias: a && a.alias ? a.alias : ESP_ALIAS_SECRETO,
      table: String((a ? a.table : f.table) || ''), missionText: String(def ? def.text : (f.missionText || '')),
      legendary: !selfie && !espEsNormal_(def), mult: selfie || !def ? 1 : (def.mult || 1), kind: selfie ? 'avatar' : 'mision' } });
  });
  pend.sort(function (x, y) { return x.v.ts < y.v.ts ? -1 : x.v.ts > y.v.ts ? 1 : x.i - y.i; });
  return { pending: pend.map(function (x) { return x.v; }), counts: counts };
}

/* ---- Imágenes que se suben (pruebas, selfies y fotos de la intro) ---- */
var ESP_IMAGEN_MAX = 8 * 1024 * 1024; // tope del texto base64 (unos 6 MB de imagen)

// Imagen subida como data URL: solo JPG, PNG o WebP y no más grande que el tope.
// Devuelve {ok, mime, ext, b64} o {ok: false, grande: true|false}.
function espImagenDe_(dataUrl) {
  var s = String(dataUrl == null ? '' : dataUrl);
  var m = /^data:image\/(jpeg|png|webp);base64,/.exec(s.slice(0, 32));
  if (!m) return { ok: false, grande: false };
  var b64 = s.slice(m[0].length);
  if (b64.length > ESP_IMAGEN_MAX) return { ok: false, grande: true };
  if (!b64 || /[^A-Za-z0-9+\/=]/.test(b64)) return { ok: false, grande: false };
  return { ok: true, mime: 'image/' + m[1], ext: m[1] === 'jpeg' ? 'jpg' : m[1], b64: b64 };
}

/* ---- Panel: fotos de la intro y ajustes ---- */

// Ids de Drive de las fotos de la intro (texto separado por comas) como lista limpia y sin repetir.
function espIntroLista_(csv) {
  var vistos = {}, out = [];
  String(csv == null ? '' : csv).split(',').forEach(function (t) {
    t = t.trim();
    if (/^[A-Za-z0-9_-]+$/.test(t) && !vistos[t]) { vistos[t] = true; out.push(t); }
  });
  return out;
}

function espIntroUrls_(csv, ancho) {
  return espIntroLista_(csv).map(function (id) { return 'https://lh3.googleusercontent.com/d/' + id + '=w' + (ancho || 1600); });
}

function espIntroAgregar_(csv, id, max) {
  var l = espIntroLista_(csv), n = espIntroLista_(id)[0];
  if (n && l.indexOf(n) < 0 && l.length < (max || 12)) l.push(n);
  return l.join(',');
}

function espIntroQuitar_(csv, id) {
  return espIntroLista_(csv).filter(function (x) { return x !== String(id == null ? '' : id).trim(); }).join(',');
}

// Ajustes del panel ya validados: lo que no sirve se descarta (el ajuste anterior se queda). No modifica el original.
function espConfigLimpia_(c) {
  var out = {};
  Object.keys(c || {}).forEach(function (k) { out[k] = c[k]; });
  if (out.hasOwnProperty('spyLegendRate')) {
    var t = String(out.spyLegendRate == null ? '' : out.spyLegendRate).trim(), n = parseFloat(t);
    if (t === '' || isNaN(n)) delete out.spyLegendRate; else out.spyLegendRate = String(Math.max(0, Math.min(1, n)));
  }
  if (out.hasOwnProperty('spyPointsMode') && out.spyPointsMode !== 'instante' && out.spyPointsMode !== 'aprobar') delete out.spyPointsMode;
  if (out.hasOwnProperty('spyTenienteKey')) out.spyTenienteKey = String(out.spyTenienteKey == null ? '' : out.spyTenienteKey).trim();
  if (out.hasOwnProperty('spyIntroPhotos')) out.spyIntroPhotos = espIntroLista_(out.spyIntroPhotos).join(',');
  return out;
}

// Mensaje para una imagen que no pasó espImagenDe_; que = 'foto' o 'selfie'.
function espErrorImagen_(img, que) {
  var cosa = que === 'selfie' ? 'La selfie' : 'La foto';
  if (img && img.grande) return cosa + ' es demasiado grande. Prueba con otra.';
  return cosa + ' no es válida. Usa una foto JPG, PNG o WebP.';
}
/* === FIN REGLAS PURAS === */

// Ranking de la hoja: solo agentes con alguna foto, con los ajustes del juego.
function espRanking_(fotos, misiones, agentes, cfg) {
  return espRankingPuro_(fotos, misiones, agentes, cfg || espConfig_()).filter(function (r) { return r.photos > 0; });
}

function espEstado_(ag, cfg) {
  cfg = cfg || espConfig_();
  var misiones = espMisiones_();
  var porId = {};
  misiones.forEach(function (m) { porId[m.id] = m; });
  var fotos = espFotos_();
  var mias = fotos.filter(function (f) { return f.agent === ag.id; });
  var agentes = espAgentes_();
  var ranking = espRanking_(fotos, misiones, agentes, cfg);
  var yo = ranking.filter(function (r) { return r.agent === ag.id; })[0];
  var res = {
    ok: true, config: cfg,
    agent: { id: ag.id, token: ag.token, name: ag.name, table: ag.table, alias: ag.alias || '', avatar: ag.avatar || null, needsProfile: !ag.alias, score: yo ? yo.score : 0, pending: yo ? yo.pending : 0, place: yo ? ranking.indexOf(yo) + 1 : 0, agents: ranking.length },
    missions: ag.missions.map(function (id) {
      var m = porId[id] || { id: id, cat: '', text: '(misión retirada)', pts: 0, mult: 1, when: '' };
      var fs = mias.filter(function (f) { return f.mission === id; });
      return { id: id, cat: m.cat, text: m.text, pts: espPtsMision_(m), mult: m.mult || 1, when: m.when || '',
        photos: fs.map(function (f) { return { id: f.id, url: espUrl_(f.file, 600), status: espEstadoNorm_(f.status) }; }),
        done: fs.some(function (f) { return espEstadoNorm_(f.status) !== 'rechazada'; }) };
    })
  };
  if (!ag.alias) res.agent.suggestedAlias = espAliasAzar_(espAliasesDe_(agentes, ag.id), Math.random);
  if (espSi_(cfg.spyShowRanking) || espSi_(cfg.spyReveal)) {
    res.ranking = espRankingInvitado_(espRankingPublico_(ranking).slice(0, 10), agentes, ag.id, cfg, espUrlAvatar_);
  }
  return res;
}

function espYo_(p) {
  var ag = espAgenteValido_(p);
  if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
  ag = espConLegendaria_(ag) || ag;
  return espEstado_(ag);
}

// Con la probabilidad de legendaria al 100 %, a quien entró antes sin legendaria se le agrega una.
// Solo escribe si de verdad le falta (una vez por agente).
function espConLegendaria_(ag) {
  var tasa = parseFloat(espConfig_().spyLegendRate);
  if (!(tasa >= 1)) return null;
  if (!espLegendariaFaltante_(ag, espAgentes_(), espMisiones_(), Math.random)) return null;
  var r = espBloqueo_(function () {
    var agentes = espAgentes_();
    var yo = agentes.filter(function (a) { return a.id === ag.id; })[0];
    if (!yo) return { ok: false };
    var id = espLegendariaFaltante_(yo, agentes, espMisiones_(), Math.random);
    if (!id) return { ok: true, ag: yo };
    yo.missions = yo.missions.concat([id]);
    espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(yo.row, 4).setNumberFormat('@').setValue(yo.missions.join(','));
    return { ok: true, ag: yo };
  });
  return r && r.ok ? r.ag : null;
}

function espUrl_(fileId, w) { return fileId ? 'https://lh3.googleusercontent.com/d/' + fileId + '=w' + (w || 1600) : ''; }
function espUrlAvatar_(fileId) { return espUrl_(fileId, 200); }

// Guarda una imagen ya validada (espImagenDe_) en la carpeta de Drive con enlace para quien lo tenga; devuelve el ID del archivo.
function espGuardarArchivo_(img, nombre, descripcion) {
  if (!img || !img.ok) return '';
  var blob = Utilities.newBlob(Utilities.base64Decode(img.b64), img.mime, String(nombre).replace(/[\\\/:*?"<>|#]+/g, '_'));
  var archivo = espCarpeta_().createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  if (descripcion) archivo.setDescription(descripcion);
  return archivo.getId();
}

function espSubir_(p) {
  var cfg = espConfig_();
  if (!espSi_(cfg.spyOpen)) return { ok: false, error: 'El cuartel general ya cerró la entrega de pruebas.' };
  var ag = espAgenteValido_(p);
  if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
  if (ag.missions.indexOf(p.mission) < 0) return { ok: false, error: 'Esa misión no es tuya' };
  var m = espMisiones_().filter(function (x) { return x.id === p.mission; })[0] || { text: '', pts: 0 };
  var img = espImagenDe_(p.data);
  if (!img.ok) return { ok: false, error: espErrorImagen_(img, 'foto') };
  var nombre = espPrimerNombre_(ag.name) + ' - ' + (ag.table || 'sin mesa') + ' - ' + p.mission + ' - ' +
    Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HHmmss') + '.' + img.ext;
  var fileId = espGuardarArchivo_(img, nombre, 'Misión: ' + m.text);
  var r = espBloqueo_(function () {
    var sh = espHoja_(ESP_FOTOS, ESP_COL_FOTOS);
    sh.appendRow([nuevoId_(), new Date().toISOString(), ag.id, ag.name, ag.table, p.mission, m.text, m.pts, fileId, 'pendiente', '']);
    sh.getRange(sh.getLastRow(), 1, 1, ESP_COL_FOTOS.length).setNumberFormat('@');
    espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 7).setValue(new Date().toISOString());
    return { ok: true };
  });
  return r && r.ok ? espEstado_(ag, cfg) : r;
}

/* ------------------------------------------------------------------ */
/*  Invitado: alias y avatar                                            */
/* ------------------------------------------------------------------ */

// Alias de todos los agentes menos el indicado
function espAliasesDe_(agentes, exceptoId) {
  return agentes.filter(function (a) { return a.id !== exceptoId && a.alias; }).map(function (a) { return a.alias; });
}

function espAliasSugerir_(p) {
  var ag = espAgenteValido_(p);
  if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
  return { ok: true, alias: espAliasAzar_(espAliasesDe_(espAgentes_(), ag.id), Math.random) };
}

function espPerfil_(p) {
  var r = espBloqueo_(function () {
    var ag = espAgenteValido_(p);
    if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
    var alias = espAliasLimpio_(p.alias, espAliasesDe_(espAgentes_(), ag.id));
    if (!alias) return { ok: false, error: 'Escribe un alias de al menos 2 letras.' };
    var avatar = espAvatarLimpio_(p.avatar);
    if (!avatar) return { ok: false, error: 'Ese avatar no es válido.' };
    if (avatar.s === 'b') {
      // La selfie solo se puede referenciar si es la de este agente (ya subida con spy_profile_selfie)
      var propia = ag.avatar && ag.avatar.s === 'b' && ag.avatar.f === avatar.f;
      if (!propia) return { ok: false, error: 'Primero toma tu selfie.' };
      avatar.st = ag.avatar.st;
    }
    var sh = espHoja_(ESP_AGENTES, ESP_COL_AGENTES);
    sh.getRange(ag.row, 8, 1, 2).setNumberFormat('@').setValues([[alias, JSON.stringify(avatar)]]);
    ag.alias = alias; ag.avatar = avatar;
    return { ok: true, ag: ag };
  });
  return r && r.ok ? espEstado_(r.ag) : r;
}

function espPerfilSelfie_(p) {
  var ag = espAgenteValido_(p);
  if (!ag) return { ok: false, error: 'sesion', message: 'Vuelve a identificarte' };
  var img = espImagenDe_(p.data);
  if (!img.ok) return { ok: false, error: espErrorImagen_(img, 'selfie') };
  var h = espEnLista_(p.h, ESP_AVATAR_A.h) ? p.h : 'fedora';
  var g = espEnLista_(p.g, ESP_AVATAR_A.g) ? p.g : 'oscuros';
  var nombre = 'Selfie - ' + espPrimerNombre_(ag.name) + ' - ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HHmmss') + '.' + img.ext;
  var fileId = espGuardarArchivo_(img, nombre, 'Selfie de avatar');
  if (!fileId) return { ok: false, error: espErrorImagen_({ ok: false }, 'selfie') };
  var avatar = { s: 'b', f: fileId, st: 'pendiente', h: h, g: g };
  var r = espBloqueo_(function () {
    var sh = espHoja_(ESP_FOTOS, ESP_COL_FOTOS);
    sh.appendRow([nuevoId_(), new Date().toISOString(), ag.id, ag.name, ag.table, '_avatar', 'Selfie de avatar', 0, fileId, 'pendiente', '']);
    sh.getRange(sh.getLastRow(), 1, 1, ESP_COL_FOTOS.length).setNumberFormat('@');
    espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 9).setNumberFormat('@').setValue(JSON.stringify(avatar));
    return { ok: true };
  });
  if (!r || !r.ok) return r;
  ag.avatar = avatar;
  return espEstado_(ag);
}

/* ------------------------------------------------------------------ */
/*  Pantalla (proyector): fotos en vivo                                 */
/* ------------------------------------------------------------------ */

// La pantalla pregunta cada 15 s: la respuesta se guarda 10 s y se olvida en cuanto alguien escribe (espBloqueo_).
var ESP_CACHE_FEED = 'espia-feed';
function espFeedOlvidar_() {
  try { CacheService.getScriptCache().remove(ESP_CACHE_FEED); } catch (e) { /* sin caché: no pasa nada */ }
}

function espFeed_(p) {
  var cache = null;
  try { cache = CacheService.getScriptCache(); var guardado = cache.get(ESP_CACHE_FEED); if (guardado) return JSON.parse(guardado); } catch (e) {}
  var cfg = espConfig_();
  var out = espFeedPuro_(espFotos_(), espAgentes_(), espMisiones_(), cfg, espUrlAvatar_);
  out.photos.forEach(function (f) {
    f.url = espUrl_(f.file, 1600); f.thumb = espUrl_(f.file, 400);
    delete f.file;
  });
  out.ok = true; out.config = cfg; out.reveal = espSi_(cfg.spyReveal); out.total = out.photos.length;
  out.intro = { photos: out.config.spyIntroPhotos, at: cfg.spyIntroAt || '' };
  try { var texto = JSON.stringify(out); if (cache && texto.length < 90000) cache.put(ESP_CACHE_FEED, texto, 10); } catch (e) {}
  return out;
}

/* ------------------------------------------------------------------ */
/*  Panel de los novios                                                 */
/* ------------------------------------------------------------------ */

function espAdminTodo_() {
  var cfg = espConfig_(true);
  var misiones = espMisiones_(), agentes = espAgentes_(), fotos = espFotos_();
  var ranking = espRanking_(fotos, misiones, agentes, cfg);
  var porAgente = {};
  ranking.forEach(function (r) { porAgente[r.agent] = r; });
  return {
    ok: true, config: cfg, folderUrl: espCarpetaUrl_(), missions: misiones, suggested: espEjemplosMisiones_(),
    intro: espIntroLista_(cfg.spyIntroPhotos).map(function (id) { return { id: id, url: espUrl_(id, 400) }; }),
    pending: espPendientesPanel_(fotos, agentes),
    agents: agentes.map(function (a) {
      var r = porAgente[a.id] || {};
      return { id: a.id, name: a.name, alias: a.alias || '', avatar: a.avatar || null, table: a.table, missions: a.missions, created: a.created, seen: a.seen, score: r.score || 0, done: r.done || 0, photos: r.photos || 0 };
    }),
    photos: fotos.slice().reverse().map(function (f) {
      return { id: f.id, ts: f.ts, agent: f.agent, name: f.name, table: f.table, mission: f.mission, missionText: f.missionText, pts: f.pts,
        status: espEstadoNorm_(f.status), decided: f.decided, file: f.file, thumb: espUrl_(f.file, 500), url: espUrl_(f.file, 2000), drive: f.file ? 'https://drive.google.com/file/d/' + f.file + '/view' : '' };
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
    return [id, String(m.cat || 'Otra').trim(), String(m.text).trim(), parseInt(m.pts, 10) || 10, m.active === false || m.active === 'no' ? 'no' : 'si', espMultNorm_(m.mult), String(m.when || '').trim().slice(0, 80)];
  });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, ESP_COL_MISIONES.length).clearContent();
  if (filas.length) {
    var r = sh.getRange(2, 1, filas.length, ESP_COL_MISIONES.length);
    r.setNumberFormat('@');
    r.setValues(filas.map(function (f) { return f.map(String); }));
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/*  Teniente                                                            */
/* ------------------------------------------------------------------ */

// Aplica una decisión a una o varias fotos (teniente o novios). Escribe estado y "quien ISO" en Decidió.
// Si es la selfie vigente de un agente, también actualiza el estado de su avatar (privada cuenta como rechazada).
// Se llama dentro de espBloqueo_.
function espDecidir_(ids, estado, quien) {
  var est = espEstadoDecision_(estado);
  if (!est) return { ok: false, error: 'Estado no válido' };
  var quiero = {};
  ids.forEach(function (id) { quiero[id] = true; });
  var fotos = espFotos_();
  var despues = ids.reduce(function (acc, id) { return espDecidirPuro_(acc, id, est); }, fotos);
  var sh = espHoja_(ESP_FOTOS, ESP_COL_FOTOS);
  var agentes = espAgentes_();
  var ahora = quien + ' ' + new Date().toISOString();
  despues.forEach(function (f) {
    if (!quiero[f.id]) return;
    sh.getRange(f.row, 10, 1, 2).setValues([[f.status, ahora]]);
    if (f.mission !== '_avatar') return;
    var ag = agentes.filter(function (a) { return a.id === f.agent; })[0];
    var nuevo = ag ? espAvatarConEstado_(ag.avatar, f.file, f.status) : null;
    if (nuevo) { espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 9).setNumberFormat('@').setValue(JSON.stringify(nuevo)); ag.avatar = nuevo; }
  });
  return { ok: true };
}

// Cola para el teniente: sin nombres, celulares ni ids de agente, con las fotos ya como direcciones.
function espCola_() {
  var c = espColaPura_(espFotos_(), espAgentes_(), espMisiones_());
  c.pending.forEach(function (f) { f.url = espUrl_(f.file, 1600); f.thumb = espUrl_(f.file, 400); delete f.file; });
  c.ok = true;
  return c;
}

function espTeniente_(p) {
  var acc = espAccesoTeniente_(espCfgAcceso_(), p);
  if (!acc.ok) return { ok: false, error: acc.error };
  var r;
  switch (p.action) {
    case 'spy_lt_login':
      var cfg = espConfig_();
      return { ok: true, config: { spyTitle: cfg.spyTitle, spyPointsMode: cfg.spyPointsMode } };
    case 'spy_lt_queue': return espCola_();
    case 'spy_lt_decide':
      r = espBloqueo_(function () { return espDecidir_([p.id], p.status, acc.quien); });
      return r && r.ok ? espCola_() : r;
    case 'spy_lt_alias':
      // Llega el id de la foto (la cola no lleva ids de agente); el agente se busca aquí.
      r = espBloqueo_(function () {
        var foto = espFotos_().filter(function (f) { return f.id === p.id; })[0];
        var agentes = espAgentes_();
        var ag = foto ? agentes.filter(function (a) { return a.id === foto.agent; })[0] : null;
        if (!ag) return { ok: false, error: 'Agente no encontrado' };
        var alias = espAliasAzar_(espAliasesDe_(agentes, ag.id), Math.random);
        espHoja_(ESP_AGENTES, ESP_COL_AGENTES).getRange(ag.row, 8).setNumberFormat('@').setValue(alias);
        return { ok: true, alias: alias };
      });
      if (!r || !r.ok) return r;
      var c = espCola_();
      c.alias = r.alias;
      return c;
  }
  return { ok: false, error: 'Acción desconocida' };
}

function espGuardarConfig_(c) {
  c = espConfigLimpia_(c);
  var limpio = {};
  Object.keys(c).forEach(function (k) { if (k !== 'spyTenienteKey' && ESP_CONFIG_INICIAL.hasOwnProperty(k)) limpio[k] = c[k]; });
  // La clave de teniente va a las propiedades del script; si quedó una en la hoja de antes, se vacía (y se conserva si no había otra).
  var viejo = String(leerConfig_().spyTenienteKey || '');
  if (c.hasOwnProperty('spyTenienteKey')) PropertiesService.getScriptProperties().setProperty(ESP_PROP_TENIENTE, String(c.spyTenienteKey == null ? '' : c.spyTenienteKey).trim());
  else if (viejo && !espClaveTeniente_()) PropertiesService.getScriptProperties().setProperty(ESP_PROP_TENIENTE, viejo);
  if (viejo) limpio.spyTenienteKey = '';
  guardarConfig_(limpio);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/*  Intro: fotos de los novios y disparador de la pantalla              */
/* ------------------------------------------------------------------ */

var ESP_INTRO_MAX = 12;

// La foto va a Drive fuera del bloqueo; adentro solo se vuelve a revisar el tope y se guarda la lista.
function espIntroSubir_(data) {
  var lleno = { ok: false, error: 'Ya hay ' + ESP_INTRO_MAX + ' fotos en la intro. Quita alguna para subir otra.' };
  if (espIntroLista_(espLeerConfig_().spyIntroPhotos).length >= ESP_INTRO_MAX) return lleno;
  var img = espImagenDe_(data);
  if (!img.ok) return { ok: false, error: espErrorImagen_(img, 'foto') };
  var id = espGuardarArchivo_(img, 'intro-' + new Date().getTime() + '.' + img.ext, 'Foto de la intro del juego');
  if (!id) return { ok: false, error: espErrorImagen_({ ok: false }, 'foto') };
  var r = espBloqueo_(function () {
    var actuales = espIntroLista_(leerConfig_().spyIntroPhotos);
    if (actuales.length >= ESP_INTRO_MAX) return lleno;
    guardarConfig_({ spyIntroPhotos: espIntroAgregar_(actuales.join(','), id, ESP_INTRO_MAX) });
    return { ok: true };
  });
  if (!r || !r.ok) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} }
  return r;
}

function espIntroQuitarFoto_(fileId) {
  var r = espBloqueo_(function () {
    var actuales = espIntroLista_(leerConfig_().spyIntroPhotos);
    if (actuales.indexOf(String(fileId || '')) < 0) return { ok: false, error: 'Esa foto ya no está en la intro.' };
    guardarConfig_({ spyIntroPhotos: espIntroQuitar_(actuales.join(','), fileId) });
    return { ok: true };
  });
  if (r && r.ok) { try { DriveApp.getFileById(String(fileId)).setTrashed(true); } catch (e) { /* ya no estaba: no pasa nada */ } }
  return r;
}

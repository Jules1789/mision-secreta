/* Pruebas de misiones v2: legendarias, "cuándo", lista sugerida y reparto (Espia.gs, sección REGLAS PURAS). */
const rndFijo = (seq) => { let i = 0; return () => seq[i++ % seq.length]; };
const norm = (id, cat) => ({ id, cat, active: true, mult: 1 });

test('normales mezclan categorías y no repiten en mesa', R => {
  const ms = [norm('m1', 'A'), norm('m2', 'B'), norm('m3', 'A'), norm('m4', 'B'), norm('m5', 'C'), norm('m6', 'C')];
  const ags = [{ table: 'Mesa 1', missions: ['m1', 'm2'] }, { table: 'Mesa 1', missions: ['m1'] }];
  for (let k = 0; k < 20; k++) {
    const r = R.espAsignarPuro_(ags, ms, 'Mesa 1', 3, 0, Math.random);
    igual(r.length, 3);
    ok(r.indexOf('m1') < 0 && r.indexOf('m2') < 0, 'repite misión de la mesa: ' + r);
    igual(new Set(r.map(id => ms.find(m => m.id === id).cat)).size, 3);
  }
});
test('legendaria solo si rnd < tasa', R => {
  const ms = [norm('n1', 'A'), norm('n2', 'B'), { id: 'L1', cat: 'Legendaria', active: true, mult: 3 }];
  igual(R.espAsignarPuro_([], ms, 'M', 2, 0.3, rndFijo([0.9, 0.5, 0.5])).indexOf('L1'), -1);
  ok(R.espAsignarPuro_([], ms, 'M', 2, 0.3, rndFijo([0.1, 0.5, 0.5])).indexOf('L1') >= 0);
  igual(R.espAsignarPuro_([], ms, 'M', 2, 0, rndFijo([0])).indexOf('L1'), -1);
});
test('las legendarias no ocupan lugar de las normales', R => {
  const ms = [norm('n1', 'A'), norm('n2', 'B'), { id: 'L1', cat: 'Legendaria', active: true, mult: 2 }];
  const r = R.espAsignarPuro_([], ms, 'M', 2, 1, rndFijo([0.1]));
  igual(r.length, 3); ok(r.indexOf('n1') >= 0 && r.indexOf('n2') >= 0);
});
test('nunca más de una legendaria y nunca inactivas', R => {
  const ms = [norm('n1', 'A'), norm('n2', 'B'),
    { id: 'L1', cat: 'Legendaria', active: true, mult: 3 }, { id: 'L2', cat: 'Legendaria', active: true, mult: 2 },
    { id: 'L3', cat: 'Legendaria', active: true, mult: 2 }, { id: 'L4', cat: 'Legendaria', active: false, mult: 3 }];
  for (let k = 0; k < 30; k++) {
    const r = R.espAsignarPuro_([], ms, 'M', 2, 1, Math.random);
    igual(r.filter(id => id.charAt(0) === 'L').length, 1);
    igual(r.indexOf('L4'), -1);
  }
});
test('legendaria evita la que ya hay en la mesa', R => {
  const ms = [norm('n1', 'A'), { id: 'L1', cat: 'Legendaria', active: true, mult: 3 }, { id: 'L2', cat: 'Legendaria', active: true, mult: 3 }];
  for (let k = 0; k < 10; k++) {
    const r = R.espAsignarPuro_([{ table: 'M', missions: ['L1'] }], ms, 'M', 1, 1, Math.random);
    ok(r.indexOf('L2') >= 0 && r.indexOf('L1') < 0, String(r));
  }
});
test('legendaria prefiere la menos repartida', R => {
  const ms = [{ id: 'L1', cat: 'Legendaria', active: true, mult: 3 }, { id: 'L2', cat: 'Legendaria', active: true, mult: 3 }];
  const r = R.espAsignarPuro_([{ table: 'X', missions: ['L1'] }, { table: 'Y', missions: ['L1'] }], ms, 'M', 0, 1, Math.random);
  igual(r, ['L2']);
});
test('misión de fila: v1 sin columnas nuevas y mult como texto', R => {
  const v1 = R.espMisionDeFila_(['m1', 'Emoción', 'Texto', '15', 'si']);
  igual(v1.mult, 1); igual(v1.when, ''); igual(v1.pts, 15); igual(v1.active, true);
  const v2 = R.espMisionDeFila_(['L1', 'Legendaria', 'Texto', '10', 'si', '3', 'en la pista']);
  igual(v2.mult, 3); igual(v2.when, 'en la pista'); igual(typeof v2.mult, 'number');
  igual(R.espMisionDeFila_(['x', 'a', 'b', '10', 'si', 'abc', '']).mult, 1);
  igual(R.espMisionDeFila_(['x', 'a', 'b', '10', 'si', '', '']).mult, 1);
});
test('multiplicador "1" como texto cuenta como misión normal', R => {
  const r = R.espRankingPuro_([{ agent: 'a', mission: 'm1', status: 'ok' }], [{ id: 'm1', pts: 10, mult: '1' }], [{ id: 'a', missions: ['m1'] }], { spyBonus: '20', spyPointsMode: 'instante' })[0];
  igual(r.total, 1); igual(r.done, 1); igual(r.score, 30);
});
test('lista sugerida v2', R => {
  const L = R.ESP_EJEMPLOS;
  const normales = L.filter(e => !(e[3] > 1)), legs = L.filter(e => e[3] > 1);
  ok(normales.length >= 30, 'normales: ' + normales.length);
  ['Pista', 'Los novios', 'Momentos clave', 'Chuscas', 'Cazar invitados'].forEach(c => ok(normales.filter(e => e[0] === c).length >= 6, 'categoría ' + c));
  igual(legs.length, 7); ok(legs.every(e => e[0] === 'Legendaria' && e[2] === 10));
  igual(legs.map(e => e[3]).sort().join(''), '2222333', 'multiplicadores');
  ok(L.every(e => !/ceremonia/i.test(e[1])), 'sin misiones de ceremonia');
  const cuando = {}; L.forEach(e => { if (e[4]) cuando[e[4]] = 1; });
  ['en la pista', '19:45', '21:00', 'después de la 1:00'].forEach(c => ok(cuando[c], 'falta cuándo ' + c));
  const ids = R.espEjemplosMisiones_().map(m => m.id); igual(new Set(ids).size, L.length);
});

test('legendaria faltante: se da una a quien no tiene', R => {
  const ms = [{ id: 'n1', cat: 'A', active: true, mult: 1 }, { id: 'L1', cat: 'Legendaria', active: true, mult: 3 }, { id: 'L2', cat: 'Legendaria', active: true, mult: 2 }, { id: 'L3', cat: 'Legendaria', active: false, mult: 2 }];
  const otros = [{ id: 'b', table: 'M1', missions: ['n1', 'L1'] }];
  igual(R.espLegendariaFaltante_({ id: 'a', table: 'M1', missions: ['n1'] }, otros, ms, () => 0.5), 'L2'); // evita la de su mesa
  igual(R.espLegendariaFaltante_({ id: 'a', table: 'M1', missions: ['n1', 'L2'] }, otros, ms, () => 0.5), ''); // ya tiene
  igual(R.espLegendariaFaltante_({ id: 'a', table: 'M1', missions: ['n1'] }, otros, ms.filter(m => m.mult == 1), () => 0.5), ''); // no hay legendarias
  igual(R.espLegendariaFaltante_({ id: 'a', table: 'M9', missions: ['n1'] }, [{ id: 'b', table: 'M1', missions: ['L1', 'L2'] }, { id: 'c', table: 'M2', missions: ['L1'] }], ms, () => 0.5), 'L2'); // la menos repartida
});
test('tasa 1: todo agente nuevo recibe legendaria', R => {
  const ms = [{ id: 'n1', cat: 'A', active: true, mult: 1 }, { id: 'n2', cat: 'B', active: true, mult: 1 }, { id: 'L1', cat: 'Legendaria', active: true, mult: 3 }];
  for (let i = 0; i < 20; i++) ok(R.espAsignarPuro_([], ms, 'M', 2, 1, Math.random).indexOf('L1') >= 0, 'sin legendaria con tasa 1');
});

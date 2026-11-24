/* Pruebas de las reglas de puntos (Espia.gs, sección REGLAS PURAS). */
test('estados v1 se normalizan', R => { igual(R.espEstadoNorm_(''), 'ok'); igual(R.espEstadoNorm_('oculta'), 'privada'); igual(R.espEstadoNorm_('x'), 'pendiente'); });
test('espCuenta_ según el modo', R => {
  igual(R.espCuenta_('pendiente', 'instante'), true); igual(R.espCuenta_('rechazada', 'instante'), false);
  igual(R.espCuenta_('pendiente', 'aprobar'), false); igual(R.espCuenta_('ok', 'aprobar'), true); igual(R.espCuenta_('privada', 'aprobar'), true);
});
test('espPtsMision_ multiplica', R => { igual(R.espPtsMision_({ pts: 10, mult: 3 }), 30); igual(R.espPtsMision_({ pts: 10 }), 10); });
test('ranking cuenta una vez por misión', R => {
  const r = R.espRankingPuro_([{agent:'a',mission:'m1',status:'ok'},{agent:'a',mission:'m1',status:'ok'}],
    [{id:'m1',pts:10,mult:1},{id:'m2',pts:10,mult:1}], [{id:'a',alias:'Zorro',missions:['m1','m2']}], {spyBonus:'20',spyPointsMode:'instante'});
  igual(r[0].score, 10); igual(r[0].done, 1); igual(r[0].total, 2); igual(r[0].alias, 'Zorro'); });
test('legendaria vale pts×mult y no cuenta para el bono', R => {
  const r = R.espRankingPuro_([{agent:'a',mission:'m1',status:'ok'},{agent:'a',mission:'L1',status:'privada'}],
    [{id:'m1',pts:10,mult:1},{id:'L1',pts:10,mult:3}], [{id:'a',missions:['m1','L1']}], {spyBonus:'20',spyPointsMode:'aprobar'});
  igual(r[0].score, 10 + 30 + 20); igual(r[0].total, 1); igual(r[0].complete, true); });
test('modo aprobar no suma pendientes; instante sí', R => {
  const f = [{agent:'a',mission:'m1',status:'pendiente'}], m = [{id:'m1',pts:10,mult:1}], a = [{id:'a',missions:['m1']}];
  const ap = R.espRankingPuro_(f, m, a, {spyBonus:'0',spyPointsMode:'aprobar'})[0];
  const it = R.espRankingPuro_(f, m, a, {spyBonus:'0',spyPointsMode:'instante'})[0];
  igual(ap.score, 0); igual(ap.pending, 10); igual(it.score, 10); igual(it.pending, 10); });
test('cambiar de modo recalcula', R => {
  const f = [{agent:'a',mission:'m1',status:'rechazada'}], m = [{id:'m1',pts:10,mult:1}], a = [{id:'a',missions:['m1']}];
  ['aprobar', 'instante'].forEach(modo => {
    const r = R.espRankingPuro_(f, m, a, {spyBonus:'0',spyPointsMode:modo})[0];
    igual(r.score, 0, modo); igual(r.pending, 0, modo); });
  const g = [{agent:'a',mission:'m1',status:'pendiente'}];
  igual(R.espRankingPuro_(g, m, a, {spyBonus:'0',spyPointsMode:'aprobar'})[0].score, 0);
  igual(R.espRankingPuro_(g, m, a, {spyBonus:'0',spyPointsMode:'instante'})[0].score, 10); });
test('selfie no da puntos', R => {
  const r = R.espRankingPuro_([{agent:'a',mission:'_avatar',status:'ok'}], [{id:'m1',pts:10,mult:1}], [{id:'a',missions:['m1']}], {spyBonus:'20',spyPointsMode:'instante'})[0];
  igual(r.score, 0); igual(r.photos, 0); });
test('orden por puntos y luego misiones hechas', R => {
  const m = [{id:'m1',pts:10,mult:1},{id:'m2',pts:10,mult:1},{id:'m3',pts:20,mult:1}];
  const a = [{id:'a',missions:['m1','m2']},{id:'b',missions:['m3']}];
  const f = [{agent:'a',mission:'m1',status:'ok'},{agent:'a',mission:'m2',status:'ok'},{agent:'b',mission:'m3',status:'ok'}];
  const r = R.espRankingPuro_(f, m, a, {spyBonus:'0',spyPointsMode:'instante'});
  igual(r.map(x => x.agent), ['a', 'b']); });

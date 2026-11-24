/* Pruebas del feed público de la pantalla (espFeedPuro_): solo aprobadas, alias y nunca nombres reales. */
const FEED_MIS = [{ id: 'm1', text: 'x', pts: 10, mult: 1 }, { id: 'L1', text: 'y', pts: 10, mult: 3 }];
const FEED_CFG = { spyReveal: 'si', spyShowNames: 'si', spyPointsMode: 'instante', spyBonus: '0' };
test('feed excluye privada y pendiente aunque se revele', R => {
  const f = [{ id: '1', agent: 'a', mission: 'L1', status: 'privada' }, { id: '2', agent: 'a', mission: 'm1', status: 'pendiente' }, { id: '3', agent: 'a', mission: 'm1', status: 'ok' }];
  const out = R.espFeedPuro_(f, [{ id: 'a', alias: 'Zorro', missions: ['m1', 'L1'] }], FEED_MIS, FEED_CFG);
  igual(out.photos.map(p => p.id), ['3']);
});
test('feed excluye selfies y rechazadas, y no las cuenta', R => {
  const f = [{ id: '1', agent: 'a', mission: '_avatar', status: 'ok' }, { id: '2', agent: 'a', mission: 'm1', status: 'rechazada' }, { id: '3', agent: 'a', mission: 'm1', status: 'ok' }];
  const out = R.espFeedPuro_(f, [{ id: 'a', alias: 'Zorro', missions: ['m1'] }], FEED_MIS, FEED_CFG);
  igual(out.photos.map(p => p.id), ['3']);
  igual(out.stats, { agents: 1, photos: 1 });
});
test('feed usa alias, no nombre', R => {
  const f = [{ id: '1', agent: 'a', name: 'Ana Real', mission: 'm1', status: 'ok' }];
  const out = R.espFeedPuro_(f, [{ id: 'a', name: 'Ana Real', alias: 'Zorro', missions: ['m1'] }], FEED_MIS, FEED_CFG);
  igual(out.photos[0].alias, 'Zorro');
  ok(JSON.stringify(out).indexOf('Ana') < 0, 'se coló el nombre real');
  igual(out.ranking[0].alias, 'Zorro');
});
test('feed sin alias usa un marcador, nunca el nombre', R => {
  const f = [{ id: '1', agent: 'a', name: 'Ana Real', mission: 'm1', status: 'ok' }];
  const out = R.espFeedPuro_(f, [{ id: 'a', name: 'Ana Real', alias: '', missions: ['m1'] }], FEED_MIS, FEED_CFG);
  igual(out.photos[0].alias, 'Agente secreto');
  igual(out.ranking[0].alias, 'Agente secreto');
  ok(JSON.stringify(out).indexOf('Ana') < 0);
});
test('legendaria marcada en feed', R => {
  const f = [{ id: '1', agent: 'a', mission: 'L1', status: 'ok' }, { id: '2', agent: 'a', mission: 'm1', status: 'ok' }];
  const out = R.espFeedPuro_(f, [{ id: 'a', alias: 'Zorro', missions: ['m1', 'L1'] }], FEED_MIS, FEED_CFG);
  igual(out.photos.map(p => p.legendary), [false, true]);
});
test('misión solo si se revela; mesa solo si se muestran nombres', R => {
  const f = [{ id: '1', agent: 'a', mission: 'm1', status: 'ok' }];
  const ag = [{ id: 'a', alias: 'Zorro', table: 'Mesa 4', missions: ['m1'] }];
  const a = R.espFeedPuro_(f, ag, FEED_MIS, FEED_CFG).photos[0];
  igual([a.mission, a.table], ['x', 'Mesa 4']);
  const b = R.espFeedPuro_(f, ag, FEED_MIS, Object.assign({}, FEED_CFG, { spyReveal: 'no', spyShowNames: 'no' })).photos[0];
  igual([b.mission, b.table], ['', '']);
});
test('selfie sin aprobar usa avatar genérico', R => {
  const f = [{ id: '1', agent: 'a', mission: 'm1', status: 'ok' }];
  const av = st => [{ id: 'a', alias: 'Zorro', missions: ['m1'], avatar: { s: 'b', f: 'F', st, h: 'fedora', g: 'oscuros' } }];
  igual(R.espFeedPuro_(f, av('pendiente'), FEED_MIS, FEED_CFG).photos[0].avatar, { s: 'c', e: '🕵️' });
  igual(R.espFeedPuro_(f, av('ok'), FEED_MIS, FEED_CFG, id => 'U:' + id).photos[0].avatar, { s: 'b', url: 'U:F', h: 'fedora', g: 'oscuros' });
  igual(R.espFeedPuro_(f, av('ok'), FEED_MIS, FEED_CFG).photos[0].avatar, { s: 'b', url: '', h: 'fedora', g: 'oscuros' }, 'sin urlDe');
  igual(R.espFeedPuro_(f, [{ id: 'a', alias: 'Zorro', missions: ['m1'] }], FEED_MIS, FEED_CFG).photos[0].avatar, { s: 'c', e: '🕵️' });
});

/* Ranking del invitado (espRankingInvitado_): alias y avatar público, nunca el nombre real. */
test('ranking del invitado usa alias y nunca el nombre', R => {
  const ag = [{ id: 'a', name: 'Ana Real', alias: 'Zorro', table: 'Mesa 4', avatar: { s: 'c', e: '🦊' } }, { id: 'b', name: 'Beto Real', alias: '', table: 'Mesa 2' }];
  const filas = [{ agent: 'a', name: 'Ana', fullName: 'Ana Real', table: 'Mesa 4', score: 20, done: 2, total: 5 }, { agent: 'b', name: 'Beto', fullName: 'Beto Real', score: 10, done: 1, total: 5 }];
  const out = R.espRankingInvitado_(filas, ag, 'b', { spyShowNames: 'si' });
  igual(out.map(r => r.alias), ['Zorro', 'Agente secreto']);
  igual(out.map(r => r.me), [false, true]);
  igual(out[0].table, 'Mesa 4');
  igual(out[0].avatar, { s: 'c', e: '🦊' });
  ok(!/Ana|Beto/.test(JSON.stringify(out)), 'se coló un nombre real');
  ok(!('name' in out[0]) && !('fullName' in out[0]), 'trae campos de nombre');
});
test('ranking del invitado: mesa solo con spyShowNames; selfie solo aprobada', R => {
  const ag = [{ id: 'a', alias: 'Zorro', table: 'Mesa 4', avatar: { s: 'b', f: 'F1', st: 'pendiente', h: 'fedora', g: 'oscuros' } },
    { id: 'b', alias: 'Búho', avatar: { s: 'b', f: 'F2', st: 'ok', h: 'boina', g: 'lupa' } }];
  const out = R.espRankingInvitado_([{ agent: 'a', score: 1 }, { agent: 'b', score: 1 }], ag, 'x', { spyShowNames: 'no' }, id => 'U:' + id);
  igual(out[0].table, '');
  igual(out[0].avatar.s, 'c');
  igual(out[1].avatar, { s: 'b', st: 'ok', url: 'U:F2', h: 'boina', g: 'lupa' });
});
test('avatares públicos sin id de Drive (f)', R => {
  const ag = [{ id: 'a', alias: 'Zorro', missions: ['m1'], avatar: { s: 'b', f: 'DRIVEID', st: 'ok', h: 'fedora', g: 'oscuros' } }];
  const f = [{ id: '1', agent: 'a', mission: 'm1', file: 'P', status: 'ok' }, { id: '2', agent: 'a', mission: '_avatar', file: 'DRIVEID', status: 'ok' }];
  const feed = R.espFeedPuro_(f, ag, FEED_MIS, FEED_CFG, () => 'u');
  ok(!('f' in feed.photos[0].avatar) && !('f' in feed.ranking[0].avatar), 'el feed trae f');
  const inv = R.espRankingInvitado_([{ agent: 'a', score: 1 }], ag, 'x', {}, () => 'u');
  ok(!('f' in inv[0].avatar), 'el ranking del invitado trae f');
});
test('modo aprobar: el ranking público no lista agentes sin puntos', R => {
  const cfg = Object.assign({}, FEED_CFG, { spyPointsMode: 'aprobar', spyShowRanking: 'si' });
  const ag = [{ id: 'a', alias: 'Zorro', missions: ['m1'] }, { id: 'b', alias: 'Búho', missions: ['m1'] }];
  const f = [{ id: '1', agent: 'a', mission: 'm1', status: 'pendiente' }, { id: '2', agent: 'b', mission: 'm1', status: 'ok' }];
  igual(R.espFeedPuro_(f, ag, FEED_MIS, cfg).ranking.map(r => r.alias), ['Búho']);
  igual(R.espFeedPuro_(f, ag, FEED_MIS, Object.assign({}, cfg, { spyPointsMode: 'instante' })).ranking.map(r => r.alias).sort(), ['Búho', 'Zorro']);
  const rk = R.espRankingPuro_(f, FEED_MIS, ag, cfg);
  igual(R.espRankingPublico_(rk).map(r => r.agent), ['b']);
  igual(rk.map(r => r.counted), [1, 0]);
});

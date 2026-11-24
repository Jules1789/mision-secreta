/* Pruebas del servidor del teniente: decisiones, cola de fotos y acceso con clave propia. */
test('decidir dos veces deja la última', R => { let f = [{ id: '1', status: 'pendiente' }]; f = R.espDecidirPuro_(f, '1', 'ok'); f = R.espDecidirPuro_(f, '1', 'rechazada'); igual(f[0].status, 'rechazada'); });
test('deshacer vuelve a pendiente', R => { let f = [{ id: '1', status: 'pendiente' }]; f = R.espDecidirPuro_(f, '1', 'ok'); igual(f[0].status, 'ok'); f = R.espDecidirPuro_(f, '1', 'pendiente'); igual(f[0].status, 'pendiente'); });
test('estado inválido no cambia', R => { const f = [{ id: '1', status: 'ok' }]; igual(R.espDecidirPuro_(f, '1', 'borrada'), [{ id: '1', status: 'ok' }]); igual(R.espDecidirPuro_(f, '1', ''), [{ id: '1', status: 'ok' }]); });
test('id inexistente no truena', R => { const f = [{ id: '1', status: 'ok' }]; igual(R.espDecidirPuro_(f, 'zzz', 'rechazada'), f); });
test('decidir no modifica la lista original y acepta oculta como privada', R => {
  const f = [{ id: '1', status: 'pendiente' }, { id: '2', status: 'pendiente' }];
  const g = R.espDecidirPuro_(f, '2', 'oculta');
  igual(f.map(x => x.status), ['pendiente', 'pendiente']);
  igual(g.map(x => x.status), ['pendiente', 'privada']);
});
test('decidir una selfie actualiza el estado del avatar', R => {
  const av = { s: 'b', f: 'F1', st: 'pendiente', h: 'fedora', g: 'oscuros' };
  igual(R.espAvatarConEstado_(av, 'F1', 'ok').st, 'ok');
  igual(R.espAvatarConEstado_(av, 'F1', 'rechazada').st, 'rechazada');
  igual(R.espAvatarConEstado_(av, 'F1', 'privada').st, 'rechazada');
  igual(R.espAvatarConEstado_(av, 'F1', 'pendiente').st, 'pendiente');
  igual(av.st, 'pendiente', 'no debe mutar el avatar');
  igual(R.espAvatarConEstado_(av, 'OTRA', 'ok'), null);
  igual(R.espAvatarConEstado_({ s: 'c', e: '🦊' }, 'F1', 'ok'), null);
  igual(R.espAvatarConEstado_(null, 'F1', 'ok'), null);
});
const COLA_AG = [{ id: 'a', name: 'Ana Real', alias: 'Zorro Audaz', table: 'Mesa 4', missions: ['m1'], avatar: { s: 'b', f: 'f6', st: 'ok', h: 'fedora', g: 'oscuros' } },
  { id: 'b', name: 'Beto Real', alias: '', table: '', missions: [], avatar: { s: 'b', f: 'f2', st: 'pendiente', h: 'boina', g: 'lupa' } }];
const COLA_MIS = [{ id: 'm1', text: 'Algo', pts: 10, mult: 1 }, { id: 'L1', text: 'Legendaria', pts: 10, mult: 3 }];
const COLA_F = [
  { id: '3', ts: '2026-01-01T10:03:00Z', agent: 'a', name: 'Ana Real', table: 'Mesa 4', mission: 'L1', missionText: 'Legendaria', file: 'f3', status: 'pendiente' },
  { id: '1', ts: '2026-01-01T10:01:00Z', agent: 'a', name: 'Ana Real', table: 'Mesa 4', mission: 'm1', missionText: 'Algo', file: 'f1', status: 'pendiente' },
  { id: '2', ts: '2026-01-01T10:02:00Z', agent: 'b', name: 'Beto Real', table: '', mission: '_avatar', missionText: 'Selfie de avatar', file: 'f2', status: 'pendiente' },
  { id: '4', ts: '2026-01-01T10:04:00Z', agent: 'a', name: 'Ana Real', mission: 'm1', file: 'f4', status: 'ok' },
  { id: '5', ts: '2026-01-01T10:05:00Z', agent: 'a', name: 'Ana Real', mission: 'm1', file: 'f5', status: 'rechazada' },
  { id: '6', ts: '2026-01-01T10:06:00Z', agent: 'a', name: 'Ana Real', mission: '_avatar', file: 'f6', status: 'ok' }
];
test('cola: pendientes de la más vieja a la más nueva, con tipo y legendaria', R => {
  const c = R.espColaPura_(COLA_F, COLA_AG, COLA_MIS);
  igual(c.pending.map(x => x.id), ['1', '2', '3']);
  igual(c.pending.map(x => x.kind), ['mision', 'avatar', 'mision']);
  igual(c.pending.map(x => x.legendary), [false, false, true]);
  igual(c.pending.map(x => x.mult), [1, 1, 3]);
  igual(c.pending[0], { id: '1', ts: '2026-01-01T10:01:00Z', file: 'f1', alias: 'Zorro Audaz', table: 'Mesa 4', missionText: 'Algo', legendary: false, mult: 1, kind: 'mision' });
  igual(c.pending[1].alias, 'Agente secreto');
});
test('cola: cuentas sin contar selfies', R => {
  igual(R.espColaPura_(COLA_F, COLA_AG, COLA_MIS).counts, { pendiente: 2, ok: 1, privada: 0, rechazada: 1 });
});
test('cola: nunca expone nombre ni celular', R => {
  const s = JSON.stringify(R.espColaPura_(COLA_F, COLA_AG, COLA_MIS));
  ok(s.indexOf('Real') < 0 && s.indexOf('name') < 0 && s.indexOf('phone') < 0, 'se coló un dato personal');
});
test('acceso de teniente: clave propia o clave de los novios', R => {
  const cfg = { spyTenienteKey: 'abc', adminPin: '9999' };
  igual(R.espAccesoTeniente_(cfg, { lkey: 'abc' }), { ok: true, quien: 'teniente' });
  igual(R.espAccesoTeniente_(cfg, { key: '9999' }), { ok: true, quien: 'novios' });
  igual(R.espAccesoTeniente_(cfg, { lkey: 'x' }).ok, false);
  igual(R.espAccesoTeniente_(cfg, { lkey: 'x' }).error, 'Clave incorrecta');
  igual(R.espAccesoTeniente_(cfg, {}).ok, false);
  igual(R.espAccesoTeniente_(cfg, { key: 'abc' }).ok, false, 'la clave de teniente no abre como clave de novios');
});
test('sin clave de teniente nadie entra con lkey vacía', R => {
  const e = R.espAccesoTeniente_({ spyTenienteKey: '', adminPin: '9999' }, { lkey: '' });
  igual(e, { ok: false, error: 'Los novios aún no crean la clave de teniente' });
  igual(R.espAccesoTeniente_({ adminPin: '9999' }, { lkey: undefined }).ok, false);
  igual(R.espAccesoTeniente_({ spyTenienteKey: '', adminPin: '' }, { key: '', lkey: '' }).ok, false, 'pin vacío no es una clave');
  igual(R.espAccesoTeniente_({ spyTenienteKey: '', adminPin: '9999' }, { key: '9999' }).quien, 'novios');
});
test('cola: nunca expone ids de agente (los walk-in llevan nombre y celular)', R => {
  const ag = [{ id: 'w-ana-real-5678', name: 'Ana Real', alias: 'Zorro', table: '', missions: ['m1'], avatar: { s: 'b', f: 'fs', st: 'pendiente', h: 'fedora', g: 'oscuros' } }];
  const f = [{ id: 'p1', ts: '1', agent: 'w-ana-real-5678', name: 'Ana Real', mission: 'm1', file: 'fa', status: 'pendiente' },
    { id: 'p2', ts: '2', agent: 'w-ana-real-5678', name: 'Ana Real', mission: '_avatar', file: 'fs', status: 'pendiente' }];
  const c = R.espColaPura_(f, ag, COLA_MIS);
  igual(c.pending.length, 2);
  const s = JSON.stringify(c);
  ok(s.indexOf('w-') < 0 && s.indexOf('5678') < 0 && s.indexOf('"agent"') < 0, 'se coló el id del agente: ' + s);
});
test('cola: solo la selfie vigente del agente; las viejas no salen ni cuentan', R => {
  const mk = av => [{ id: 'a', alias: 'Zorro', table: '', missions: [], avatar: av }];
  const f = [{ id: 's1', ts: '1', agent: 'a', mission: '_avatar', file: 'F1', status: 'pendiente' },
    { id: 's2', ts: '2', agent: 'a', mission: '_avatar', file: 'F2', status: 'pendiente' },
    { id: 'p1', ts: '3', agent: 'a', mission: 'm1', file: 'P1', status: 'pendiente' }];
  igual(R.espColaPura_(f, mk({ s: 'b', f: 'F2', st: 'pendiente', h: 'fedora', g: 'oscuros' }), COLA_MIS).pending.map(x => x.id), ['s2', 'p1']);
  igual(R.espColaPura_(f, mk({ s: 'c', e: '🦊' }), COLA_MIS).pending.map(x => x.id), ['p1'], 'cambió a emblema');
  igual(R.espColaPura_(f, mk(null), COLA_MIS).pending.map(x => x.id), ['p1'], 'sin avatar');
  igual(R.espColaPura_(f, [], COLA_MIS).pending.map(x => x.id), ['p1'], 'agente desconocido');
  igual(R.espColaPura_(f, mk({ s: 'c', e: '🦊' }), COLA_MIS).counts.pendiente, 1);
});
test('selfie vigente: solo la del avatar actual de estilo b', R => {
  const a = { id: 'a', avatar: { s: 'b', f: 'F2', st: 'pendiente', h: 'fedora', g: 'oscuros' } };
  igual(R.espSelfieVigente_({ agent: 'a', mission: '_avatar', file: 'F2' }, a), true);
  igual(R.espSelfieVigente_({ agent: 'a', mission: '_avatar', file: 'F1' }, a), false);
  igual(R.espSelfieVigente_({ agent: 'a', mission: '_avatar', file: '' }, a), false);
  igual(R.espSelfieVigente_({ agent: 'a', mission: '_avatar', file: 'F2' }, { id: 'a', avatar: { s: 'a', h: 'fedora', g: 'oscuros', x: 'bigote', c: '#7a5c3a' } }), false);
  igual(R.espSelfieVigente_({ agent: 'a', mission: '_avatar', file: 'F2' }, null), false);
});

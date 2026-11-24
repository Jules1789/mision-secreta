/* Pruebas de identidad del agente: alias y avatar (Espia.gs, sección REGLAS PURAS). */
test('listas de alias', R => {
  ok(R.ESP_ALIAS_A.length >= 25 && R.ESP_ALIAS_B.length >= 25, 'pocas palabras');
  ok(R.ESP_EMBLEMAS.length >= 16);
  ok(R.ESP_AVATAR_A.h.length === 3 && R.ESP_AVATAR_A.g.length === 3 && R.ESP_AVATAR_A.x.length === 3 && R.ESP_AVATAR_A.c.length === 4);
});
test('alias limpio', R => {
  igual(R.espAliasLimpio_('  Zorro   Plateado ', []), 'Zorro Plateado');
  igual(R.espAliasLimpio_('   ', []), null);
  igual(R.espAliasLimpio_('x'.repeat(200), []).length, 28);
  igual(R.espAliasLimpio_('Búho', ['buho']), 'Búho 2');
  igual(R.espAliasLimpio_('Búho', ['buho', 'Búho 2']), 'Búho 3');
  igual(R.espAliasLimpio_('a\u0007b\tc', []), 'ab c');
  igual(R.espAliasLimpio_('a', []), null);
  ok(R.espAliasLimpio_('🦊🦊', []) !== null);
});
test('alias al azar no repite', R => {
  const todas = [];
  R.ESP_ALIAS_A.forEach(a => R.ESP_ALIAS_B.forEach(b => todas.push(a + ' ' + b)));
  const libre = todas[todas.length - 7];
  const usados = todas.filter(x => x !== libre);
  for (let k = 0; k < 10; k++) igual(R.espAliasAzar_(usados, Math.random), libre);
  const sin = R.espAliasAzar_([], () => 0);
  ok(todas.indexOf(sin) >= 0 && sin.indexOf('Agente') < 0);
  const lleno = R.espAliasAzar_(todas, () => 0);
  ok(/ \d+$/.test(lleno) && todas.indexOf(lleno) < 0, lleno);
});
test('avatar inválido es null', R => {
  igual(R.espAvatarLimpio_({ s: 'a', h: 'casco' }), null);
  igual(R.espAvatarLimpio_({ s: 'z' }), null);
  igual(R.espAvatarLimpio_(null), null);
  ok(R.espAvatarLimpio_({ s: 'c', e: '🦊' }));
  igual(R.espAvatarLimpio_({ s: 'c', e: 'x' }), null);
  const a = R.espAvatarLimpio_({ s: 'a', h: 'fedora', g: 'lupa', x: 'mono', c: '#2a2e38', extra: 1 });
  igual(a, { s: 'a', h: 'fedora', g: 'lupa', x: 'mono', c: '#2a2e38' });
  igual(R.espAvatarLimpio_({ s: 'a', h: 'fedora', g: 'lupa', x: 'mono', c: '#fff' }), null);
  const b = R.espAvatarLimpio_({ s: 'b', f: 'abc123', st: 'ok', h: 'boina', g: 'oscuros' });
  igual(b, { s: 'b', f: 'abc123', st: 'ok', h: 'boina', g: 'oscuros' });
  igual(R.espAvatarLimpio_({ s: 'b', f: 'abc', st: 'raro', h: 'boina', g: 'oscuros' }), null);
});
test('adjetivos invariables: todo alias concuerda en género', R => {
  ok(R.ESP_ALIAS_B.length >= 25);
  R.ESP_ALIAS_B.forEach(b => ok(!/(o|a|os|as)$/i.test(b), 'adjetivo variable: ' + b));
  const sust = R.ESP_ALIAS_A.concat(R.ESP_ALIAS_A);
  for (let k = 0; k < 50; k++) {
    const al = R.espAliasAzar_([], () => k / 50);
    const [n, adj] = al.split(' ');
    ok(R.ESP_ALIAS_A.indexOf(n) >= 0 && R.ESP_ALIAS_B.indexOf(adj) >= 0, al);
  }
  ok(sust.length > 0);
});
test('sufijo de alias repetido no parte un emoji', R => {
  const base = 'a'.repeat(25) + '🦊' + 'b';   // el sufijo " 2" corta justo dentro del emoji
  igual(R.espAliasLimpio_(base, []), base);
  const r = R.espAliasLimpio_(base, [base]);
  ok(r.length <= 28 && r === 'a'.repeat(25) + ' 2', r);
  ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(r));
});
test('alias sin caracteres invisibles ni de dirección', R => {
  igual(R.espAliasLimpio_('Zo\u200Brro\u200C\u200E\u200F', []), 'Zorro');
  igual(R.espAliasLimpio_('\u202ELobo\u202C\u2066x\u2069\uFEFF', []), 'Lobox');
  igual(R.espAliasLimpio_('Zor\u200Dro', ['Zorro']), 'Zorro 2', 'un ZWJ suelto no evita el duplicado');
  igual(R.espAliasLimpio_('\u200B\u200B', []), null);
  igual(R.espAliasLimpio_('Gato \uD83D\uDC08\u200D\u2B1B', []), 'Gato \uD83D\uDC08\u200D\u2B1B', 'el gato negro sigue entero');
  igual(R.espAliasLimpio_('Lobo\u200D\uD83D\uDC3A', []), 'Lobo\uD83D\uDC3A', 'ZWJ pegado a una letra se quita');
  igual(R.espAliasLimpio_('Pareja \uD83D\uDC69\u200D\uD83D\uDC69', []), 'Pareja \uD83D\uDC69\u200D\uD83D\uDC69', 'el ZWJ entre emojis se queda');
});

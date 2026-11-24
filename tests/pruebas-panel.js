/* Pruebas del panel: fotos de la intro y limpieza de los ajustes nuevos. */
test('intro: lista de ids ignora vacíos, repetidos y basura', R => {
  igual(R.espIntroLista_(''), []);
  igual(R.espIntroLista_(null), []);
  igual(R.espIntroLista_(' a1 , b2,,a1,c-3_x,<img>, '), ['a1', 'b2', 'c-3_x']);
});
test('intro: urls de Drive a 1600 px por omisión', R => {
  igual(R.espIntroUrls_('a1,b2'), ['https://lh3.googleusercontent.com/d/a1=w1600', 'https://lh3.googleusercontent.com/d/b2=w1600']);
  igual(R.espIntroUrls_('a1', 400), ['https://lh3.googleusercontent.com/d/a1=w400']);
  igual(R.espIntroUrls_(''), []);
});
test('intro: agregar y quitar conservan el orden y no repiten', R => {
  igual(R.espIntroAgregar_('', 'a1', 12), 'a1');
  igual(R.espIntroAgregar_('a1', 'b2', 12), 'a1,b2');
  igual(R.espIntroAgregar_('a1,b2', 'a1', 12), 'a1,b2');
  igual(R.espIntroAgregar_('a1', '<x>', 12), 'a1');
  igual(R.espIntroQuitar_('a1,b2,c3', 'b2'), 'a1,c3');
  igual(R.espIntroQuitar_('a1', 'zz'), 'a1');
  igual(R.espIntroQuitar_('a1', 'a1'), '');
});
test('intro: respeta el máximo de fotos', R => {
  igual(R.espIntroAgregar_('a,b', 'c', 2), 'a,b');
  igual(R.espIntroAgregar_('a,b', 'c', 3), 'a,b,c');
});
test('ajustes: probabilidad de legendaria se limita a 0 a 1', R => {
  igual(R.espConfigLimpia_({ spyLegendRate: '0.5' }).spyLegendRate, '0.5');
  igual(R.espConfigLimpia_({ spyLegendRate: '7' }).spyLegendRate, '1');
  igual(R.espConfigLimpia_({ spyLegendRate: '-2' }).spyLegendRate, '0');
  igual('spyLegendRate' in R.espConfigLimpia_({ spyLegendRate: 'abc' }), false);
  igual('spyLegendRate' in R.espConfigLimpia_({ spyLegendRate: '' }), false);
});
test('ajustes: modo de puntos solo instante o aprobar', R => {
  igual(R.espConfigLimpia_({ spyPointsMode: 'aprobar' }).spyPointsMode, 'aprobar');
  igual(R.espConfigLimpia_({ spyPointsMode: 'instante' }).spyPointsMode, 'instante');
  igual('spyPointsMode' in R.espConfigLimpia_({ spyPointsMode: 'otro' }), false);
});
test('ajustes: clave de teniente sin espacios y otros ajustes intactos', R => {
  const c = R.espConfigLimpia_({ spyTenienteKey: ' 123456 ', spyTitle: 'Hola', spyBonus: '20' });
  igual(c, { spyTenienteKey: '123456', spyTitle: 'Hola', spyBonus: '20' });
  igual(R.espConfigLimpia_({ spyTenienteKey: '' }).spyTenienteKey, '');
});
test('ajustes: no modifica el objeto original', R => {
  const o = { spyLegendRate: '9' };
  R.espConfigLimpia_(o);
  igual(o, { spyLegendRate: '9' });
});
test('imagen: solo JPG, PNG o WebP y con tope de tamaño', R => {
  const j = R.espImagenDe_('data:image/jpeg;base64,AAAA');
  igual([j.ok, j.mime, j.ext, j.b64], [true, 'image/jpeg', 'jpg', 'AAAA']);
  igual(R.espImagenDe_('data:image/png;base64,AA==').ext, 'png');
  igual(R.espImagenDe_('data:image/webp;base64,AA==').ext, 'webp');
  igual(R.espImagenDe_('data:image/svg+xml;base64,PHN2Zz4=').ok, false);
  igual(R.espImagenDe_('data:image/gif;base64,AAAA').ok, false);
  igual(R.espImagenDe_('data:image/jpeg;base64,').ok, false);
  igual(R.espImagenDe_('data:image/jpeg;base64,AA<script>').ok, false);
  igual(R.espImagenDe_(null).ok, false);
  const g = R.espImagenDe_('data:image/jpeg;base64,' + 'A'.repeat(R.ESP_IMAGEN_MAX + 4));
  igual([g.ok, g.grande], [false, true]);
  igual(R.espImagenDe_('data:image/jpeg;base64,' + 'A'.repeat(R.ESP_IMAGEN_MAX)).ok, true);
  ok(R.ESP_IMAGEN_MAX >= 6 * 1024 * 1024 && R.ESP_IMAGEN_MAX <= 8 * 1024 * 1024);
});
test('panel: selfies viejas marcadas para no contarlas como pendientes', R => {
  const ag = [{ id: 'a', avatar: { s: 'b', f: 'F2', st: 'pendiente', h: 'fedora', g: 'oscuros' } }];
  const f = [{ id: '1', agent: 'a', mission: '_avatar', file: 'F1', status: 'pendiente' }, { id: '2', agent: 'a', mission: '_avatar', file: 'F2', status: 'pendiente' }, { id: '3', agent: 'a', mission: 'm1', file: 'P', status: 'pendiente' }];
  igual(R.espPendientesPanel_(f, ag), 2);
});

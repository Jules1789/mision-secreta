/* Pruebas de js/avatar.js: dibujo en SVG, opciones iguales a las reglas y escape de datos. */
const AV_A = { s: 'a', h: 'fedora', g: 'oscuros', x: 'bigote', c: '#7a5c3a' };
test('Avatar.svg devuelve <svg para cada estilo y para null', () => {
  [null, AV_A, { s: 'b', f: 'abc123', st: 'ok', h: 'boina', g: 'lupa' }, { s: 'c', e: '🦊' }].forEach(a => {
    const t = Avatar.svg(a, 64);
    ok(typeof t === 'string' && t.indexOf('<svg') === 0, 'no empieza con <svg: ' + JSON.stringify(a));
  });
});
test('cada pieza del estilo A cambia el dibujo', () => {
  const base = Avatar.svg(AV_A, 100);
  igual(Avatar.svg(AV_A, 100), base);
  ['h', 'g', 'x', 'c'].forEach(k => {
    const alt = Avatar.OPCIONES.a[k].filter(v => v !== AV_A[k])[0];
    ok(Avatar.svg(Object.assign({}, AV_A, { [k]: alt }), 100) !== base, 'sin efecto: ' + k);
  });
});
test('las opciones de avatar.js son iguales a las de Reglas', R => {
  igual(JSON.stringify(Avatar.OPCIONES.a), JSON.stringify(R.ESP_AVATAR_A));
  igual(JSON.stringify(Avatar.OPCIONES.c), JSON.stringify(R.ESP_EMBLEMAS));
});
test('el emblema con < se escapa', () => {
  const t = Avatar.svg({ s: 'c', e: '<img src=x onerror=alert(1)>' }, 64);
  ok(t.indexOf('<img') < 0 && t.indexOf('&lt;img') >= 0, 'sin escapar');
});
test('selfie: id de archivo se valida y público oculta si no está aprobada', () => {
  const mal = Avatar.svg({ s: 'b', f: 'x"><script>', st: 'ok', h: 'fedora', g: 'oscuros' }, 64);
  ok(mal.indexOf('<script') < 0 && mal.indexOf('googleusercontent') < 0, 'id peligroso usado');
  const b = { s: 'b', f: 'abc_123-X', st: 'pendiente', h: 'fedora', g: 'oscuros' };
  ok(Avatar.svg(b, 64).indexOf('/d/abc_123-X=w256') >= 0, 'falta la imagen');
  ok(Avatar.svg(b, 64, { publico: true }).indexOf('googleusercontent') < 0, 'se mostró selfie no aprobada');
  ok(Avatar.svg(Object.assign({}, b, { st: 'ok' }), 64, { publico: true }).indexOf('googleusercontent') >= 0);
});
// ---- Editor ----
function AV_montar(ini) {
  const c = document.createElement('div'); document.body.appendChild(c);
  const out = []; Avatar.editor(c, ini, a => out.push(a));
  const b = t => [...c.querySelectorAll('button')].find(x => x.textContent === t || x.getAttribute('aria-label') === t);
  return { c, out, b, fin: () => c.remove() };
}
test('editor estilo A: clics emiten la forma válida y alternan aria-pressed', R => {
  const e = AV_montar(null);
  e.b('Boina').click(); e.b('Lupa').click(); e.b('Moño').click(); e.b('Gabardina Azul').click();
  const u = e.out[e.out.length - 1];
  igual(u, { s: 'a', h: 'boina', g: 'lupa', x: 'mono', c: '#5a6b8a' });
  ok(R.espAvatarLimpio_(u), 'las reglas lo rechazan');
  igual([e.b('Boina').getAttribute('aria-pressed'), e.b('Fedora').getAttribute('aria-pressed')], ['true', 'false']);
  e.fin();
});
test('editor: el foco se queda en el control elegido', () => {
  const e = AV_montar(null); const b = e.b('Lupa'); b.focus(); b.click();
  ok(document.activeElement === e.b('Lupa'), 'se perdió el foco');
  ok(e.c.querySelectorAll('[aria-live]').length === 1);
  e.fin();
});
test('editor estilo C emite emblema válido', R => {
  const e = AV_montar(null);
  e.b('Emblema').click(); e.b('Emblema 🦉').click();
  const u = e.out[e.out.length - 1]; igual(u, { s: 'c', e: '🦉' }); ok(R.espAvatarLimpio_(u));
  e.fin();
});
test('editor estilo B: con foto emite foto, h y g; sin foto no emite', async () => {
  const e = AV_montar(null);
  e.b('Selfie disfrazada').click(); e.b('Boina').click();
  igual(e.out.length, 0);
  const cv = document.createElement('canvas'); cv.width = 800; cv.height = 400;
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const inp = e.c.querySelector('input[type=file]');
  const dt = new DataTransfer(); dt.items.add(new File([blob], 's.png', { type: 'image/png' })); inp.files = dt.files;
  inp.dispatchEvent(new Event('change'));
  for (let i = 0; i < 40 && !e.out.length; i++) await new Promise(r => setTimeout(r, 50));
  const u = e.out[0];
  ok(u && u.s === 'b' && /^data:image\/jpeg;base64,/.test(u.foto), 'sin foto jpeg');
  igual([u.h, u.g], ['boina', 'oscuros']);
  e.fin();
});
test('reducir deja la foto en 512 px como máximo', async () => {
  const cv = document.createElement('canvas'); cv.width = 2000; cv.height = 1000;
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const url = await Avatar._reducir(new File([blob], 's.png', { type: 'image/png' }));
  const img = new Image(); await new Promise(r => { img.onload = r; img.src = url; });
  igual([img.naturalWidth, img.naturalHeight], [512, 256]);
});
test('foto con data URL inválido o inicial inválido cae a lo seguro', () => {
  ok(Avatar.svg({ s: 'b', foto: 'javascript:alert(1)', h: 'fedora', g: 'oscuros' }, 64).indexOf('javascript') < 0);
  ok(Avatar.svg({ s: 'b', foto: 'data:image/heic;base64,AAAA', h: 'fedora', g: 'oscuros' }, 64).indexOf('data:image/heic') < 0);
  const e = AV_montar({ s: 'a', h: 'x', g: 'y', x: 'z', c: 'rojo' });
  e.b('Lupa').click();
  igual(e.out[0], { s: 'a', h: 'fedora', g: 'lupa', x: 'bigote', c: '#7a5c3a' });
  e.fin();
  const e2 = AV_montar({ s: 'c', e: '<b>' }); e2.b('Emblema 🦊').click();
  igual(e2.out[0], { s: 'c', e: '🦊' }); e2.fin();
});
test('avatar público sin f: usa url de Drive o dato de imagen, nunca otra cosa', () => {
  const u = 'https://lh3.googleusercontent.com/d/abc_123=w200';
  ok(Avatar.svg({ s: 'b', st: 'ok', url: u, h: 'fedora', g: 'oscuros' }, 64, { publico: true }).indexOf(u) >= 0, 'no usó la url');
  ok(Avatar.svg({ s: 'b', st: 'ok', url: 'data:image/jpeg;base64,AAAA', h: 'fedora', g: 'oscuros' }, 64, { publico: true }).indexOf('data:image/jpeg;base64,AAAA') >= 0, 'no usó el dato');
  const malo = Avatar.svg({ s: 'b', st: 'ok', url: 'https://otro.example/x.png', h: 'fedora', g: 'oscuros' }, 64, { publico: true });
  ok(malo.indexOf('otro.example') < 0, 'aceptó una url ajena');
  ok(Avatar.svg({ s: 'b', st: 'ok', url: 'javascript:alert(1)' }, 64).indexOf('javascript') < 0);
});

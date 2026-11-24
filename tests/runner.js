/* Corredor de pruebas en el navegador. Las pruebas reciben R = reglas puras de Espia.gs. */
(function () {
  'use strict';
  const pruebas = [];
  const test = (nombre, fn) => { pruebas.push({ nombre, fn }); };
  const igual = (a, b, msg) => {
    const x = JSON.stringify(a), y = JSON.stringify(b);
    if (x !== y) throw new Error((msg ? msg + ': ' : '') + 'esperado ' + y + ' y llegó ' + x);
  };
  const ok = (v, msg) => { if (!v) throw new Error(msg || 'se esperaba un valor verdadero'); };
  window.Test = { test, igual, ok };
  window.test = test; window.igual = igual; window.ok = ok;

  window.addEventListener('load', async () => {
    const salida = document.getElementById('resultado');
    const lineas = [];
    let fallas = 0, R = null;
    try { R = await Reglas.cargar(); } catch (e) { fallas++; lineas.push('FALLA al cargar las reglas: ' + e.message); }
    if (R) {
      for (const p of pruebas) {
        try { await p.fn(R); lineas.push('ok     ' + p.nombre); }
        catch (e) { fallas++; lineas.push('FALLA  ' + p.nombre + '\n         ' + e.message); }
      }
    }
    salida.textContent = pruebas.length + ' pruebas, ' + fallas + ' fallas\n\n' + lineas.join('\n');
    document.title = fallas ? 'Fallas' : 'Todo bien';
  });
})();

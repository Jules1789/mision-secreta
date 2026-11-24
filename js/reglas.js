/* Reglas del juego: carga la sección REGLAS PURAS de apps-script/Espia.gs en el navegador,
   así las pruebas y la demostración usan exactamente el mismo código que el servidor. */
(function () {
  'use strict';
  const script = document.currentScript;
  const Reglas = {
    // Carpeta raíz del sitio (donde está apps-script/). Por omisión, la de este mismo script.
    base: script && script.src ? new URL('../', script.src).href : '',
    _promesa: null,
    cargar() {
      if (!this._promesa) {
        this._promesa = fetch(this.base + 'apps-script/Espia.gs', { cache: 'no-cache' }).then((r) => {
          if (!r.ok) throw new Error('No se pudo leer Espia.gs (' + r.status + ')');
          return r.text();
        }).then((texto) => {
          const a = texto.indexOf('/* === REGLAS PURAS === */'), b = texto.indexOf('/* === FIN REGLAS PURAS === */');
          if (a < 0 || b < a) throw new Error('Espia.gs no tiene la sección REGLAS PURAS');
          const bloque = texto.slice(a, b);
          const nombres = [];
          bloque.replace(/function\s+(esp\w*_)\s*\(/g, (m, n) => { nombres.push(n); });
          bloque.replace(/(?:^|\n)\s*var\s+(ESP_\w+)/g, (m, n) => { nombres.push(n); });
          return new Function(bloque + '\nreturn {' + nombres.map((n) => n + ': ' + n).join(', ') + '};')();
        });
        this._promesa.catch(() => { this._promesa = null; });
      }
      return this._promesa;
    }
  };
  window.Reglas = Reglas;
})();

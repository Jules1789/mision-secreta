/* Intro del agente: tres pantallas de "briefing" (reclutamiento, expediente de los novios, misión).
   Briefing.mostrar(contenedor, {nombre, novios, fotos}) -> Promise que se resuelve al tocar
   "Crear mi identidad" (o "Ver mis misiones" si datos.conPerfil) o "Saltar". Sin dependencias. */
(function () {
  'use strict';

  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Solo direcciones de imagen seguras: https o data:image en base64
  function fotosValidas(lista) {
    if (typeof lista === 'string') {
      const t = lista.trim();
      try { lista = JSON.parse(t); } catch (e) { lista = t.split(/[\s,]+/); }
    }
    if (!Array.isArray(lista)) return [];
    return lista.map((u) => (u && typeof u === 'object' ? u.url || u.thumb : u))
      .map((u) => String(u || '').trim())
      .filter((u) => /^https:\/\/[^\s"'<>]+$/.test(u) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u))
      .slice(0, 3);
  }

  // Fólder sin foto: dos siluetas y cinta de "foto clasificada"
  const SIN_FOTO = '<div class="bf-nofoto" role="img" aria-label="Foto clasificada">' +
    '<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="100" fill="#2a2e38"/>' +
    '<circle cx="60" cy="40" r="15" fill="#4a5060"/><path d="M30 100c2-26 14-38 30-38s28 12 30 38z" fill="#4a5060"/>' +
    '<circle cx="102" cy="38" r="14" fill="#5a6070"/><path d="M74 100c2-26 13-40 28-40s26 14 28 40z" fill="#5a6070"/></svg>' +
    '<span class="bf-cinta">Foto clasificada</span></div>';

  function mostrar(contenedor, datos) {
    datos = datos || {};
    const nombre = String(datos.nombre || '').trim() || 'secreto';
    const novios = Array.isArray(datos.novios) ? datos.novios.filter(Boolean).join(' & ') : String(datos.novios || '').trim();
    const operacion = novios ? 'Operación ' + novios : 'Operación Alto Secreto';
    const fotos = fotosValidas(datos.fotos);
    const conPerfil = !!datos.conPerfil; // ya tiene alias y avatar: la intro termina en sus misiones
    const fotosHtml = fotos.length
      ? '<div class="bf-fotos n' + fotos.length + '">' + fotos.map((u, i) => '<img src="' + esc(u) + '" alt="' + (i ? '' : esc(novios ? 'Los objetivos: ' + novios : 'Los objetivos')) + '" decoding="async">').join('') + '</div>'
      : SIN_FOTO;

    const raiz = document.createElement('div');
    raiz.className = 'bf';
    raiz.setAttribute('role', 'dialog');
    raiz.setAttribute('aria-modal', 'true');
    raiz.setAttribute('aria-label', 'Briefing del agente');
    raiz.innerHTML =
      '<div class="bf-barra">' +
        '<div class="bf-pasos" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<button type="button" class="bf-saltar">Saltar</button>' +
      '</div>' +
      '<div class="bf-diapos">' +
        '<section class="bf-d bf-d1" aria-labelledby="bf-t1">' +
          '<p class="bf-senal"><span class="bf-punto"></span>Transmisión clasificada</p>' +
          '<h2 id="bf-t1" class="bf-h">Agente ' + esc(nombre) + ',</h2>' +
          '<p class="bf-lead">el cuartel general te ha reclutado para la <b>' + esc(operacion) + '.</b></p>' +
        '</section>' +
        '<section class="bf-d bf-d2" aria-labelledby="bf-t2">' +
          '<div class="bf-folder">' +
            '<h2 id="bf-t2" class="bf-pestana">Expediente</h2>' +
            fotosHtml +
            '<dl class="bf-datos">' +
              '<dt>Objetivos</dt><dd>' + esc(novios || 'Los novios') + '</dd>' +
              '<dt>Estado</dt><dd>A punto de decir «sí»</dd>' +
              '<dt>Tu papel</dt><dd>Ser nuestros ojos esta noche</dd>' +
            '</dl>' +
            '<span class="bf-sello" aria-hidden="true">Alto secreto</span>' +
          '</div>' +
        '</section>' +
        '<section class="bf-d bf-d3" aria-labelledby="bf-t3">' +
          '<h2 id="bf-t3" class="bf-h">Tu misión, agente</h2>' +
          '<p class="bf-lead">Esta noche recibirás misiones secretas. Cúmplelas sin que te cachen, toma la foto y súbela aquí.</p>' +
          '<p class="bf-nota">' + (conPerfil ? 'Tu identidad secreta ya está lista. Puedes cambiarla cuando quieras desde «Mi identidad».' : 'Primero, tu identidad: así te verán en la pantalla del salón.') + '</p>' +
        '</section>' +
      '</div>' +
      '<div class="bf-pie"><button type="button" class="btn block bf-sig">Siguiente</button></div>';

    const diapos = raiz.querySelectorAll('.bf-d');
    const pasos = raiz.querySelectorAll('.bf-pasos i');
    const sig = raiz.querySelector('.bf-sig');
    let i = 0;

    // Si una foto no carga se quita; si no queda ninguna, el fólder queda sin foto
    raiz.querySelectorAll('.bf-fotos img').forEach((img) => img.addEventListener('error', () => {
      const caja = img.parentNode;
      img.remove();
      if (!caja) return;
      const quedan = caja.querySelectorAll('img').length;
      if (quedan) caja.className = 'bf-fotos n' + quedan; else caja.outerHTML = SIN_FOTO;
    }));

    function ir(n) {
      i = n;
      diapos.forEach((d, k) => { d.hidden = k !== i; d.classList.toggle('on', k === i); });
      pasos.forEach((p, k) => p.classList.toggle('on', k <= i));
      sig.textContent = i === diapos.length - 1 ? (conPerfil ? 'Ver mis misiones →' : 'Crear mi identidad →') : 'Siguiente';
      const h = diapos[i].querySelector('h2');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }

    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    contenedor.appendChild(raiz);
    ir(0);

    return new Promise((resolver) => {
      function cerrar() {
        document.removeEventListener('keydown', teclas);
        document.body.style.overflow = antes;
        raiz.remove();
        resolver();
      }
      function teclas(e) { if (e.key === 'Escape') cerrar(); }
      document.addEventListener('keydown', teclas);
      raiz.querySelector('.bf-saltar').addEventListener('click', cerrar);
      sig.addEventListener('click', () => { if (i < diapos.length - 1) ir(i + 1); else cerrar(); });
    });
  }

  window.Briefing = { mostrar, _fotos: fotosValidas };
})();

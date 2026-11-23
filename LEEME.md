# El invitado espía 🕵️

Juego de misiones secretas de foto para la boda. Los invitados **escanean un QR** y juegan desde el navegador del celular: no descargan nada.

| Página | Quién | Para qué |
|---|---|---|
| `index.html` | Invitados (desde el QR) | Se identifican con su celular (o su nombre), eligen quién son de su invitación, reciben 5 misiones secretas y suben sus fotos. Botón “Ocultar” por si alguien se asoma. Ven sus puntos y el ranking. |
| `pantalla.html` | Proyector / TV del salón | Fotos en vivo en carrusel, QR para unirse, número de agentes y pruebas, ranking. Al “Revelar misiones” muestra qué misión cumplió cada foto. |
| `panel.html` | Novios (misma clave del panel de la boda) | Abrir/cerrar entrega, revelar misiones, ver y moderar fotos (ocultar/rechazar), editar misiones y puntos, ver agentes y cambiarles misiones, ajustes, imprimir tarjetas y carteles con QR. |
| `apps-script/Espia.gs` | Google Sheets | El servidor. Va en el **mismo** Apps Script de la web de la boda. |

## Cómo funciona

- **Identidad**: busca al invitado por su celular (o nombre) en la lista de la web de la boda; cada integrante de la familia es un agente distinto. Quien no aparezca puede entrar con su nombre (se puede desactivar).
- **Mesa**: se toma del plano de mesas de la web de la boda. Las misiones se reparten mezclando categorías y evitando repetirlas entre compañeros de mesa.
- **Fotos**: se guardan en Google Drive, carpeta **“Boda - Misiones del espía”** (nombre: agente – mesa – misión). Se reducen a 2048 px en el celular para que suban rápido con la señal del salón.
- **Puntos**: cada misión vale sus puntos una vez (aunque suban varias fotos), más un bono por completarlas todas. Las fotos rechazadas no cuentan.
- **Registro**: pestañas `App Espía Misiones`, `App Espía Agentes` y `App Espía Fotos` en la hoja de la boda. Los ajustes quedan en `App Configuracion` (claves `spy…`).

## Instalar (una vez)

1. Hoja de la boda → **Extensiones → Apps Script**.
2. **＋ → Secuencia de comandos**, nómbrala `Espia` y pega todo `apps-script/Espia.gs`.
3. En `Codigo.gs` debe estar esta línea dentro de `enrutar_` (después de la de `lookup`):
   `if (String(accion).indexOf('spy_') === 0) return espia_(p);`
   (Ya viene en `boda-julio-y-yami/apps-script/Codigo.gs`: pega ese archivo actualizado.)
4. Ejecuta **configurarEspia** ▶ y acepta permisos.
5. **Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar**. La URL `/exec` no cambia y ya está en `js/config.js`.

## Probar sin internet

Abre cualquier página con `?demo` (p. ej. `index.html?demo`). Celulares de prueba: `5512345678` (familia) y `5587654321` (pareja). Clave del panel en demo: `1234`.

## El día de la boda

1. Imprime tarjetas (4 por hoja) o carteles de mesa desde **Panel → Imprimir QR**.
2. Abre `pantalla.html` en la computadora del proyector (botón de pantalla completa abajo a la derecha).
3. Al final de la noche: **Panel → Resumen → Revelar misiones** y, cuando quieran, cierren la entrega.

# El invitado espía 🕵️

Juego de misiones secretas de foto para una boda. Los invitados **escanean un QR** y juegan desde el navegador del celular: no descargan nada.

| Página | Quién | Para qué |
|---|---|---|
| `index.html` | Invitados (desde el QR) | Se identifican con su celular (o su nombre), ven una intro personalizada, arman su identidad secreta (avatar + alias), reciben sus misiones —a algunos les toca una **legendaria**— y suben sus pruebas. Ven el estado de cada foto, sus puntos y el ranking por alias. Botón “Ocultar” por si alguien se asoma y “¿Cómo se juega?”. |
| `teniente.html` | Tenientes (revisores, con su propia clave) | Revisan cada prueba antes de que salga en pantalla: ✓ Aprobar, 🔒 Válida sin proyectar, ✕ Rechazar, deshacer. Aprueban selfies de avatar y cambian alias ofensivos. No ven celulares ni ajustes. |
| `pantalla.html` | Proyector / TV del salón | Fotos aprobadas con animaciones de espía (“reporte entrante” y “expediente” alternadas; “mira telescópica” para las legendarias), tablero de investigación con las fotos de los novios como intro, QR, contadores y ranking por alias. |
| `panel.html` | Novios (misma clave del panel de la boda) | Abrir/cerrar entrega, revelar misiones, modo de puntos, clave de teniente, fotos de la intro y botón para iniciarla, moderar fotos (4 estados), editar misiones (normales y legendarias ×2/×3), agentes, ajustes, imprimir tarjetas y carteles con QR. |
| `apps-script/Espia.gs` | Google Sheets | El servidor. Va en el **mismo** Apps Script que la web de la boda. |

## Cómo funciona

- **Identidad**: busca al invitado por su celular (o nombre) en la lista de la web de la boda; cada integrante es un agente distinto. En pantalla y en el ranking solo aparece su **alias**, nunca su nombre.
- **Misiones**: se reparten mezclando categorías y evitando repetirlas en la misma mesa (la mesa sale del plano de mesas). Alrededor de 1 de cada 3 agentes recibe además una legendaria (ajustable en el panel).
- **Aprobación**: toda foto entra “en revisión”; solo las aprobadas salen en la pantalla del salón.
- **Puntos**: cada misión cuenta una vez. Dos modos: *al instante* (suman al subir y se quitan si se rechazan) o *solo al aprobar*. Las legendarias valen ×2 o ×3 y no cuentan para el bono de completar todas.
- **Fotos**: en Google Drive, carpeta **“Boda - Misiones del espía”**; se reducen en el celular para subir rápido.
- **Registro**: pestañas `App Espía Misiones`, `App Espía Agentes` y `App Espía Fotos` en la hoja de la boda; ajustes en `App Configuracion` (claves `spy…`). La clave de teniente se guarda en las propiedades del script, no en la hoja.

## Instalar o actualizar

1. Hoja de la boda → **Extensiones → Apps Script**.
2. Abre (o crea con **＋ → Secuencia de comandos**) el archivo `Espia` y pega **todo** `apps-script/Espia.gs`. Guarda.
3. En `Codigo.gs`, dentro de `enrutar_` y después de la línea de `lookup`, debe estar:
   `if (String(accion).indexOf('spy_') === 0) return espia_(p);`
4. (Opcional) Ejecuta **configurarEspia** ▶. Si falla desde el editor no pasa nada: las pestañas se crean solas con el primer uso.
5. **Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar**. La URL `/exec` no cambia y ya está en `js/config.js`.

## Probar sin internet

Abre cualquier página con `?demo`. Celulares de prueba: `5512345678` (familia) y `5587654321` (pareja). Clave del panel en demo: `1234`; del teniente: `0000`. Pruebas automáticas: `tests/` (debe decir “0 fallas”).

## El día de la boda

1. Antes: en **Panel → Ajustes** genera la clave de teniente y compártela solo con tus tenientes. Sube las fotos de la intro en **Panel → Intro**.
2. Imprime tarjetas o carteles de mesa desde **Panel → Imprimir QR**.
3. Abre `pantalla.html` en la computadora del proyector (pantalla completa) y, al empezar el rompehielos, pulsa **▶ Iniciar intro**.
4. Los tenientes revisan desde `teniente.html` en su celular.
5. Al final de la noche: **Panel → Resumen → Revelar misiones** y, cuando quieran, cierren la entrega.

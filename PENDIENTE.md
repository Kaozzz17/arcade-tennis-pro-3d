# PENDIENTE — Arcade Tennis Pro 2D

Estado de esta iteración: el juego compila, pasa lint/typecheck/tests (115) y build de producción, y se ha verificado en navegador el flujo de menú, partido rápido, ranked local, minijuegos, pantallas de Logros/Álbum/Ajustes, panel de depuración oculto y **partida online completa entre dos pestañas** contra el Worker local (emparejamiento, sala privada, saque, punto, resultado espejado en ambos clientes y vuelta al menú). El servidor de `server/` pasa su propio `typecheck`, está **desplegado en Cloudflare** en https://arcade-tennis-online.nade4codaw.workers.dev (health check `{"ok":true,...}` verificado desde GitHub Actions) y la URL está incrustada en el build de Pages mediante `VITE_ONLINE_URL`. En local con `wrangler dev` se probó además: salud, sala privada, emparejamiento ranked, snapshots, partido de muerte súbita completo hasta `fin` y ranking.

## Decisión de arquitectura

El prompt maestro pedía HTML/CSS/JS sin compilación con scripts clásicos, pero el repositorio real y `AGENTS.md` imponen **TypeScript estricto + Vite** y prohíben relajar `tsconfig` o tocar los esquemas Zod de carrera. Se mantiene TypeScript/Vite (el build de `dist/` son HTML/CSS/JS estáticos con rutas relativas y funciona en GitHub Pages). El equivalente al `config.js` central es `src/core/constants.ts` + `src/engine/physics.ts` + `src/core/debug.ts` (panel oculto `F9` / `Ctrl+Shift+D`).

El juego mantiene el **modelo real-time por carga mantenida y soltar** estilo Tiebreak ya existente en el repositorio (no se ha convertido a turnos puros con pausa de decisión). Las técnicas arcade siguen siendo opcionales en partido rápido/carrera/historia y están desactivadas en ranked/P2P/online.

## Implementado en esta iteración

- Golpe **passing** explícito (tecla `I`, rueda del ratón, botón táctil, `passingHeld/Released/Pressed` en `GameInputState`), perfil propio y **matriz de contras** (`CONTRAS_GOLPE` / `multiplicadorContra`) aplicada a dispersión, riesgo y velocidad (también en saque vía confianza).
- **Contrapié**: invertir la marcha a toda velocidad produce resbalón, desequilibrio, frenazo y coste de stamina; golpear al lado contrario de la carrera del rival lo desequilibra.
- **Confianza por tipo de golpe** (`confianzaGolpe` por equipo), **momentum** (0-100), **presión en punto de break** en saque y golpes, HUD `CONF · MOM` y aviso `PUNTO DE BREAK`.
- **Cambio de lado** tras juegos impares del set y cada 6 puntos de tie-break, con aviso y descanso más largo (`cambiosLado`).
- **IA con arquetipos**: cañonero, muro, sacador-volea, mago del efecto, velocista y jefe; passing/globo contra rival en la red; **scout de patrones ya golpeados** (`registroDireccion`/`registroTipo`, ventana de 14 muestras) que solo ajusta la anticipación con IQ y muestras suficientes.
- **Panel de depuración oculto** (`src/core/debug.ts`, `#debug-panel`, `F9` o `Ctrl+Shift+D`): velocidad de bola, gravedad, dispersión de golpe, error IA y regeneración de estamina en vivo, con restaurar/cerrar.
- **Multijugador online global autoritativo**:
  - `server/` con Cloudflare Worker + Durable Objects (`SalaPartida` por partida y `Lobby` global), Wrangler propio, `package-lock.json`, `tsconfig` y guía [`docs/ONLINE_CLOUDFLARE.md`](docs/ONLINE_CLOUDFLARE.md).
  - El servidor importa el mismo motor puro (`src/engine/*`), simula a 25 Hz, recibe solo entradas saneadas (4 KB máx., 80 msg/s, coordenadas limitadas), guarda snapshots y difunde estado; los clientes no calculan el marcador.
  - Emparejamiento mundial por modo/región/ELO con margen creciente, ranked con ELO en servidor (K=40/32) y clasificación mundial, salas privadas por código con «listo», reconexión por token (hasta 4 reintentos, sala conservada 45 s), oferta de bot claramente avisado (práctica, no altera ELO online).
  - Pantalla `OnlineUI` (`src/ui/onlineUi.ts`) con perfil de invitado, URL del Worker configurable en `localStorage` o `VITE_ONLINE_URL`, ranking, búsqueda, sala y resultados; integración en `main.ts` con render por snapshots espejados para el asiento 1, entrada agregada a 25 Hz, swap de resumen para el invitado y limpieza de sesión.
  - Workflow `.github/workflows/deploy-server.yml` (se salta con aviso si faltan secretos `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`) y variable opcional `VITE_ONLINE_URL` en el build de Pages.
  - En navegador se verificó: partida rápida entre dos pestañas (sincronización de saque/falta), sala privada con muerte súbita, resultado Victory host / Derrota invitado, sin errores de consola.
- Tests nuevos en `tests/mejoras.test.ts` (passing/contras, confianza/momentum, contrapié, punto de break, cambios de lado, arquetipos IA, scout, balance debug).

## Pendiente / no implementado todavía

### Jugabilidad y reglas
- **Turnos puros con pausa de decisión y límite de tiempo opcional**: no implementado; se mantiene el peloteo en tiempo real con carga mantenida/soltar del repo.
- **Mutadores Dos bolas y Portales**: no implementados (sí Bola gigante y Gravedad lunar; el panel rápido solo ofrece los dos existentes).
- **2v2 local con dos humanos** en el mismo teclado: no existe; dobles es 1 humano + compañero IA vs 2 IA (online privado: humano + IA vs humano + IA).
- **Cambio de lado** emite aviso y alarga el descanso, pero no se invierte físicamente la orientación de los actores/cámara.
- Ayudas de timing/colocación adicionales más allá del marcador de bote activable; vibración de mando no probada con mando físico.
- Estilos IA: los arquetipos se deducen del estilo guardado (`AIStyle` no cambia para no tocar esquemas Zod); no hay aún un estilo `velocista` seleccionable en partido rápido.

### Arte, sonido y cámara
- Animaciones en 8 direcciones completas: hay poses pixeladas diferenciadas, pero no una hoja de sprites de 8 direcciones por animación.
- Zoom de cámara en puntos decisivos y repetición del mejor punto limitada a la Carrera Inmersiva (no en rápido/historia/PvP/online).
- Lluvia/viento/hielo son efectos visuales; no afectan a la física de la bola.
- Huellas de pisadas persistentes y desgaste dinámico del césped más allá de marcas de bote/deslizamiento y manchas estáticas.
- Iconos propios: se mantienen algunos emojis heredados en textos de UI.

### Carrera, historia y datos
- Base de 250 tenistas ficticios sin nombres reales; falta ficha individual más rica y atributos únicos para los 60 primeros.
- Torneos de barrio como categoría propia, cabezas de serie sembradas en el cuadro y cuadros de 32; nombres ficticios ya aplicados.
- Creador de personaje sin mano dominante, pantalón/calzado, vista previa en vivo ni rasgos; el export de historia fuerza país `ESP`.
- Árbol de habilidades por ramas (potencia, control, físico, mental, técnicas); siguen las mejoras lineales de 5 atributos + entrenadores.
- Equipo completo (fisio/preparador/representante contratables con sueldo y personalidad): hoy 3 entrenadores tácticos + Fisio Express.
- Casa que mejora con el éxito, cama como acción propia, armario reflejado en partido y sincronización total de economía de inmersión con carrera.
- Acciones semanales de prensa y familia fuera del post-partido; caprichos/material extra; corrección de patrocinadores que no se reinician/consumen bien.
- Molestias/nervios de inmersión con efecto en partido (solo fatiga y confianza se aplican).
- «Jugar solo puntos decisivos», charla táctica en descansos, cánticos corales con audio, copa por países, salón de la fama, récords amplios y academia funcional.
- Misiones secundarias de la historia con prueba jugable (hoy se resuelven con un clic) y estadísticas del partido en el post-partido inmersivo.
- Al crear el sucesor no se reinicia por completo la inmersión (nombre/trofeos/mensajes del retirado).
- Entrenamientos jugables: los 13 minijuegos existen con récords y 3 estrellas, pero el calentamiento previo al partido sigue siendo un minijuego de timing de 3 pulsaciones.

### Multijugador online, P2P y ranked
- **Cloudflare real**: Worker desplegado con GitHub Actions en https://arcade-tennis-online.nade4codaw.workers.dev y salud verificada desde el runner (`/api/salud`). La partida online completa se verificó en navegador contra `wrangler dev` local; desde el PC de desarrollo `workers.dev` no fue alcanzable por timeout de red, así que no se repitió la partida completa contra el Worker de producción (sí la comprobación HTTP desde GitHub Actions).
- **Cuentas vinculadas** (OAuth/email): no implementadas; se juega como invitado con id local y apodo. El ELO online se asocia a ese id de navegador (sin anti-smurf fuerte).
- **Ranked online**: el flujo de actualización de ELO en el lobby está implementado y el endpoint `/resultado` existe, pero no se ha podido completar una partida ranked `pro` entera en la prueba automatizada local (sí emparejamiento, sala, snapshot y ranking). El ranked local con Supabase opcional sigue disponible.
- **Reconexión**: funciona por token mientras la Durable Object siga viva; si Cloudflare la reinicia tras perderse ambos sockets y expirar los 45 s de gracia, la partida en curso no se reanuda (no hay replay persistente de inputs).
- **Dobles en emparejamiento mundial**: el matchmaking global es individuales; dobles solo en salas privadas.
- **Social online**: no hay amigos, revancha automática en la misma sala, emotes, espectadores, torneos entre amigos ni rey de la pista. El P2P mantiene códigos SDP manuales sin PeerJS.
- **P2P**: sin reconexión automática, revancha en la misma sala, emotes, espectador, torneo entre amigos ni rey de la pista.
- **Logros/reto diario/cosméticos**: 11 logros, reto diario determinista, cosméticos de color de raqueta/cinta y álbum de 249 rivales; faltan más cosméticos (ropa/zapatillas), estadísticas históricas detalladas y recompensa económica concreta del reto diario.
- **Táctil**: controles táctiles en pantalla y reasignación de teclado implementados; no probados en dispositivo táctil real. El modo daltónico usa paleta/bordes, no patrones por tipo de daltonismo.

## Verificado en navegador

- Menú principal con acceso a **Multijugador Online** y P2P; pantalla online sin servidor y con URL local.
- Partida rápida online y sala privada entre dos pestañas contra `wrangler dev`: emparejamiento/unión por código, ambos listos, inicio, saque con teclado sintético, falta, resultado espejado (Victoria 1-0 / Derrota 0-1), Continuar al menú, sin errores de consola.
- Panel de depuración oculto: `F9` lo muestra con 5 sliders.
- Flujos previos mantenidos: partido rápido, ranked local, minijuegos, logros, álbum, ajustes.
- `npm run lint`, `npm run typecheck`, `npm test` (115 tests) y `npm run build`; en `server/`: `npm run typecheck`.
- Workflows en GitHub Actions: `Deploy Online Server (Cloudflare Workers)` con despliegue real + health check `{"ok":true,"servicio":"arcade-tennis-online","version":1}` y `CI & Deploy to GitHub Pages` con el bundle nuevo (contiene la URL del Worker, modo online, passing y panel debug).

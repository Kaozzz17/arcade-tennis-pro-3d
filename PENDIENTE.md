# PENDIENTE — Arcade Tennis Pro (Retro Slam Edition)

Estado de esta iteración: lint, typecheck, **146 tests** y build de producción en verde. Verificado en navegador con Chromium: menú principal rediseñado, creación de Carrera Retro, hub, calendario/inscripción, inicio de partido Retro, auto-run, saque con gesto pointer, toque sobre la parte superior de la bola (topspin con contador de misión), final forzado de partido, pantalla de resumen, entrevista con barra de timing, dilema/hub y minijuego de dianas renderizando en canvas. Sin errores de consola.

## Implementado en esta iteración (rediseño Retro Slam)

### Gráficos
- Renderer pixel art 640×360 con CSS responsive a pantalla completa cuantizado a `devicePixelRatio`, `imageSmoothingEnabled = false` e `image-rendering: pixelated`; `touch-action: none` en el canvas.
- Temas de superficie con más contraste: dura azul intensa, tierra cálida, hierba con franjas marcadas; líneas blancas nítidas.
- Polvo de arcilla al botar y al deslizar/frenar sobre tierra; destello central y anillo nítido en el bote; sombra de bola proyectada según su altura real.
- Splash de impacto diferenciado por golpe (colores propios para plano, topspin, slice, globo, dejada, passing, volea, smash, especial) y refuerzo blanco más grande en punto clutch perfecto.
- Vida de estadio: juez de silla, jueces de línea, recogepelotas (dos agachados junto a la red), bolsa de tenis, botella, toalla, banquillos, cámaras y vallas publicitarias; gradas fuera de la pista.
- Indicador pointer dibujado en canvas: corona de zona de contacto alrededor de la bola (zonas dorada/azul/rosa/centro y etiqueta del golpe), línea de arrastre pull-back, círculo de origen, barra de potencia y mirilla del punto de destino.
- Bola clutch algo más pequeña (factor visual y físico) con Concentración del receptor ampliando el margen.

### Jugabilidad
- Auto-run del jugador humano hacia la trayectoria real de la bola (usa Velocidad, Físico, energía y superficie); el swipe arriba fuera de la bola permite subir manualmente a la red.
- Controles unificados Pointer Events (ratón/táctil): pull-back para cargar, arrastre horizontal para apuntar, toque por zonas para topspin/slice/dejada/plano, swipe arriba sobre la bola para globo; saque con el mismo gesto (mantener/soltar en el redondel, arrastrar para apuntar y zona para efecto). Teclado se mantiene como alternativa; **Gamepad eliminado/desactivado**.
- Energía real en partido: stamina amarilla (&lt;55) rinde al 75% y roja (&lt;25) al 50% en potencia, velocidad y efecto (multiplicador directo sobre velocidad final y spin; movilidad y precisión también escaladas).
- Atributos reetiquetados a los 5 de Retro Slam manteniendo claves Zod: Potencia (pot), Efecto (pre: spin + precisión), Concentración (saq: saque + clutch), Velocidad (vel), Físico (res: menos coste de stamina y más regeneración).
- Momentos clutch (`esMomentoClutch`): bola de partido, break point, tie-break o 40-40; velocidad +12% base y radio -12% base, mitigados por la Concentración media del equipo receptor (`getFactorVelocidadClutch`, `getFactorRadioClutch`).
- Transiciones de punto más rápidas (setup 0.12 s, punto 0.85 s, fin de partido 1.25 s, faltas/let 0.7 s).
- Contadores de misión en `MatchStats` (`topspins`, `lobs`, `matchPointsSaved`) y contrapié/contra que se mantienen de la iteración anterior.

### Menús y UI
- Menú principal directo: Jugar rápido, Carrera · Camino al Nº1, Multijugador · Online y P2P, Entrenamiento, Ajustes; accesos secundarios a Historia, Ranked local, Logros, Álbum, Controles, Casa/Carrera clásica y Ranking ATP.
- Nuevo tema `src/styles/retro.css`: paneles oscuros inclinados, acento personalizable (`--ui-accent`), botones grandes táctiles y rejillas responsive para móvil.
- Ajustes: sonidos/música, calidad, cámara, **partidos cortos / menos sets**, **modo difícil**, **repeticiones del mejor punto**, **color de interfaz**, ayudas, accesibilidad (CRT, textos grandes, daltónico, quitar temblor/destellos). Eliminado el toggle de mando.
- HUD de partido sin aviso de mando: píldora con ayuda de controles pointer y botones táctiles de Ojo de Halcón, Cámara, Audio y Pausa.
- Pantalla «Cómo jugar» reescrita para ratón/táctil (sin columna Gamepad).
- Multijugador acoplado al nuevo estilo: hub con tarjeta destacada de Online (Cloudflare) y tarjetas P2P (Host/Invitado) con los mismos callbacks de siempre.

### Modo Carrera Retro Slam (`src/career/retro.ts` + `src/ui/carreraRetroUi.ts`)
- Guardado propio `arcade_tennis_carrera_retro_v1` con versión 1 y saneado tolerante; sin tocar `schemas.ts` ni `migrateSave`.
- Hub con monedas, energía, felicidad, seguidores/nivel de estrella (1-5), ranking/puntos, bebidas y torneo activo.
- Calendario Race: 10-11 torneos por temporada (250, 500 y Grand Slam), cuota, premio, puntos, nº de rivales, rondas, energía de viaje y dificultad; inscripción con validaciones; temporadas de 40 semanas con archivo histórico al superar la semana 40.
- Descanso con minijuego de bebida energética (recupera 35% o 48% + bebida/monedas si aciertas) y avance de semana.
- Contactos (Familia, Amigos, Pareja): 25% de energía por un minijuego de timing; sube felicidad, da XP y bebida si aciertas.
- Entrenamiento con 4 minijuegos jugables en canvas (dianas con combo x2, voleas en la red, saques, slices): 40% de energía, XP, seguidores y subida permanente del atributo asociado.
- Equipamiento: catálogo de raquetas, zapatillas y ropa con bonus de stats y seguidores; desgaste de 1 punto por partido y pérdida total de bonus al llegar a 0.
- Lifestyle por niveles (x1, x1.5, x2, x3 seguidores) y panel de redes (seguidores, publicaciones, ganados, multiplicador).
- Patrocinios con requisitos de rondas/seguidores, pago inicial, bono por evento ganado, duración en eventos y bloqueo de contratos simultáneos.
- Entrenadora con 3 misiones (5 topspins, 3 globos, salvar 1 punto de partido) que progresan en partido y dan XP/monedas/bebida.
- Entrevista post-partido con barra de timing (amarillo genial, verde bien, blanco sosa, rojo desastre) y dilemas aleatorios con dos opciones y efectos.
- Bebidas energéticas compradas solo con monedas del juego (+40% energía); sin anuncios ni pagos reales.
- Estadísticas de temporada y carrera total (edad, temporadas, torneos jugados/ganados, finales, victorias/derrotas, títulos y puntos por superficie, dinero, seguidores máximos) e historial de temporadas.
- Partidos de torneo con confianza inicial según felicidad, stamina inicial igual a la energía de carrera (amarillo/rojo reales), formato según ajuste de partidos cortos y modo difícil.

## Regla de multijugador: qué se tocó y qué quedó intacto

- **Intactos**: `src/core/red.ts` (WebRTC, códigos, validación y protocolo), `src/core/online.ts` (cliente WebSocket/HTTP), `src/types/online.ts` (contrato de mensajes), `server/` (Worker + Durable Objects), `src/engine/sincronizacion.ts` (snapshots/espejo/interpolación), `src/career/schemas.ts` y `migrateSave` en `src/career/carrera.ts`.
- **Acoplados**: `src/main.ts` (mismos callbacks y flujos de sala; los partidos online/P2P usan ahora el mismo HUD, renderer, input pointer y auto-run del motor), `src/ui/pantallas.ts` (hub multijugador con el nuevo estilo y acceso a Online/P2P), `src/ui/hud.ts` y `src/render/renderer2d.ts`.
- El motor (`src/engine/partido.ts`, `ia.ts`, `physics.ts`) es compartido por cliente y servidor: los cambios de jugabilidad (auto-run, energía, clutch, contadores de misión) aplican también a P2P/online de forma determinista sin cambiar mensajes ni protocolo. `GameInputState` conserva los campos `gamepadConnected`/`gamepadName` (siempre false/'') para que la validación existente siga aceptando los mensajes.

## Pendiente / no implementado

- **Partidas online reales tras el rediseño**: la lógica no se tocó, pero no se repitió una partida online/P2P completa entre dos pestañas tras el cambio de controles pointer (sí se probaron en la iteración anterior y pasan los tests de `red.test.ts`). Recomendado probar una sala privada online y una P2P antes de dar por cerrado el multijugador en producción.
- **Gamepad**: eliminado del input, HUD, ajustes y tutorial; `GameSettings.gamepadEnabled` y los campos de `GameInputState` se conservan solo por compatibilidad de esquema/protocolo.
- **Carrera Retro**: los minijuegos son procedurales y breves; no hay dobles ni categorías adicionales en la carrera Retro ni mercado de fichajes; los torneos se resuelven en cuadro simplificado por rondas (sin cuadro visual completo); no hay retiro/sucesor dentro de la carrera Retro (sigue existiendo en la casa clásica).
- **Carrera clásica, casa inmersiva e historia**: conservan los pendientes ya listados en iteraciones anteriores (árbol de habilidades por ramas, equipo completo, mundo vivo ampliado, misiones secundarias jugables, etc.); no se han empeorado y siguen accesibles desde el menú.
- **Multijugador**: siguen pendientes cuentas vinculadas, amigos, revancha online, espectadores, emotes y torneos; el Worker real está desplegado en https://arcade-tennis-online.nade4codaw.workers.dev y su salud se comprobó desde GitHub Actions, no se ha desplegado nada nuevo de servidor en esta iteración.
- **Técnicas arcade**: siguen existiendo en partido rápido/carrera/historia clásica; la Carrera Retro y online/ranked las desactivan.
- **Rendimiento móvil real**: los controles pointer y el layout responsive se han probado con eventos sintéticos y ventana de escritorio; falta prueba en dispositivo táctil físico.

## Verificación

- `npm run lint` ✅
- `npm run typecheck` ✅
- `npm test` → 13 archivos, **146 tests** ✅
- `npm run build` ✅
- Navegador (Vite dev + Chromium): menú, Carrera Retro (crear, hub, calendario, inscribir, jugar), saque pointer, auto-run, toque superior de bola → topspin y contador, final de partido → resumen → entrevista → hub, minijuego de dianas, sin errores de consola.

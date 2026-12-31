# ARCADE TENNIS PRO 2D — El Último Set

Juego de tenis **arcade 2D de perspectiva broadcast/isométrica estilizada** (HTML5 Canvas 2D HiDPI) con **TypeScript estricto**, **Vite**, **Zod**, **Web Audio API procedural**, **Gamepad API** y **multijugador P2P con WebRTC nativo**. Sin backend, sin assets externos con copyright y listo para **GitHub Pages**.

Inspirado en la jugabilidad y el ritmo de **Tiebreak / TopSpin 2K25** (peloteo pesado, saque con redondel, timing permisivo cerca del verde, fatiga real), en los modos carrera de **FIFA / Football Manager / NBA 2K** (hub diegético, relaciones, economía de gira, prensa, mundo vivo, legado) y en las habilidades de **Inazuma Eleven** (barra de Espíritu, triángulo elemental, técnicas con nombre, choque de técnicas y evolución por uso).

## Contenido

- **Peloteo 2D estilo Tiebreak**: pista 2.5D en trapecio con sombra nítida de la bola, marcador de bote previsto, 3 superficies procedurales (Dura azul ATP, Tierra batida con polvo y marcas, Hierba con franjas segadas), golpes Plano, Topspin, Slice, Globo y Dejada, **medidor de timing estirado** (visible solo en peloteo) y **saque 100 % Tiebreak** (solo el redondel que se cierra sobre la bola; si se cierra del todo, saque tardío penalizado).
- **Cuerpo y mente**: estamina con fatiga real por sprints/cargas, confianza, molestias, fatiga de gira y nervios en puntos decisivos.
- **Triple control**: teclado, ratón (puntería + clics + rueda para elegir golpe) y mando con Gamepad API (mapeo estándar, deadzone e indicador «Mando conectado»).
- **Habilidades arcade originales (8 técnicas)**: Meteoro Carmesí, Serpiente Esmeralda, Huracán Fantasma, Muralla de Hielo, Paso Relámpago, Red Espejo, Trueno Vertical y Luna Falsa. Barra de Espíritu, triángulo Fuego > Bosque > Viento > Fuego, coste, nivel, evolución por uso, animación corta saltable con Enter, **choque de técnicas** con minijuego de pulsación, **combos de dobles** según la química de la pareja y **regla competitiva** (desactivadas en P2P; opcionales en partido rápido y carrera).
- **Modo Historia «EL ÚLTIMO SET»**: 5 capítulos, diálogos con **retratos pixel art procedurales**, decisiones con consecuencias, misiones secundarias, jefes con técnicas propias, 3 finales alternativos y salto del personaje al modo carrera.
- **Carrera Inmersiva**: hub diegético (habitación con móvil, calendario, vitrina de trofeos, armario, patrocinios, viajes/hotel, radio del circuito y legado), secuencia previa al partido (viaje → vestuario → **calentamiento jugable** → salida a pista → presentación del locutor), y posterior (rueda de prensa con decisiones, portada de periódico, redes ficticias y **repetición del mejor punto**). Durante el partido: público que corea tu nombre, entrenador que gesticula y rival que se pica, se frustra o rompe la raqueta.
- **Vida de tenista**: dinero, billetes, hoteles, sueldo del equipo, patrocinios con exigencias, relaciones (entrenador, familia, mejor amigo, rival, prensa), mundo vivo con ascensos, caídas, lesiones, retiradas y promesas, y **legado** (al retirarte entrenas a tu sucesor, que hereda una técnica).
- **Modo Carrera ATP** clásico (40 semanas, 6 categorías, dobles, raquetas, mejoras, fisio, ranking). **Persistencia Zod** con migración v2→v3 intacta para la carrera.
- **Multijugador P2P** con `RTCPeerConnection` + `RTCDataChannel` y códigos base64url (sin backend).
- **Audio procedural Web Audio**: impacto según golpe/timing, bote según superficie, roce de red, chirrido de zapatillas, público, técnicas, choque y UI.

## Controles

| Acción | Teclado | Ratón | Mando (estándar) |
| --- | --- | --- | --- |
| Moverse / apuntar saque | `WASD` / Flechas | — | Stick izquierdo / D-Pad |
| Sprint | `SHIFT` | — | `LT` / `RT` |
| Golpe Plano / Smash (mantener y soltar en verde) | `J` | Clic izquierdo | `A` |
| Golpe con puntería | — | Clic izquierdo (apunta con el cursor) | — |
| Liftado (Topspin) | `K` | Clic derecho | `B` |
| Cortado (Slice) | `S/↓` + `K` | Rueda hasta Slice + clic izq. | `↓` + `B` |
| Globo (Lob) | `L` | Rueda hasta Globo + clic izq. | `Y` |
| Dejada (Drop) | `S/↓` + `L` | Rueda hasta Dejada + clic izq. | `↓` + `Y` |
| Elegir golpe del clic izquierdo | — | Rueda del ratón (cicla Plano, Topspin, Slice, Globo, Dejada) | — |
| Estirada acrobática | `E` | — | `RB` |
| Elegir técnica arcade (ranuras 1-3) | `1` / `2` / `3` | — | — |
| Ciclar técnica equipada (individuales) | `Q` | — | `Back` / `Select` |
| Lanzar técnica / cargar técnica de saque | `ESPACIO` | — | `LB` |
| Saltar animación corta de técnica | `Enter` | — | — |
| Orden dobles / Saque y volea | `Q` (dobles o saque) | — | `Back` / `Select` |
| Cambiar cámara (Pro / Broadcast / Baja) | `V` | — | `L3` |
| Ojo de Halcón | `C` | — | `R3` |
| Silenciar / Pausa | `M` / `ESC` | — | — / `Start` |

### Saque Tiebreak y choque de técnicas

- **Saque**: mantén pulsado un botón de golpe para lanzar la bola y suéltalo cuando el aro que se cierra sobre la bola toque la zona verde. Durante el saque no se muestra el medidor de peloteo. Si el aro se cierra del todo, el saque sale automáticamente como tardío y penalizado.
- **Choque de técnicas**: si lanzas o respondes a una técnica mientras la técnica rival está en vuelo, se congela el partido y salta un duelo de pulsaciones (`ESPACIO` / clic izquierdo / `A` / `LB`). Gana quien llene antes su barra; la ventaja elemental y el nivel de la técnica inclinan el duelo.

## Arquitectura

```text
src/
├── main.ts                 # Bucle rAF, orquestación de partido, historia, inmersión y P2P
├── types/game.ts           # Contrato compartido de tipos
├── core/                   # constants (ITF), input (teclado/ratón/mando), audio (Web Audio), red (WebRTC)
├── engine/                 # partido.ts, physics.ts, ia.ts, timing.ts, saque.ts (motor puro determinista)
│   ├── arcade.ts           # Espíritu, técnicas, triángulo elemental, choque y combos de dobles
│   └── partidaArcade.ts    # Coordinador partido + habilidades arcade (efectos, IA, choque)
├── render/                 # renderer2d.ts (Canvas 2D HiDPI), replay2d.ts (repetición del mejor punto)
├── career/                 # carrera.ts (ATP Top 100) + immersion.ts (vida, relaciones, mundo, legado)
├── story/                  # historia.ts (5 capítulos, escenas, decisiones, finales) y guardado Zod
├── ui/                     # pantallas, hud, drills, historiaUi, retratos pixel art, inmersionUi, casaUi
└── styles/                 # tokens, style, menus e inmersion (pista 2D, historia, inmersión y casa)
tests/                      # Vitest: carrera, reglas, IA, red, input, saque, arcade, historia, inmersión
```

## Scripts

```bash
npm ci                 # Instalación reproducible (CI)
npm run dev            # Servidor de desarrollo Vite
npm run lint           # ESLint sobre src y tests
npm run typecheck      # tsc --noEmit
npm test               # Vitest (una pasada)
npm run build          # Build de producción (base './' para GitHub Pages)
npm run preview        # Vista previa del build
npm run build:single   # Build en un único archivo HTML
npm run format         # Prettier
```

En Windows/PowerShell usa `npm.cmd` si la política de ejecución bloquea `npm.ps1`.

## Despliegue

`.github/workflows/deploy.yml` ejecuta `lint → typecheck → test → build` y publica `dist/` en GitHub Pages en cada push a `main`. `vite.config.ts` usa `base: './'` para que los assets funcionen bajo la subruta de Pages.

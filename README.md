# ARCADE TENNIS PRO 2D — El Último Set

Juego de tenis **arcade 2D pixel art** para navegador, con **TypeScript estricto**, **Vite**, **Zod**, **Web Audio API procedural**, **Gamepad API** y **multijugador P2P con WebRTC nativo**. Sin backend obligatorio, sin assets externos con copyright y listo para **GitHub Pages**.

**Enlace jugable:** https://kaozzz17.github.io/arcade-tennis-pro-3d/

![Menú principal](docs/capturas/menu.png)

## Novedades de esta versión

- **Dirección artística pixel arcade**: canvas interno de **640×360** escalado por enteros con `image-rendering: pixelated`, paleta coherente, paneles con borde grueso, sombras duras, tipografía monoespaciada retro, filtro CRT opcional y transiciones cortas.
- **Pista viva**: público pixelado animado (con ola en puntos calientes), juez de silla, recogepelotas, jueces de línea, banquillos, cámaras de TV, marcador auxiliar, vallas con marcas ficticias (Espíritu, Cafés Faro, Raquetas Kestrel, Clínica Sol, Neo Saque, Racquet Zen, Cítrico FC).
- **7 escenarios visuales**: Pista Dura, Tierra Batida, Hierba, **Pista de Hielo, Azotea, Playa** y **Estadio Nocturno**; climas **despejado, viento, lluvia, hojas**.
- **Personajes pixelados con contorno oscuro y cabezones**: poses de reposo, carrera, deslizamiento, estirada, carga, saque, derecha/revés, globo, dejada, volea, remate, celebración y cansancio; cinta, zapatillas y raqueta con color cosmético.
- **Bola**: sombra, estela según efecto, **aplastamiento al botar**, anillo de marca de bote y chispas de golpe perfecto.
- **5 dificultades** (Novato, Estándar, Pro, Experto, Leyenda) y **formatos nuevos**: Tie-break a 7 y Muerte súbita (1 punto).
- **Mutadores**: Bola gigante y Gravedad lunar (física real en el motor).
- **13 minijuegos** con récords, 3 estrellas por prueba y bonus de atributo.
- **Ranked local** con ELO, 7 divisiones (Bronce → Leyenda), temporadas, historial y clasificación; cliente Supabase opcional preparado.
- **Logros, reto diario determinista, cosméticos y álbum de 249 rivales ficticios**.
- **Música chiptune original** procedural (menú, partido, decisivo e historia) y vibración de mando opcional.
- **Accesibilidad y control**: controles táctiles en pantalla, teclas reasignables, textos grandes, modo daltónico, quitar temblor/destellos, marcador de bote activable y filtro CRT.
- **Datos 100 % originales**: se sustituyeron los nombres reales de tenistas y torneos por una cantera ficticia de 250 tenistas y torneos propios (Gran Torneo del Sol, Gran Torneo de Arcilla, Gran Torneo de los Jardines, Gran Torneo de las Luces, Masters de Valdeluz, Tierra Roja, Lagos y Dragón, Finales del Circuito).

![Partido en Playa](docs/capturas/partido-playa.png)

## Contenido

- **Peloteo 2D estilo Tiebreak**: pista 2.5D en trapecio, 3 superficies de juego (Dura, Tierra, Hierba) + 4 escenarios visuales extra, golpes Plano, Topspin, Slice, Globo, Dejada, Volea, Smash y Especial; saque Tiebreak con redondel; marcador de bote previsto (activable).
- **Habilidades arcade originales (8 técnicas)**: Meteoro Carmesí, Serpiente Esmeralda, Huracán Fantasma, Muralla de Hielo, Paso Relámpago, Red Espejo, Trueno Vertical y Luna Falsa. Barra de Espíritu, triángulo Fuego > Bosque > Viento > Fuego, coste, nivel, evolución por uso, animación corta saltable con Enter, choque de técnicas con minijuego de pulsación, combos de dobles según química. Desactivadas en P2P y ranked; opcionales en partido rápido y carrera.
- **Modo Historia «El Último Set»**: 5 capítulos, 29 escenas, 8 decisiones, 16 partidos (12 con técnicas de jefe), 5 misiones secundarias, 3 finales y salto del personaje a la carrera.
- **Carrera Inmersiva**: casa con móvil, calendario, vitrina, armario, patrocinios, viajes/hotel, radio del circuito y legado; secuencia viaje → vestuario → calentamiento → pista → locutor; post-partido con rueda de prensa, portada, redes y repetición del mejor punto.
- **Carrera ATP clásica** (250 tenistas ficticios, 40 semanas, 6 categorías, dobles, raquetas, mejoras, fisio, ranking, cuadros). Esquemas Zod y migración v2→v3 intactos.
- **Multijugador P2P** con `RTCPeerConnection` + `RTCDataChannel` y códigos base64url (sin backend): host autoritativo, interpolación, ping y aviso de desconexión.
- **Ranked**: ver más abajo.

## Minijuegos (13)

| Minijuego | Atributo | Cómo se juega |
| --- | --- | --- |
| Diana móvil | +PRE | Clic/toque sobre la diana en movimiento |
| Muro infinito | +RES | Golpea cuando la bola cruce la franja verde |
| Portero de saques | +SAQ | Espacio/clic cuando el marcador cruce la zona verde |
| Home run | +POT | Batear al cruzar el aro de impacto |
| Vóley sin que toque tu suelo | +VEL | Devuelve antes de que caiga al suelo |
| Canasta | +PRE | Lanza cuando la flecha apunte al aro |
| Bolos con saques | +SAQ | Suelta el saque en el centro de la zona |
| Golf-tenis | +PRE | Detén la barra de potencia en el punto exacto |
| Rompebloques | +POT | Destruye todos los bloques con clics |
| Curling con dejadas | +PRE | Mantén, suelta en el centro y desliza a la casa |
| Billar de rebotes | +PRE | Apunta y rebota en las bandas |
| Pádel con paredes | +VEL | Mueve la pala y devuelve antes de la pared |
| Jefe lanzapelotas | +VEL | Cambia de carril para devolver las ráfagas |

Cada minijuego guarda récord, muestra estrellas (1★/2★/3★) y en carrera aporta dinero solo al superar la marca personal y mejora el atributo asociado.

![Minijuegos](docs/capturas/minijuegos.png)
![Billar de rebotes](docs/capturas/minijuego-billar.png)

## Ranked, logros y reto diario

- **Ranked local**: ELO inicial 1000, K=40 en las 10 primeras partidas y K=32 después, divisiones Bronce (0), Plata (850), Oro (1100), Platino (1350), Diamante (1600), Maestro (1850) y Leyenda (2100). Reinicio suave de temporada cada trimestre. Estadísticas igualadas y sin técnicas.
- **Ranked online opcional**: `src/core/rankedRemoto.ts` envía resultados a Supabase si configuras URL + anon key pública en `localStorage` (`arcade_tennis_ranked_remoto_v1`). Instrucciones, SQL con RLS y límites anti-trampas honestos en [`docs/RANKED_ONLINE.md`](docs/RANKED_ONLINE.md) y [`docs/supabase_ranked.sql`](docs/supabase_ranked.sql). Sin credenciales, todo funciona en local.
- **Logros** (11): partidos, victorias, aces, golpes perfectos, técnicas, minijuegos, ranked, álbum e historia. Desbloquean cosméticos de color.
- **Reto diario**: configuración determinista por fecha (superficie, escenario, formato, dificultad, mutador y técnicas). Ganar lo marca como completado.
- **Álbum de rivales**: 249 tenistas ficticios con país, estilo y personalidad; se descubren al enfrentarlos.

![Ranked](docs/capturas/ranked.png)
![Logros y reto diario](docs/capturas/logros.png)

## Controles

| Acción | Teclado por defecto | Ratón / táctil | Mando (estándar) |
| --- | --- | --- | --- |
| Moverse / apuntar saque | `WASD` / Flechas | Cruceta táctil | Stick izquierdo / D-Pad |
| Sprint | `Shift` | Botón SPRINT | `LT` / `RT` |
| Golpe Plano / Smash (mantener y soltar) | `J` | Clic izquierdo / botón PLANO | `A` |
| Golpe Liftado (Topspin) | `K` | Clic derecho / botón LIFTADO | `B` |
| Golpe Cortado (Slice) | `U` | Botón CORTE | `X` |
| Globo (Lob) | `L` | Botón GLOBO | `Y` |
| Dejada | `S/↓` + `L` | — | `↓` + `Y` |
| Elegir golpe del clic izquierdo | — | Rueda del ratón (Plano, Topspin, Slice, Globo, Dejada) | — |
| Estirada acrobática | `E` | Botón ESTIRA | `RB` |
| Técnicas (ranuras 1-3) | `1` / `2` / `3` | Botón TÉCNICA | — |
| Ciclar técnica / orden dobles | `Q` | Botón ORDEN | `Back` / `Select` |
| Lanzar técnica / cargar saque | `ESPACIO` | Botón TÉCNICA / PLANO | `LB` |
| Saltar animación de técnica | `Enter` | — | — |
| Cambiar cámara | `V` | — | `L3` |
| Ojo de Halcón | `C` | — | `R3` |
| Silenciar / Pausa | `M` / `ESC` | Botones HUD | — / `Start` |

Todas las teclas de acción se pueden **reasignar** en Ajustes → Controles reasignables. Los controles táctiles se activan en Ajustes → Controles táctiles (o `body.tactil-on`).

### Saque Tiebreak y choque de técnicas

- **Saque**: mantén pulsado un botón de golpe para lanzar la bola y suéltalo cuando el aro que se cierra sobre la bola toque la zona verde. Si el aro se cierra del todo, el saque sale tardío y penalizado.
- **Choque de técnicas**: si lanzas o respondes a una técnica mientras la técnica rival está en vuelo, se congela el partido y salta un duelo de pulsaciones (`ESPACIO` / clic izquierdo / `A` / `LB`). Gana quien llene antes su barra; la ventaja elemental y el nivel de la técnica inclinan el duelo.

![Ajustes y accesibilidad](docs/capturas/ajustes.png)

## Arquitectura

```text
src/
├── main.ts                 # Bucle rAF, orquestación de partido, historia, inmersión, ranked y P2P
├── types/game.ts           # Contrato compartido de tipos
├── core/
│   ├── constants.ts        # Balance central, superficies, formatos, dificultades, escenarios y climas
│   ├── input.ts            # Teclado reasignable, ratón, mando, botones virtuales y vibración
│   ├── audio.ts            # SFX Web Audio + secuenciador chiptune procedural
│   ├── red.ts              # WebRTC nativo y protocolo P2P
│   ├── ranked.ts           # ELO, divisiones, temporadas, historial y clasificación local
│   ├── rankedRemoto.ts     # Cliente Supabase opcional (REST)
│   ├── meta.ts             # Logros, reto diario, álbum y cosméticos
│   └── preferencias.ts     # CRT, accesibilidad, teclas, música y cosméticos
├── engine/                 # partido.ts, physics.ts (Magnus determinista + mutadores), ia.ts, timing.ts, saque.ts, arcade.ts, partidaArcade.ts, sincronizacion.ts
├── render/                 # renderer2d.ts (pixel art 640×360), replay2d.ts
├── career/                 # carrera.ts, tenistas.ts (cantera ficticia), inmersion.ts, esquemaInmersion.ts, schemas.ts
├── story/                  # historia.ts (5 capítulos, escenas, decisiones, finales), guardado.ts
├── ui/                     # pantallas.ts, hud.ts, drills.ts (13 minijuegos), historiaUi.ts, retratos.ts, inmersionUi.ts, casaUi.ts
└── styles/                 # tokens.css, style.css, menus.css, inmersion.css, pixel.css
tests/                      # Vitest: carrera, reglas, IA, red, input, saque, arcade, historia, inmersión, extras
docs/                       # Capturas, ranked online y SQL de Supabase
```

Flujo de dependencias: `main.ts` conecta `ui/` ↔ `engine/` ↔ `render/`, apoyándose en `core/` y `career/`. `types/game.ts` es el contrato compartido.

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

## Estado y pendientes

Consulta [`PENDIENTE.md`](PENDIENTE.md) para la lista honesta de lo que queda por hacer (passing/contra, cambio de lado, dos bolas/portales, 2v2 local con dos humanos, árbol de habilidades, equipo completo, extras P2P, tabla global de ranked en pantalla, etc.).

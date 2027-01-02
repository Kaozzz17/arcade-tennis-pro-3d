# ARCADE SLAM — Carrera de tenis retro

Juego de tenis **arcade 2D pixel art** para navegador, rediseñado con la esencia rápida, limpia y profunda de **Retro Slam Tennis**: controles unificados de **ratón y táctil (Pointer Events, sin Gamepad)**, carrera adictiva por el Nº1, torneos, entrenamientos jugables, patrocinios, entrevistas y gráficos retro de alto contraste. **TypeScript estricto**, **Vite**, **Zod**, **Web Audio API procedural**, **multijugador P2P con WebRTC nativo** y **multijugador online global autoritativo** con **Cloudflare Workers + Durable Objects** (carpeta [`server/`](server)). Sin assets externos con copyright y listo para **GitHub Pages**.

**Enlace jugable:** https://kaozzz17.github.io/arcade-tennis-pro-3d/

> **Multijugador online**: el cliente funciona sin servidor (modo offline + P2P). Para partida rápida mundial, ranked global con ELO en servidor y salas por código, el Worker de este repositorio está desplegado en **https://arcade-tennis-online.nade4codaw.workers.dev** y su URL se inyecta en el build mediante la variable `VITE_ONLINE_URL`. También puedes pegar otra URL en la pantalla **Multijugador Online**. Guía paso a paso: [`docs/ONLINE_CLOUDFLARE.md`](docs/ONLINE_CLOUDFLARE.md).

![Menú principal](docs/capturas/menu.png)

## Novedades de esta versión (rediseño Retro Slam)

- **Controles unificados de ratón y táctil (Pointer Events)**: el tenista corre solo hacia la bola; mantén y arrastra hacia atrás para cargar potencia, mueve izquierda/derecha para apuntar y toca la bola para elegir efecto según la zona (arriba topspin, lados slice, abajo dejada, centro plano); desliza hacia arriba sobre la bola para globo o fuera de la bola para subir a la red. El saque usa el mismo gesto. **Gamepad desactivado** (los campos del protocolo se mantienen a false/'' para no romper P2P/online).
- **Jugabilidad Retro Slam**: energía real en partido (stamina amarilla &lt;55 rinde al 75%, roja &lt;25 al 50% en potencia, velocidad y efecto), momentos **clutch** (bola de partido, break point, tie-break y 40-40: bola más rápida y pequeña; la **Concentración** la ralentiza y amplía el margen), atributos **Velocidad, Potencia, Efecto, Físico y Concentración** con impacto real, auto-run natural y transiciones de punto más rápidas.
- **Gráficos retro de alto contraste**: pista dura azul intensa, tierra cálida con polvo al botar/deslizar, hierba con franjas marcadas y líneas nítidas; sombra de bola por altura, destello y anillo en el bote, impactos diferenciados por golpe (plano, topspin, slice, globo, passing, smash, especial y punto decisivo), corona de zona de contacto, línea de arrastre, barra de potencia y mirilla; bolsa, botella, jueces, recogepelotas agachados, cámaras y vallas; escalado responsive cuantizado a `devicePixelRatio` con `imageSmoothingEnabled = false`.
- **Interfaz principal vertical tipo consola portátil**: lanzador verde con rejilla de accesos, indicadores de energía y nivel de estrella, carrera abierta directamente por sección y modos clásicos conservados en «Más modos y opciones». La pista mantiene el formato vertical también en escritorio.
- **Modo Carrera Retro Slam** (nuevo, guardado propio versionado; los esquemas Zod de la carrera clásica quedan intactos): hub con monedas, energía, felicidad, seguidores/estrellas y ranking; Calendario Race con torneos 250/500/Grand Slam, cuota, premio, rivales y energía de viaje; Descanso con minijuego de bebida; Contactos (familia, amigos, pareja); Entrenamientos jugables (dianas x2, voleas, saques, slices); Equipamiento con desgaste; Lifestyle y Redes con multiplicadores; Patrocinios con pago inicial, bono y duración; misiones de entrenadora; entrevista post-partido con barra de timing y dilemas; bebidas compradas solo con monedas del juego; estadísticas históricas por temporada y carrera.
- **Multijugador online global (Cloudflare Workers + Durable Objects)**: servidor autoritativo en `server/` que simula el partido con el mismo motor determinista; emparejamiento mundial por región/nivel, **ranked online con ELO y clasificación en servidor**, salas privadas por código, reconexión por token, límite de mensajes y oferta de bot claramente identificado si no hay rivales. Pantalla propia **Multijugador Online** (perfil de invitado, URL del Worker, ranking, búsqueda, sala y código). El P2P WebRTC sin servidor se mantiene.
- **Golpe `passing` explícito** (tecla `I`, rueda del ratón o botón táctil) con perfil propio y **matriz de contras** entre golpes (passing/globo contra volea, cortado contra plano, liftado contra cortado, etc.), visible en el tutorial.
- **Contrapié real**: invertir la marcha a toda velocidad provoca resbalón y desequilibrio; golpear al lado contrario de la carrera del rival lo desequilibra.
- **Confianza por tipo de golpe, momentum, presión en punto de break y cambio de lado** (juegos impares y cada 6 puntos de tie-break) con avisos en HUD y descanso más largo.
- **IA con arquetipos** (cañonero, muro, sacador-volea, mago del efecto, velocista y jefe), uso de passing/globo contra rivales en la red y **aprendizaje de patrones ya golpeados** (nunca lee la intención antes del golpe).
- **Panel de depuración oculto**: `Ctrl+Shift+D` o `F9` abre sliders en vivo de velocidad de bola, gravedad, dispersión, error IA y regeneración de estamina (`src/core/debug.ts`).
- **Dirección artística pixel arcade**: canvas interno vertical, de 360 píxeles de ancho y alto adaptable en móvil, escalado con `image-rendering: pixelated`, paneles de alto contraste, sombras duras, tipografía monoespaciada retro y filtro CRT opcional.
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

- **Peloteo 2D estilo Tiebreak**: pista 2.5D en trapecio, 3 superficies de juego (Dura, Tierra, Hierba) + 4 escenarios visuales extra, golpes Plano, Topspin, Slice, Passing, Globo, Dejada, Volea, Smash y Especial; saque Tiebreak con redondel; marcador de bote previsto (activable); contras entre golpes y contrapié.
- **Habilidades arcade originales (8 técnicas)**: Meteoro Carmesí, Serpiente Esmeralda, Huracán Fantasma, Muralla de Hielo, Paso Relámpago, Red Espejo, Trueno Vertical y Luna Falsa. Barra de Espíritu, triángulo Fuego > Bosque > Viento > Fuego, coste, nivel, evolución por uso, animación corta saltable con Enter, choque de técnicas con minijuego de pulsación, combos de dobles según química. Desactivadas en P2P y ranked; opcionales en partido rápido y carrera.
- **Modo Historia «El Último Set»**: 5 capítulos, 29 escenas, 8 decisiones, 16 partidos (12 con técnicas de jefe), 5 misiones secundarias, 3 finales y salto del personaje a la carrera.
- **Carrera Inmersiva**: casa con móvil, calendario, vitrina, armario, patrocinios, viajes/hotel, radio del circuito y legado; secuencia viaje → vestuario → calentamiento → pista → locutor; post-partido con rueda de prensa, portada, redes y repetición del mejor punto.
- **Carrera ATP clásica** (250 tenistas ficticios, 40 semanas, 6 categorías, dobles, raquetas, mejoras, fisio, ranking, cuadros). Esquemas Zod y migración v2→v3 intactos.
- **Multijugador online global** en Cloudflare Workers + Durable Objects (`server/`): partida rápida por región/nivel, ranked con ELO en servidor, salas privadas por código, reconexión, bot de práctica avisado, clasificación mundial e historial de perfiles. **Ranked online** con estadísticas igualadas y sin técnicas; el **ranked local** sigue disponible sin conexión. Guía: [`docs/ONLINE_CLOUDFLARE.md`](docs/ONLINE_CLOUDFLARE.md).
- **Multijugador P2P** con `RTCPeerConnection` + `RTCDataChannel` y códigos base64url (sin backend): host autoritativo, interpolación, ping y aviso de desconexión. Su lógica interna (`src/core/red.ts`, protocolo y sincronización) no se ha modificado en el rediseño: solo se ha acoplado al nuevo menú, HUD y gráficos; los nuevos controles pointer producen el mismo `GameInputState` y los mismos mensajes.
- **Carrera Retro Slam** (`src/career/retro.ts` + `src/ui/carreraRetroUi.ts`): guardado propio `arcade_tennis_carrera_retro_v1` con saneado tolerante; la carrera clásica y su casa siguen accesibles desde el menú y conservan `CareerSaveV3Schema`, `LegacySaveV2Schema` y `migrateSave` sin tocar.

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
![Multijugador online](docs/capturas/online.png)

## Controles

### Controles finales de ratón y móvil (Pointer Events)

| Acción | Ratón / táctil |
| --- | --- |
| Correr hacia la bola | Automático según Velocidad, Físico y energía (el jugador se coloca solo) |
| Subir a la red | Deslizamiento rápido hacia arriba fuera de la bola (el jugador avanza ~1 s) |
| Cargar potencia (pull-back) | Mantener pulsado y arrastrar hacia abajo/atrás; la barra junto al dedo/cursor muestra la potencia |
| Apuntar | Mover izquierda/derecha mientras se arrastra; la mirilla marca el destino en la pista rival |
| Topspin | Tocar la parte superior de la corona de contacto de la bola (zona dorada) |
| Slice / cortado | Tocar el lateral izquierdo o derecho de la bola (zonas azules) |
| Dejada / backspin | Tocar la parte inferior de la bola (zona rosa) |
| Globo | Deslizar hacia arriba sobre la bola |
| Golpe plano | Tocar el centro de la bola |
| Saque | Mantener pulsado para lanzar, soltar en el verde del redondel; arrastrar en horizontal para apuntar y elegir zona para el efecto |
| Botones de HUD | Ojo de Halcón, Cámara, Audio y Pausa (táctiles, esquina inferior derecha) |

**Teclado (alternativa de escritorio)**: `WASD`/flechas mover, `J`/`K`/`U`/`L` plano/liftado/cortado/globo, `I` passing, `Shift` esprintar, `Espacio` técnica, `E` estirada, `Q` orden, `V` cámara, `C` Ojo de Halcón, `M` silenciar, `ESC` pausa, `F9` / `Ctrl+Shift+D` panel de balance oculto. Las teclas siguen siendo reasignables en Ajustes. **No hay soporte de mando/Gamepad**: se ignora aunque el navegador exponga un mando.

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
│   ├── online.ts           # Cliente WebSocket/HTTP del servidor Cloudflare
│   ├── debug.ts            # Balance en vivo del panel oculto (F9)
│   ├── meta.ts             # Logros, reto diario, álbum y cosméticos
│   └── preferencias.ts     # CRT, accesibilidad, teclas, música y cosméticos
├── engine/                 # partido.ts, physics.ts (Magnus determinista + mutadores), ia.ts (arquetipos + scout), timing.ts, saque.ts, arcade.ts, partidaArcade.ts, sincronizacion.ts
├── render/                 # renderer2d.ts (pixel art 640×360), replay2d.ts
├── career/                 # carrera.ts (clásica + migrateSave intactos), retro.ts (Carrera Retro Slam pura), tenistas.ts, inmersion.ts, esquemaInmersion.ts, schemas.ts (intacto)
├── story/                  # historia.ts (5 capítulos, escenas, decisiones, finales), guardado.ts
├── ui/                     # pantallas.ts, onlineUi.ts, carreraRetroUi.ts, hud.ts, drills.ts (13 minijuegos), historiaUi.ts, retratos.ts, inmersionUi.ts, casaUi.ts
├── styles/                 # tokens.css, style.css, menus.css, inmersion.css, pixel.css, retro.css
└── types/                  # game.ts (contrato del juego), online.ts (protocolo online)
server/                     # Worker + Durable Objects (SalaPartida y Lobby) con Wrangler — sin cambios en esta iteración
├── src/index.ts            # Servidor autoritativo, emparejamiento, ranked y clasificación
├── wrangler.toml           # Bindings SALA/LOBBY y migración de Durable Objects
└── package.json            # Dependencias y scripts propios (no afectan al build raíz)
tests/                      # Vitest: carrera, retro (Carrera Retro), retroSlam (energía/clutch/auto-run), reglas, IA, red, input pointer, saque, arcade, historia, inmersión, extras, mejoras
docs/                       # Capturas, ranked online (Supabase) y guía Cloudflare (ONLINE_CLOUDFLARE.md)
.github/workflows/          # deploy.yml (Pages) y deploy-server.yml (Cloudflare, opcional con secretos)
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

`.github/workflows/deploy.yml` ejecuta `lint → typecheck → test → build` y publica `dist/` en GitHub Pages en cada push a `main`. `vite.config.ts` usa `base: './'` para que los assets funcionen bajo la subruta de Pages. La variable opcional `VITE_ONLINE_URL` (Settings → Secrets and variables → Actions → Variables) inyecta la URL del Worker en el build.

`.github/workflows/deploy-server.yml` despliega `server/` en Cloudflare Workers si existen los secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`; si faltan, muestra un aviso y no falla. Instrucciones completas en [`docs/ONLINE_CLOUDFLARE.md`](docs/ONLINE_CLOUDFLARE.md).

### Probar el servidor online en local

```bash
cd server
npm install
npm run typecheck
npm run dev          # http://127.0.0.1:8787 (Wrangler + Durable Objects locales)
```

En el juego: **Multijugador Online → URL del Worker → `http://127.0.0.1:8787` → Guardar URL**. Abre dos pestañas para emparejar o jugar una sala privada.

## Estado y pendientes

Consulta [`PENDIENTE.md`](PENDIENTE.md) para la lista honesta de lo que queda por hacer (mutadores dos bolas/portales, 2v2 local con dos humanos, árbol de habilidades, equipo completo, extras P2P, cuentas vinculadas, etc.).

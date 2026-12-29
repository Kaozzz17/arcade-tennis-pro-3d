# ARCADE TENNIS PRO 3D

Videojuego de tenis arcade 3D en el navegador construido con **TypeScript estricto**, **Vite**, **Three.js**, **Zod**, **Web Audio API procedural** y **Gamepad API**. Diseñado para funcionar a 60 FPS sin depender de APIs externas ni assets con copyright, listo para desplegarse automáticamente en **GitHub Pages**.

## Características principales

- **Render 3D moderno con Three.js**: materiales PBR (`MeshStandardMaterial`), sombras suaves (`PCFSoftShadowMap`), iluminación hemisférica + direccional + relleno + rim, texturas procedurales con `CanvasTexture` (dura, tierra batida, hierba segada, red con alfa, vallas LED, marcador 3D vivo y pelota con costura), público instanciado animado (`InstancedMesh`), partículas y post-procesado Bloom opcional (`EffectComposer` / `UnrealBloomPass`).
- **Física determinista ITF**: dimensiones reglamentarias exactas, efecto lateral Magnus (`spinX`), botes y fricción diferenciados por superficie, huellas persistentes en tierra batida, catenaria de red con ondulación de impacto y raycast plano `Z=0`.
- **Mecánicas inspiradas en TopSpin, Tiebreak y Virtua Tennis**:
  - **Timing Meter dinámico** (Control Shot vs Power Shot, ventana `PERFECTO` con `+12% CON` y hitstop cinematográfico).
  - **Footwork y fatiga real**, **carga anticipada ("Charge Early")**, **Split-Step**, **deslizamientos en arcilla**, **estirada acrobática (`E`)** y **Saque y Volea (`Q`)**.
  - **Ojo de Halcón 3D** con 3 challenges por set, distancia en centímetros y repetición en cámara lenta.
  - **4 minijuegos World Tour** con combos `x2/x3` y récords persistentes en `localStorage`.
- **Modo Carrera Top 100 ATP**: calendario de 40 semanas, sistema rodante de 52 semanas (`pointLedger`), 6 categorías de torneo (`CHALLENGER`, `ATP 250`, `ATP 500`, `ATP 1000`, `GRAND SLAM`, `FINALS`), dobles 2v2 cada 4 semanas, 5 raquetas, mejoras hasta NV 8, entrenador, fisio, lesiones, estadísticas por superficie y `H2H`.
- **Persistencia segura con Zod**: validación, sanitización y migración automática `v2 -> v3` con fallback seguro.
- **Audio procedural Web Audio API**: buses independientes `master` / `sfx` / `crowd` / `ui` con interfaz preparada para acoplar samples CC0 (p. ej. `howler`).
- **17 vistas de UI en Dark Mode** con partido demo **IA vs IA** ejecutándose en vivo detrás de todos los menús.

## Controles

| Acción | Teclado / Ratón | Gamepad |
| --- | --- | --- |
| Moverse / Apuntar saque | `WASD` / Flechas | Stick izquierdo / D-Pad |
| Sprint | `SHIFT` | `RT` / `LT` |
| Golpe Plano / Smash | `J` / Click Izq | `A` / `X` (Cross/Square) |
| Liftado (Topspin) | `K` / Click Der | `B` (Circle) |
| Cortado (Slice) | `S` / `↓` + `K` | Abajo + `B` |
| Globo (Lob) | `L` | `Y` (Triangle) |
| Dejada (Drop Shot) | `S` / `↓` + `L` | Abajo + `Y` |
| Estirada acrobática (Dive) | `E` | `RB` (R1) |
| Golpe Especial (`CON >= 60%`) | `ESPACIO` | `LB` (L1) |
| Orden Dobles / Saque y Volea | `Q` | `R3` / Select |
| Cambiar cámara 3D | `V` | `L3` |
| Ojo de Halcón (Challenge) | `C` | D-Pad Derecha |
| Silenciar audio | `M` | — |
| Pausa | `ESC` | Start |

## Arquitectura del repositorio

```text
arcade-tennis-pro-3d/
├── .github/workflows/deploy.yml   # CI: lint + typecheck + test + build + GitHub Pages
├── public/favicon.svg             # Icono vectorial de pelota lima
├── src/
│   ├── main.ts                    # Bucle rAF, HiDPI, resize, demo IA vs IA y controlador UI
│   ├── types/game.ts              # Tipos compartidos
│   ├── core/                      # Constantes ITF, input (KB/Mouse/Gamepad) y audio Web Audio
│   ├── engine/                    # Física Magnus, reglas ITF y motor de IA táctica
│   ├── render/                    # Texturas Canvas, estadio, rigs 3D, FX y renderer Three.js
│   ├── career/                    # Esquemas Zod (v2 -> v3) y lógica Carrera Top 100 ATP
│   ├── ui/                        # HUD TV ATP, 4 minijuegos World Tour y 17 pantallas
│   └── styles/                    # Tokens Dark Mode, HUD y menús
└── tests/                         # Tests unitarios Vitest (carrera, reglas ITF, IA)
```

## Scripts disponibles

```bash
npm install            # Instalar dependencias
npm run dev            # Servidor de desarrollo Vite
npm run typecheck      # Verificación estricta de TypeScript
npm run lint           # Comprobación con ESLint
npm run format         # Formateo con Prettier
npm test               # Tests unitarios con Vitest
npm run build          # Build de producción (GitHub Pages, base './')
npm run preview        # Previsualizar build de producción
npm run build:single   # Build opcional en un único HTML (vite-plugin-singlefile)
```

## Despliegue en GitHub Pages

El workflow `.github/workflows/deploy.yml` ejecuta automáticamente `lint`, `typecheck`, `test`, `build` y publica el directorio `dist/` en GitHub Pages en cada push a `main`. Solo necesitas activar **Settings → Pages → Source: GitHub Actions** en tu repositorio.

## Licencia

Distribuido bajo licencia [MIT](LICENSE).

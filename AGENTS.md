# AGENTS.md — Guía para agentes en Arcade Tennis Pro 3D

Juego de tenis arcade 3D en navegador: TypeScript estricto, Vite, Three.js, Zod, Web Audio API procedural y Gamepad API. Sin backend ni APIs externas. Despliegue automático en GitHub Pages.

## 1. Arquitectura por capas

```
src/
├── main.ts              # Punto de entrada: bucle rAF, HiDPI/resize, demo IA vs IA, orquestación UI
├── types/game.ts        # CONTRATO COMPARTIDO de tipos entre todas las capas
├── core/                # constants.ts (ITF), input.ts (teclado/ratón/gamepad), audio.ts (Web Audio)
├── engine/              # partido.ts, physics.ts (Magnus determinista), ia.ts (IA táctica)
├── career/              # carrera.ts (lógica Top 100 ATP), schemas.ts (Zod + migración v2→v3)
├── render/              # renderer3d.ts, stadium.ts, textures.ts, fx.ts, playerRig.ts (Three.js)
├── ui/                  # pantallas.ts (menús), hud.ts, drills.ts (4 minijuegos World Tour)
└── styles/              # tokens.css, style.css, menus.css (Dark Mode)
tests/                   # Vitest: carrera.test.ts, ia.test.ts, rules.test.ts
```

Flujo de dependencias: `main.ts` conecta `ui/` ↔ `engine/` ↔ `render/`, apoyándose en `core/` y `career/`. `types/game.ts` es el único contrato de tipos compartido; cualquier cambio en él impacta a todas las capas.

**Archivos grandes — editar con extremo cuidado y en cambios pequeños:**
- `src/ui/pantallas.ts` (~1.360 líneas): 17 pantallas de menú.
- `src/career/carrera.ts` (~1.320 líneas): toda la lógica de la Carrera ATP, incluida `migrateSave`.
- `src/engine/partido.ts` (~1.240 líneas): motor del partido, reglas y eventos.

Antes de tocar uno de estos tres, localiza con `grep` la zona exacta y haz ediciones quirúrgicas; evita reescribir el archivo completo.

## 2. Reglas de código

- **Todo en español**: identificadores, comentarios, textos de UI y nombres de archivo/símbolos siguen la convención existente (`partido`, `carrera`, `pantallas`, `velocidad`, etc.). No introduzcas nombres en inglés ni renombres símbolos existentes.
- **TypeScript estricto**: sin `any` implícito, sin `@ts-ignore` ni relajaciones de `tsconfig.json`. Tipa todo y usa `import type` para tipos.
- **Desacoplamiento**: `engine/` y `career/` son lógica pura y NO deben importar DOM (`document`, `window`, `HTMLElement`), Three.js ni módulos de `render/` o `ui/`. La persistencia se inyecta (p. ej. `storage?: Storage | null`).
- **Arte procedural, sin assets externos**: texturas con `CanvasTexture`, geometrías y audio generados por código. No añadas imágenes, modelos, fuentes ni samples de terceros con copyright.
- **Esquemas Zod y migración v2→v3 intocables sin permiso**: `src/career/schemas.ts` (`CareerSaveV3Schema`, `LegacySaveV2Schema`, `version: z.literal(3)`, sanitizadores) y `migrateSave` en `src/career/carrera.ts` garantizan compatibilidad de partidas guardadas. NO rompas, elimines ni cambies su comportamiento sin pedir permiso explícito al usuario.
- Respeta el formato de Prettier y las reglas de ESLint ya configuradas.

## 3. Comandos exactos y verificación obligatoria

Definidos en `package.json` y usados en `.github/workflows/deploy.yml` (CI con Node 22):

```bash
npm ci                 # instalación reproducible (CI)
npm run dev            # servidor de desarrollo Vite
npm run lint           # ESLint sobre src y tests
npm run typecheck      # tsc --noEmit
npm test               # Vitest (una pasada)
npm run build          # build de producción (base './' para GitHub Pages)
```

Otros scripts disponibles: `npm run preview`, `npm run build:single`, `npm run lint:fix`, `npm run format`, `npm run format:check`, `npm run test:watch`.

**Antes de dar una tarea por cerrada hay que pasar los checks en este orden (el mismo que el CI):**

1. `npm run lint`
2. `npm run typecheck`
3. `npm test`
4. `npm run build` (si el cambio afecta a código de producción o a la configuración de build)

Si algún check falla, corrige y repite hasta que pasen todos. No afirmes que algo funciona sin haber ejecutado estos comandos.

> Nota de entorno (este PC, Windows/PowerShell): la política de ejecución bloquea `npm.ps1`, así que hay que usar `npm.cmd` en lugar de `npm` (p. ej. `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd test`). En los comandos del usuario final y en el CI (Linux) se usa `npm` normal.

## 4. Alcance de los cambios

- Haz cambios **pequeños, enfocados y mínimos**; no mezcles refactors con correcciones.
- **No añadas dependencias nuevas** ni ejecutes `npm install` sin preguntar antes.
- **No refactorices archivos ajenos** a la tarea ni reformatees código no relacionado.
- Si detectas un problema fuera de alcance, descríbelo al usuario en lugar de arreglarlo por tu cuenta.
- No borres ni sobrescribas trabajo sin revisar antes el estado del repositorio.

## 5. Git

Prohibido ejecutar **sin permiso explícito del usuario**:

- `git commit`
- `git push`
- `git reset --hard`
- `git rebase`
- Descartar cambios (`git checkout -- .`, `git restore .`, `git clean -fd`, `git stash` destructivo, etc.)

Se permite consultar el estado en modo lectura (`git status`, `git diff`, `git log`). Si crees que hace falta una de las acciones prohibidas, pide permiso primero y explica por qué.

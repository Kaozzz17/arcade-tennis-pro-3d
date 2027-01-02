# Multijugador online global — Cloudflare Workers + Durable Objects

El juego incluye un **servidor autoritativo** en la carpeta [`server/`](../server) que se despliega en **Cloudflare Workers** con **Durable Objects**. El cliente de GitHub Pages sigue siendo estático; el servidor calcula la física, el marcador, el resultado y el ELO ranked. Los clientes solo envían sus acciones (teclado, ratón, táctil o mando) y reciben snapshots.

> **Sin servidor configurado el juego sigue funcionando completo**: partido rápido, carrera, historia, minijuegos, ranked local y P2P WebRTC. La pantalla «Multijugador Online» muestra la URL del Worker y la clasificación cuando está configurado.

## 0. Instancia ya desplegada de este repositorio

- **Worker:** <https://arcade-tennis-online.nade4codaw.workers.dev> (`/api/salud` → `{"ok":true,...}`, comprobado desde GitHub Actions).
- **Cliente GitHub Pages:** la variable `VITE_ONLINE_URL` del repositorio ya apunta a esa URL y el build la incrusta; la pantalla **Multijugador Online** la detecta automáticamente.
- **Secretos de GitHub configurados:** `CLOUDFLARE_API_TOKEN` (permiso `Account → Workers Scripts → Edit`) y `CLOUDFLARE_ACCOUNT_ID`.
- **Despliegue automático:** cada push que toque `server/` o el motor compartido relanza `deploy-server.yml`, que despliega y ejecuta una comprobación de salud contra `/api/salud`.
- Si haces un fork o cambias de cuenta, sigue los pasos de las secciones siguientes para poner tus propios secretos y variable.

## 1. Qué hay implementado

- **Sala por partida** (`SalaPartida`): una Durable Object por código de sala. Simula con el mismo motor determinista (`src/engine/partidaArcade.ts`, `partida.ts`, `physics.ts`), a 25 Hz.
- **Fases Retro Slam también en online**: cuando la bola llega a un jugador (o le toca sacar), el servidor congela el partido (no avanza la simulación) y le envía la fase `apuntar`; tras recibir potencia/dirección pasa a `impacto` y espera el efecto elegido. El rival ve la pausa total con el aviso de espera. Solo al resolverse el golpe/saque se reanuda la simulación autoritativa.
- **Lobby global** (`Lobby`): emparejamiento por modo/nivel/región, ranked con ELO en servidor (K=40 las 10 primeras partidas, K=32 después), clasificación mundial, historial de perfiles y creación de salas.
- **Partida rápida mundial**: empareja por región si hay rival y por ELO/tiempo de espera; formato configurable (Individuales; dobles 2v2 con compañero IA en salas privadas).
- **Ranked online**: estadísticas igualadas, sin técnicas arcade, ELO y clasificación guardados en Durable Object Storage.
- **Salas privadas por código** de 5 caracteres, con estado de «listo» para ambos.
- **Si no hay rivales**: a los 8–14 s el cliente/servidor ofrece un **bot** claramente identificado (modo práctica; no altera el ELO ranked online).
- **Reconexión**: cada asiento tiene un token; si se cae la red, el cliente reintenta hasta 4 veces y el servidor conserva la sala 45 s para reengancharse.
- **Seguridad básica**: validación de cada mensaje (tamaño máximo 4 KB, tipos, coordenadas limitadas), límite de 80 mensajes/s por jugador, filtro de apodos ofensivos, sin secretos en el código.
- **Cuota**: diseño para el plan gratuito (WebSockets JSON compactos, 25 Hz solo durante el partido, sin polling). Si el servidor no responde o se agota la cuota, se avisa y el juego offline sigue disponible.
- **Motor compartido**: el Worker importa directamente `src/engine/*` (lógica pura sin DOM), así cliente y servidor ejecutan el mismo juego. La coherencia de versión se controla desplegando servidor y cliente juntos.

### Limitaciones honestas

- Las técnicas arcade están **desactivadas** en online (igual que en ranked/P2P).
- La modalidad de emparejamiento mundial es individuales; dobles online se juega en salas privadas (humano + IA vs humano + IA).
- La reconexión funciona mientras la Durable Object siga viva (con WebSockets activos permanece viva; tras perderse ambos sockets se conserva 45 s). Si Cloudflare la reinicia por mantenimiento tras expirar ese plazo, la partida en curso no se reanuda.
- Cuentas: se juega como invitado con apodo e identificador local. Vincular cuentas con login real (OAuth/email) queda pendiente; el ELO se asocia al identificador del navegador. No hay anti-smurf fuerte.
- No se ha podido probar contra el Cloudflare real desde este entorno: sí en local con `wrangler dev` y dos conexiones WebSocket simultáneas (ver «Pruebas realizadas»).

## 2. Probar en local (sin cuenta de Cloudflare)

Requisitos: Node 22+.

```bash
cd server
npm install          # instala Wrangler y tipos de Workers (solo carpeta server/)
npm run typecheck
npm run dev          # http://127.0.0.1:8787
```

Comprueba que responde:

```bash
curl http://127.0.0.1:8787/api/salud
# {"ok":true,"servicio":"arcade-tennis-online","version":1}
```

Después, en otra terminal:

```bash
npm run dev          # en la raíz: Vite en http://localhost:5173
```

Abre el juego, entra en **Multijugador Online**, escribe `http://127.0.0.1:8787` en «URL del Worker» y pulsa **Guardar URL**. Para probar dos jugadores en local abre dos pestañas (o una ventana normal y una privada) y:

1. **Sala privada**: pestaña A crea sala → copia el código → pestaña B se une con el código → ambas pulsan «Estoy listo» → empieza el partido.
2. **Emparejamiento**: ambas pestañas pulsan «Buscar partida rápida» o «Buscar partida ranked» a la vez.
3. **Ranked**: al terminar, el ELO se actualiza en el servidor y aparece en la clasificación mundial.

También puedes usar la URL de producción de GitHub Pages con el Worker local: el Worker devuelve CORS `*` para HTTP y acepta WebSocket desde cualquier origen.

## 3. Crear la cuenta de Cloudflare y desplegar

1. Crea una cuenta gratuita en <https://dash.cloudflare.com/sign-up> (no hace falta tarjeta para Workers/Durable Objects en plan gratuito).
2. Instala dependencias del servidor y entra en Wrangler:

   ```bash
   cd server
   npm install
   npx wrangler login
   ```

   Se abrirá el navegador para autorizar Wrangler en tu cuenta.
3. Despliega:

   ```bash
   npm run deploy
   ```

   Wrangler crea el Worker `arcade-tennis-online` con las Durable Objects `SalaPartida` y `Lobby` (migración `v1`, clases SQLite) y muestra una URL del tipo:

   ```text
   https://arcade-tennis-online.TU-SUBDOMINIO.workers.dev
   ```

4. Verifica:

   ```bash
   curl https://arcade-tennis-online.TU-SUBDOMINIO.workers.dev/api/salud
   ```

5. Configura el cliente (elige una opción):
   - **En el navegador**: abre el juego → Multijugador Online → pega la URL → Guardar URL (queda en `localStorage`).
   - **Para todos los visitantes de GitHub Pages**: en GitHub → *Settings → Secrets and variables → Actions → Variables* crea `VITE_ONLINE_URL` con la URL del Worker. El workflow de Pages la inyecta en el build (`VITE_ONLINE_URL`). Vuelve a ejecutar el workflow o haz push para reconstruir.

### Despliegue automático con GitHub Actions

El workflow [`.github/workflows/deploy-server.yml`](../.github/workflows/deploy-server.yml) despliega el servidor en cada push a `main` que toque `server/` o el motor compartido. Necesita dos **GitHub Secrets** (nunca los pegues en el chat ni en el código):

- `CLOUDFLARE_API_TOKEN`: tóken de API con permiso *Edit Cloudflare Workers* (Mi cuenta → *API Tokens* → *Create Token* → plantilla «Edit Cloudflare Workers»).
- `CLOUDFLARE_ACCOUNT_ID`: aparece en el dashboard de Cloudflare (Workers & Pages → resumen de la cuenta).

Si los secretos no existen, el workflow no falla: muestra un aviso y se salta el despliegue; el juego offline y el P2P siguen funcionando.

## 4. Endpoints del servidor

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/salud` | Comprobación de salud |
| POST | `/api/salas` | Crear sala privada (`superficie`, `formatoId`, `modo`, `nombre`, `id`, `token`, `region`) → `{codigo, token}` |
| GET (WS) | `/api/ws/sala/:codigo?token=&id=&nombre=&region=` | Conexión a la sala; mensajes `listo`, `input`, `ping` |
| GET (WS) | `/api/ws/buscar?modo=rapida\|ranked&id=&nombre=&region=&elo=&formatoId=&superficie=` | Emparejamiento mundial |
| GET | `/api/ranking?id=` | Clasificación global y perfil propio |

Mensajes servidor → cliente: `bienvenido`, `sala`, `inicio`, `estado` (snapshot), `fase` (estado de la fase Retro Slam activa o `null`), `fin`, `espera`, `emparejado`, `sin_rival`, `error`, `pong`.
Mensajes cliente → servidor: `listo`, `input`, `fase_accion` (`apuntar` con potencia/dirección, `impacto` con efecto o `fallo`), `ping`.

## 5. Pruebas realizadas en local

Con `wrangler dev` en `127.0.0.1:8787` y un cliente Node con WebSockets nativos:

- `GET /api/salud` → `200 {"ok":true,...}`.
- Sala privada: creación, conexión de dos asientos, ambos «listo», inicio con semilla compartida, snapshots de saque/peloteo y partido de muerte súbita completo hasta `fin { ganador: 0, marcador: "1-0" }`.
- Emparejamiento ranked: dos clientes en cola se emparejan, reciben código/tokens/asientos y snapshot autoritativo con estadísticas igualadas.
- `GET /api/ranking` devuelve temporada, clasificación y perfil.

Para repetir la prueba: arranca `npm run dev` en `server/` y ejecuta un script Node que abra dos `WebSocket` contra `ws://127.0.0.1:8787/api/ws/buscar` o `/api/ws/sala/:codigo`.

## 6. Estructura

```text
server/
├── package.json        # Wrangler + tipos de Workers (independiente de la raíz)
├── package-lock.json
├── tsconfig.json
├── wrangler.toml       # Worker, bindings SALA/LOBBY y migración de Durable Objects
└── src/index.ts        # Worker + SalaPartida + Lobby
src/core/online.ts      # Cliente WebSocket/HTTP (sin DOM salvo localStorage/navigator)
src/ui/onlineUi.ts      # Pantalla Online: perfil, búsqueda, sala, ranked, ranking
src/types/online.ts     # Contrato de mensajes/estado online
```

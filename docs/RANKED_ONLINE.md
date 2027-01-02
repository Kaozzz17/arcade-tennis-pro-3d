# Ranked online (opcional) — Supabase / Firebase

El juego incluye un **ranked local** completo (ELO, divisiones Bronce → Leyenda, temporadas, historial y clasificación simulada) que funciona sin backend. Esta guía explica cómo conectar una clasificación global real usando Supabase (recomendado) o Firebase, sin subir nunca claves secretas al repositorio.

## Qué se puede y qué no se puede evitar sin servidor propio

| Riesgo | Ranked local | Ranked con Supabase + RLS | Ranked con Edge Function / servidor propio |
| --- | --- | --- | --- |
| Modificar el ELO en localStorage | Sí, trivial | No si el ELO solo lo calcula el servidor | No |
| Enviar resultados falsos | Sí | **No del todo**: el cliente sigue siendo el que dice si ganó; RLS puede limitar el formato, pero no valida la física del partido | No, el servidor valida/registra la semilla y el flujo |
| Suplantar a otro usuario | No aplica | No con `auth.uid()` y RLS | No |
| Leer datos de otros | No aplica | Solo la clasificación pública | Igual |
| Crear cuentas múltiples (smurfs) | No aplica | Difícil de evitar sin captcha/verificación | Requiere verificación adicional |

Conclusión honesta: **sin servidor autoritativo no se pueden evitar trampas como calcular el resultado en el cliente o automatizar partidas**. RLS protege quién escribe y qué columnas, pero no la veracidad del marcador. Para una competición seria, mueve el cálculo de ELO y la validación del resultado a una Edge Function o a un servidor propio (por ejemplo, reutilizando el Host autoritativo del P2P con WebRTC).

## Opción A — Supabase (recomendada)

1. Crea un proyecto en https://supabase.com y activa **Authentication → Providers → Anonymous Sign-Ins** (o usa otro proveedor).
2. Ejecuta `docs/supabase_ranked.sql` en el **SQL Editor**. Crea:
   - `ranked_profiles` (ELO, temporada, victorias, derrotas, pico)
   - `ranked_matches` (historial)
   - `ranked_leaderboard` (vista pública)
   - funciones `ranked_apply_result` y `ranked_my_profile` con `security definer` y `search_path` fijo.
3. Copia la **Project URL** y la **anon public key** (son públicas; no son secretas).
4. En el navegador, abre la consola (F12) en tu página de GitHub Pages y ejecuta:

```js
localStorage.setItem(
  'arcade_tennis_ranked_remoto_v1',
  JSON.stringify({
    proveedor: 'supabase',
    url: 'https://TU-PROYECTO.supabase.co',
    anonKey: 'TU_ANON_PUBLIC_KEY',
  }),
);
```

5. Recarga el juego. El módulo `rankedRemoto` (incluido en `src/core/rankedRemoto.ts`) enviará cada resultado ranked a la función `ranked_apply_result` y, si la conexión falla, mostrará un aviso y seguirá funcionando el ranked local. La función `obtenerClasificacionRemota()` ya está lista para pintar una tabla global; su integración visual queda documentada en `PENDIENTE.md`.

> **Nunca** pongas la `service_role` key en el cliente ni en el repositorio. La `anon key` es pública y está protegida por RLS. Si necesitas la `service_role`, úsala solo dentro de una Edge Function.

### Endurecer con Edge Function (anti-trampas básico)

Para una competición real, crea una Edge Function `registrar-resultado` que:

1. Reciba `{ rivalElo, gano, marcador, semilla }`.
2. Verifique el JWT del usuario con `supabase.auth.getUser()`.
3. Rechace resultados imposibles (marcadores inválidos, duración mínima, más de N partidas por hora).
4. Calcule el ELO en servidor y actualice `ranked_profiles` y `ranked_matches` con `service_role`.
5. Aun así, sin simulación autoritativa del partido, un cliente modificado puede mentir sobre el resultado; para evitarlo, el servidor debe simular el partido a partir de los inputs (mismo motor determinista) o actuar como host autoritativo.

## Opción B — Firebase

1. Crea un proyecto en https://console.firebase.google.com, activa **Authentication → Anonymous** y **Firestore**.
2. Añade en `firestore.rules`:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /rankedProfiles/{uid} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.uid == uid
        && request.resource.data.elo is number
        && request.resource.data.elo >= 0
        && request.resource.data.elo <= 5000;
    }
    match /rankedMatches/{matchId} {
      allow read: if true;
      allow create: if request.auth != null && request.resource.data.uid == request.auth.uid;
      allow update, delete: if false;
    }
  }
}
```

3. Igual que en Supabase, el cliente puede enviar resultados falsos: usa una **Cloud Function** `onCall` para calcular el ELO y escribir con Admin SDK.

## Código incluido

- `src/core/ranked.ts`: ELO local, divisiones, temporadas, historial y clasificación.
- `src/core/rankedRemoto.ts`: cliente REST opcional para Supabase (lee la configuración de `localStorage`; si no existe o falla, el ranked local sigue activo).
- `docs/supabase_ranked.sql`: esquema, RLS y RPC listos para pegar.

## Seguridad de claves

- No hay claves reales en el repositorio.
- No pegues contraseñas, tokens ni `service_role` en el chat, issues o commits.
- La configuración del cliente se guarda solo en el `localStorage` del navegador del usuario.

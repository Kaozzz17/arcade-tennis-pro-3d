# PENDIENTE — Arcade Tennis Pro 2D

Estado de esta iteración: el juego compila, pasa lint/typecheck/105 tests y build de producción, y se ha verificado en navegador el flujo de menú, partido rápido (con escenario Playa, clima Hojas y mutador Bola gigante), final de partido, Ranked local, minijuegos y pantallas de Logros/Álbum/Ajustes.

## Decisión de arquitectura

El prompt maestro pedía HTML/CSS/JS sin compilación con scripts clásicos, pero el repositorio real y `AGENTS.md` imponen **TypeScript estricto + Vite** y prohíben relajar `tsconfig` o tocar los esquemas Zod de carrera. Se ha mantenido TypeScript/Vite (el build de `dist/` son HTML/CSS/JS estáticos con rutas relativas y funciona en GitHub Pages). El equivalente al `config.js` central es `src/core/constants.ts` + `src/engine/physics.ts`.

## Pendiente / no implementado todavía

### Jugabilidad y reglas
- Golpe `passing` como tipo explícito y matriz completa de contras entre golpes (plano/liftado/cortado/globo/dejada/volea/remate).
- Contrapié real: detección de cambio de dirección tardío con resbalón también en dura/hierba (hoy solo hay deslizamiento y `offBalance` por velocidad/aceleración).
- Confianza por golpe, momentum y efecto real de la presión en puntos de break (hoy hay aviso visual y una barra de confianza/Espíritu).
- Cambio de lado al final de juegos impares / tie-break (no hay evento ni animación de descanso).
- Estilos de IA «mago del efecto» y «velocista» como arquetipos propios; la IA no aprende patrones del jugador todavía. Los estilos existentes se han re-etiquetado (Cañonero, Muro, Sacador-Volea, Mago del efecto, Jefe Nº1) y las 5 dificultades ya funcionan.
- Mutadores **Dos bolas** y **Portales**: no implementados (sí Bola gigante y Gravedad lunar). El 2v2 local con dos humanos en el mismo teclado no existe: dobles es 1 humano + compañero IA vs 2 IA.
- Ayudas de timing/colocación adicionales más allá del marcador de bote activable.
- Panel de depuración oculto en vivo para balance (solo existe `window.__atp` en desarrollo).
- Vibración de mando implementada vía `vibrationActuator.playEffect` cuando el navegador la expone; no se ha podido probar con un mando físico.

### Arte, sonido y cámara
- Animaciones en 8 direcciones completas: hay poses pixeladas diferenciadas (reposo, carrera, deslizamiento, estirada, carga, saque, derecha/revés, globo, dejada, volea, remate, celebración, cansancio), pero no una hoja de sprites de 8 direcciones por animación.
- Zoom de cámara en puntos decisivos y seguimiento suave de la bola; la repetición del mejor punto sigue limitada a la Carrera Inmersiva (no en rápido/historia/PvP).
- Lluvia/viento/hielo son efectos visuales; no afectan a la física de la bola.
- Huellas de pisadas persistentes y desgaste dinámico del césped más allá de marcas de bote/deslizamiento y manchas estáticas.
- Voz del árbitro simulada con formantes; hay fanfarrias/tonos y locutor visual.
- Iconos propios: se mantienen algunos emojis heredados en textos de UI.

### Carrera, historia y datos
- Base de 250 tenistas ficticios con país, aspecto, estilo y personalidad (`src/career/tenistas.ts`), sin nombres reales; falta una ficha individual más rica (mano dominante, rasgos, biografía) y que los 60 primeros tengan atributos únicos en vez de derivados del ranking.
- Torneos de barrio como categoría propia, cabezas de serie sembradas en el cuadro y cuadros de 32; los nombres reales de Grand Slam/Masters se sustituyeron por ficticios.
- Creador de personaje sin mano dominante, pantalón/calzado, vista previa en vivo ni rasgos; el export de historia fuerza país `ESP`.
- Árbol de habilidades por ramas (potencia, control, físico, mental, técnicas); siguen las mejoras lineales de 5 atributos + entrenadores.
- Equipo completo: fisio/preparador/representante contratables con sueldo y personalidad (hoy 3 entrenadores tácticos + Fisio Express).
- Casa que mejora con el éxito, cama como acción propia, armario que se refleje en el partido y sincronización total de la economía de inmersión con la de carrera.
- Acciones semanales de prensa y familia fuera del post-partido; caprichos, material extra y corrección de patrocinadores (objetivos que no se reinician/consumen bien).
- Molestias/nervios de inmersión con efecto en partido (solo fatiga y confianza se aplican).
- «Jugar solo puntos decisivos» para avanzar rápido, charla táctica en descansos, cánticos corales con audio, copa por países, salón de la fama, récords amplios y academia funcional.
- Misiones secundarias de la historia con prueba jugable (hoy se resuelven con un clic) y estadísticas del partido en el post-partido inmersivo.
- Al crear el sucesor no se reinicia por completo la inmersión (nombre/trofeos/mensajes del retirado).
- Entrenamientos jugables: los 13 minijuegos existen con récords y 3 estrellas, pero el calentamiento previo al partido sigue siendo un minijuego de timing de 3 pulsaciones.

### Multijugador P2P, ranked y extras
- Salas privadas por WebRTC nativo con códigos SDP manuales (no PeerJS); sin reconexión automática, revancha en la misma sala, emotes, espectador, torneo entre amigos ni rey de la pista.
- Ranked local completo (ELO, 7 divisiones, temporadas, historial, clasificación). Cliente Supabase opcional incluido (`src/core/rankedRemoto.ts` + `docs/RANKED_ONLINE.md` + `docs/supabase_ranked.sql`) que envía resultados; la tabla global en pantalla y el anti-trampas fuerte con servidor autoritativo quedan pendientes. Sin credenciales, ranked local.
- Logros (11), reto diario determinista, cosméticos de color de raqueta/cinta y álbum de 249 rivales implementados. Faltan más cosméticos (ropa/zapatillas), estadísticas históricas detalladas y reto diario con recompensa económica concreta.
- Controles táctiles en pantalla y reasignación de teclado implementados; no se han probado en un dispositivo táctil real.
- Modo daltónico por paleta/bordes, textos grandes, quitar temblor/destellos, filtro CRT y ayudas implementados; el modo daltónico no usa patrones específicos por tipo de daltonismo.

## Verificado en navegador

- Menú principal, pantalla de partido rápido con todos los selectores nuevos.
- Partido en escenario Playa + clima Hojas + Bola gigante (render pixelado 640×360 escalado, sin errores de consola).
- Final de partido rápido (3-0) y pantalla de resultado con estadísticas.
- Ranked: pantalla, inicio de partida con stats igualadas y sin técnicas, registro de victoria (+21 ELO) e historial.
- Minijuegos: los 13 se inician y dibujan sin errores; Billar de rebotes puntúa con clic verificado (60-90 pts).
- Logros/reto diario, Álbum (249 rivales), Ajustes y controles.
- `npm run lint`, `npm run typecheck`, `npm test` (105 tests) y `npm run build`.

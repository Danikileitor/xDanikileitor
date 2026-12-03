# Web Randomlocke de xDanikileitor — Diseño

Fecha: 2026-12-02 · Estado: **aprobado por el usuario el 2026-12-02** (con hitos 5/15/25/40/55/75/100)

## 1. Intención y por qué

Danikileitor es streamer casual en Twitch (canal **xDanikileitor**) y hace randomlockes de Pokémon. Quiere una web para su comunidad, inspirada en pokealexextensible.es (que es de otro streamer y va de Pokémon Champions), pero propia y orientada a randomlockes. La web convierte la participación en el chat en puntos, los puntos en Pokémon y los Pokémon en combates entre viewers, con rankings públicos. Así el chat tiene una razón extra para participar y la comunidad una "casa" en la web.

Todo el proyecto vive en Netlify (front y backend serverless), el código en GitHub y los datos en MongoDB Atlas.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
- Páginas: Inicio, Combates, Rankings, Buscar usuarios (como la referencia), más perfil de cada viewer.
- Puntos por actividad en el chat, un Pokémon aleatorio por cada 500 puntos, equipo de 6.
- Combates entre viewers con `!combate @usuario` y `!acepto @retador`, resueltos por tipos y con respuesta del bot en el chat.
- Meta pública de **followers** (en lugar de subs) con hitos desbloqueables.
- Enlaces a redes y proyectos de Danikileitor (Twitch, YouTube, GitHub, X, Instagram, SoundCloud y su Linktree: https://linktr.ee/Danikileitor).

**No-objetivos**
- Reglas nuzlocke en los combates (decisión explícita del usuario: combates normales, por tipos).
- Streaming de vídeo embebido más allá de un enlace/embed de Twitch.
- Cuentas propias de la web: la identidad es el usuario de Twitch.

**Anti-objetivos (fallaría aunque funcione técnicamente)**
- Que los puntos se puedan inflar por spam o por reenvíos duplicados de Twitch.
- Que cualquiera pueda llamar al endpoint de eventos haciéndose pasar por Twitch.
- Que dependa de un servidor propio encendido 24/7.

## 3. Restricciones

- Hosting y funciones: Netlify. Las funciones no mantienen conexiones largas, así que **no se usa IRC/WebSocket**: los eventos llegan por **EventSub con webhooks** (HTTPS, firma HMAC).
- Datos: MongoDB Atlas (no se puede usar change streams hacia el navegador desde Netlify; el front consulta por polling).
- Twitch: los eventos de chat (`channel.chat.message`), follows y bits/subs requieren que el broadcaster autorice la app con los scopes correspondientes. Que el bot escriba en el chat requiere un usuario bot autorizado. Las bits y las subs solo existen si el canal es afiliado: se implementan, pero la web debe funcionar igual sin ellos.
- Secretos estáticos (client secret, secreto HMAC) solo en variables de entorno de Netlify, nunca en el repo. Los tokens OAuth del streamer y del bot rotan, así que se guardan **cifrados en MongoDB** (colección `tokens`) y se refrescan desde las funciones.

## 4. Enfoques considerados

| | Enfoque | Resultado |
|---|---|---|
| A | HTML/JS puro + Netlify Functions | Más simple, pero el usuario prefiere un framework. **Descartado por preferencia.** |
| B | **Vite + React + TypeScript + Netlify Functions (TS)** | **Elegido por el usuario.** |
| C | Proceso aparte siempre encendido escuchando el chat | Más tiempo real, pero obliga a otro hosting. Descartado (anti-objetivo). |

Elección de framework dentro de B: React con React Router y `fetch` con polling (5–10 s en Combates, 30–60 s en Rankings). Es **decisión del asistente**, no del usuario.

## 5. Arquitectura

```
Twitch EventSub ──webhook──► /api/twitch-eventsub (Netlify Function)
                                  │ verifica HMAC, deduplica por message-id
                                  │ suma puntos, entrega Pokémon, procesa !combate / !acepto
                                  ▼
                            MongoDB Atlas  ◄── funciones de lectura /api/* ◄── polling ── React SPA
                                  │
                                  └──► Helix "enviar mensaje al chat" (respuestas del bot)
```

Funciones previstas: `twitch-eventsub` (entrada), `twitch-auth` (flujo OAuth del streamer/bot), `ranking`, `combates`, `usuario`, `buscar`, `meta` (followers), `setup-eventsub` (alta de suscripciones, protegida).

## 6. Reglas de juego

**Economía de puntos (propuesta del asistente, aceptada a grandes rasgos por el usuario)**

| Acción | Puntos |
|---|---|
| Mensaje en el chat | +1 |
| Emote (Twitch y 7TV) | +1 |
| **Follow** | **+100** |
| Suscripción / resub | +100 |
| Regalar 1 sub | +60 |
| Bits 1–100 / 101–499 / 500+ | +1 / +10 / +20 |
| Ganar un `!combate` | +50 |

**Pokémon:** cada 500 puntos acumulados = 1 Pokémon aleatorio de cualquier generación. Los 6 primeros llenan el equipo desde tiers bajos (C/B). Con el equipo completo, cada hito sustituye al Pokémon de menor BST por uno de tier superior (A → S → Z legendarios). **4 % de probabilidad de shiny.** Datos y sprites de PokeAPI, cacheados en la base de datos.

**Combates:** reto con `!combate @usuario`, caduca a los 90 s. El rival acepta con `!acepto @retador`. Se resuelve por ventaja de tipos entre los equipos (combate normal, sin reglas nuzlocke). El ganador recibe +50 puntos y el resultado se publica en el chat y en la web.

**Meta de followers:** objetivo y hitos configurables (colección de configuración). La web muestra el progreso actual leído de Helix.

## 7. Modelo de datos (MongoDB)

- `users`: twitchId, login, displayName, points, messages, emotes, wins, team[6], createdAt
- `pokemon_pool`: id, nombre, tipos, BST, tier, esLegendario, sprites
- `battles`: challengerId, opponentId, estado (pending | active | finished | expired), winnerId, timestamps
- `events`: id del mensaje/evento de Twitch (índice único con TTL) para deduplicar
- `config`: meta de followers y hitos, lista de bots a ignorar

## 8. Seguridad

- Verificar `Twitch-Eventsub-Message-Signature` y rechazar mensajes con timestamp antiguo.
- Deduplicar con el id del evento (Twitch reintenta).
- Tokens OAuth y secretos solo en variables de entorno; endpoints de administración protegidos.
- Ignorar mensajes de bots conocidos para no inflar puntos.

## 9. Diseño visual

Identidad propia (no copiar la de pokealexextensible.es): tema oscuro, acento del canal, tarjetas de Pokémon con sprite oficial, tipos y marca de shiny. Debe verse bien en móvil.

## 10. Qué queda en manos de quien construya

Paleta y nombres de sección, tablas de tiers por BST, fórmula exacta de la resolución por tipos, intervalos de polling y estructura de carpetas.

## 11. Decisiones del asistente tras la revisión (marcadas como tales; el usuario puede cambiarlas)

1. **Sin login de viewers en la v1.** Identidad = usuario de Twitch que aparece en el chat. Perfiles y buscador son públicos. `twitch-auth` solo sirve para autorizar al streamer y al bot.
2. **Reglas de combate:** el retador y el rival necesitan al menos 1 Pokémon; no se puede retar a uno mismo; un solo reto abierto por retador; `!acepto` sin reto vigente o caducado recibe respuesta de error en el chat. Los retos caducan de forma perezosa (al leerlos o en el siguiente comando), sin tareas programadas. Para evitar granjas de puntos, el mismo par de usuarios solo da los +50 una vez por hora.
3. **Resultado del combate:** secuencia 1 contra 1 de los Pokémon de ambos equipos por orden, con puntuación por ventaja de tipos + BST + un pequeño factor aleatorio (para que un equipo débil pueda ganar alguna vez). La web muestra ganador y un registro corto del combate.
4. **Puntos:** son un total acumulado (no se gastan); los hitos de 500 dan Pokémon. Los Pokémon sustituidos pasan a una **caja** (no se pierden) y no cuentan para el combate. Antispam: máximo 1 punto por mensaje y como mucho 1 mensaje puntuable cada 5 s por usuario, con un tope de puntos de chat por emote/mensaje.
5. **Emotes:** en la v1 se cuentan los de Twitch (vienen marcados en el evento) y los de 7TV con el set del canal cacheado; si la API de 7TV falla, solo Twitch.
6. **Pool de Pokémon:** especies base de la Pokédex nacional (sin formas Mega, regionales ni Gigamax), clasificadas por BST en tiers C/B/A/S y Z para legendarios y míticos.

## 12. Respuestas del usuario (2026-12-02)

1. **Afiliación:** el canal **aún no es afiliado**, pero lo será en el futuro. Se construye con un interruptor `affiliate` en la colección `config` (por defecto `false`). Con `false`, no se crean las suscripciones EventSub de subs y bits, y la web oculta esas filas de la tabla de puntos. Al activarlo (y tras reautorizar los scopes de subs y bits) se activa todo sin tocar el código del front. Mientras tanto, los puntos vienen de mensajes, emotes, follows y combates.
2. **Bot:** de momento **responde la cuenta del propio streamer**. El código envía los mensajes con el token del rol `bot` si existe en `tokens` y, si no, con el del rol `broadcaster`. Así, añadir un bot más adelante es solo autorizar esa cuenta (el asistente explicará los pasos cuando llegue el momento) y no requiere cambios de código.
3. **Meta de followers: 100.** Siete hitos fijados por el usuario: 5, 15, 25, 40, 55, 75 y 100 followers (aprobados el 2026-12-02, sustituyen a la propuesta inicial del asistente):

| Hito | Followers (acumulado) | Recompensa (PLACEHOLDER, configurable) |
|---|---|---|
| 1 | 5 | +50 puntos para todos los participantes |
| 2 | 15 | Evento de sorteo de 1 Pokémon extra en el chat |
| 3 | 25 | +100 puntos para todos los participantes |
| 4 | 40 | Doble de puntos durante una hora de directo |
| 5 | 55 | Pokémon de tier A garantizado para quien participe |
| 6 | 75 | Combate especial contra el streamer |
| 7 | 100 | Pokémon de tier Z (legendario) para todos |

Las recompensas están en `config` y el streamer las cambiará más adelante; la web no depende de su contenido.

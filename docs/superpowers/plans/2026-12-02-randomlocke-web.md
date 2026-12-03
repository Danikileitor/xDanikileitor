# Web Randomlocke xDanikileitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web en Netlify para el canal de Twitch xDanikileitor donde el chat gana puntos, obtiene Pokémon aleatorios y combate, con rankings y meta de followers.

**Architecture:** SPA Vite + React que hace polling a Netlify Functions. Twitch envía los eventos por EventSub (webhooks) a una función que verifica la firma, deduplica, aplica la lógica de juego (módulos puros y testeados) y persiste en MongoDB Atlas. El bot responde en el chat por Helix.

**Tech Stack:** Vite, React 18, TypeScript, React Router, Vitest, Netlify Functions (TS, API `Request`/`Response`), `mongodb` driver, PokeAPI (solo en el script de seed).

**Spec:** `docs/superpowers/specs/2026-12-02-randomlocke-web-design.md`

## Global Constraints

- Hosting y funciones solo en Netlify; sin IRC/WebSocket ni servidor propio.
- Eventos de Twitch solo por EventSub con webhooks y verificación HMAC (`Twitch-Eventsub-Message-Signature`), rechazando timestamps de más de 10 minutos.
- Economía: mensaje +1, emote +1, follow +100, sub/resub +100, regalar sub +60, bits 1–100 +1 / 101–499 +10 / 500+ +20, ganar combate +50.
- Un Pokémon cada 500 puntos acumulados (los puntos no se gastan); equipo de 6; shiny 4 %; los sustituidos van a la caja.
- Antispam: un mensaje puntuable cada 5 s por usuario; máximo 10 emotes puntuables por mensaje.
- Combates: reto caduca a los 90 s (caducidad perezosa); ≥1 Pokémon cada participante; no auto-reto; un reto abierto por retador; mismo par da +50 una vez por hora.
- Meta de followers: 100, hitos `[5, 15, 25, 40, 55, 75, 100]` con recompensas placeholder en `config`.
- `config.affiliate` por defecto `false`: no se suscriben eventos de subs/bits y la web oculta esas filas.
- Mensajes del bot: token de rol `bot` si existe en `tokens`, si no el de `broadcaster`.
- Secretos estáticos solo en variables de entorno; tokens OAuth cifrados en MongoDB.
- Sin login de viewers; perfiles y buscador públicos. Pool: especies base de la Pokédex nacional, sin formas.
- Tiers por BST: C ≤ 399, B 400–499, A 500–569, S ≥ 570 (no legendario), Z legendarios y míticos.
- Mensajes de commit terminan con las líneas de atribución que indique la sesión.

## Review Focus

1. Twitch reenvía el mismo evento (mismo `Twitch-Eventsub-Message-Id`): los puntos no se suman dos veces.
2. `!combate @USER` con mayúsculas, sin `@` o con espacios extra: se resuelve igual que `!combate @user`.
3. `!acepto @x` de alguien a quien nadie ha retado, o con reto caducado: respuesta de error y ningún combate.
4. Reto a un usuario con 0 Pokémon o que no existe en la base: respuesta de error, no excepción.
5. `/api/usuario` de un login inexistente devuelve 404 JSON, y fallar Helix en `/api/meta` devuelve el último valor guardado en lugar de un 500.

---

### Task 1: Scaffold y constantes compartidas

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `netlify.toml`, `.gitignore`, `.env.example`, `index.html`
- Create: `shared/constants.ts`, `shared/types.ts`
- Test: `tests/constants.test.ts`

**Interfaces:**
- Produces: `ECONOMY` (objeto con las cifras de Global Constraints), `MILESTONES: number[]`, `POINTS_PER_POKEMON = 500`, `SHINY_RATE = 0.04`, `CHALLENGE_TTL_MS = 90_000`, `MESSAGE_COOLDOWN_MS = 5_000`, `MAX_EMOTES_PER_MESSAGE = 10`; tipos `PokemonType`, `Tier = 'C'|'B'|'A'|'S'|'Z'`, `PokemonSpecies`, `OwnedPokemon`, `UserDoc`, `BattleDoc`, `ConfigDoc`.

- [ ] **Step 1: Test** `tests/constants.test.ts`: `MILESTONES` es `[5,15,25,40,55,75,100]`; `ECONOMY.follow === 100`; `ECONOMY.battleWin === 50`; `POINTS_PER_POKEMON === 500`.
- [ ] **Step 2:** `git init`, `npm init`, instalar `react react-dom react-router-dom mongodb @netlify/functions` y dev `vite @vitejs/plugin-react typescript vitest @types/react @types/react-dom @types/node netlify-cli`. Run `npx vitest run` → FAIL (módulo no existe).
- [ ] **Step 3:** Crear `shared/constants.ts` y `shared/types.ts`; `netlify.toml` con `[build] command="npm run build" publish="dist" functions="netlify/functions"` y redirect SPA `/* → /index.html 200`; `.env.example` con `MONGODB_URI, MONGODB_DB, TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, TWITCH_EVENTSUB_SECRET, TWITCH_BROADCASTER_ID, TOKEN_ENCRYPTION_KEY, ADMIN_SECRET, SITE_URL`.
- [ ] **Step 4:** `npx vitest run` → PASS. `npm run build` compila.
- [ ] **Step 5: Commit** `chore: scaffold project and shared constants`

---

### Task 2: Tiers y seed del pool de Pokémon

**Files:**
- Create: `netlify/functions/_lib/tiers.ts`, `scripts/seed-pokemon.ts`
- Test: `tests/tiers.test.ts`

**Interfaces:**
- Consumes: `Tier`, `PokemonSpecies` de `shared/types.ts`.
- Produces: `classifyTier(bst: number, isLegendaryOrMythical: boolean): Tier`.

- [ ] **Step 1: Test** `tests/tiers.test.ts`: `classifyTier(399,false)==='C'`, `(400,false)==='B'`, `(499,false)==='B'`, `(500,false)==='A'`, `(569,false)==='A'`, `(570,false)==='S'`, `(680,true)==='Z'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar `classifyTier`. Script `scripts/seed-pokemon.ts`: recorre `pokemon-species` 1..N de PokeAPI (solo especies base, variedad `is_default`), calcula BST sumando `stats`, y hace upsert en `pokemon_pool` con `{id, name, types, bst, tier, isLegendary, sprite, shinySprite}` (sprites `official-artwork` del repo PokeAPI/sprites). Se ejecuta con `npx tsx scripts/seed-pokemon.ts` y es idempotente.
- [ ] **Step 4:** Run tests → PASS.
- [ ] **Step 5: Commit** `feat: tier classification and pokemon pool seed`

---

### Task 3: Motor de puntos y antispam

**Files:**
- Create: `netlify/functions/_lib/points.ts`
- Test: `tests/points.test.ts`

**Interfaces:**
- Consumes: constantes de Task 1.
- Produces: `scoreChatMessage(input: {now: number; lastScoredAt: number | null; emoteCount: number; isBot: boolean}): {points: number; scoredAt: number | null}`; `bitsPoints(bits: number): number`; `pokemonDue(prevPoints: number, newPoints: number): number` (cuántos hitos de 500 se cruzan).

- [ ] **Step 1: Test** `tests/points.test.ts`: mensaje sin emotes → 1; con 3 emotes → 4; con 25 emotes → 11 (tope 10); segundo mensaje a 3 s de `lastScoredAt` → `points 0` y `scoredAt null`; a 5 s → puntúa; `isBot` → 0; `bitsPoints(50)=1`, `(100)=1`, `(101)=10`, `(499)=10`, `(500)=20`; `pokemonDue(499,500)=1`, `(450,1050)=2`, `(0,499)=0`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar las tres funciones puras.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: points engine with antispam`

---

### Task 4: Entrega de Pokémon y equipo

**Files:**
- Create: `netlify/functions/_lib/team.ts`
- Test: `tests/team.test.ts`

**Interfaces:**
- Consumes: `OwnedPokemon`, `PokemonSpecies`, `SHINY_RATE`.
- Produces: `tierForAward(awardIndex: number, rng: () => number): Tier` (1–3 → C, 4–6 → B, 7–10 → A, 11–14 → S, ≥15 → Z con 50 % o S); `awardPokemon(state: {team: OwnedPokemon[]; box: OwnedPokemon[]; awardCount: number}, pool: PokemonSpecies[], rng: () => number): {team: OwnedPokemon[]; box: OwnedPokemon[]; awardCount: number; awarded: OwnedPokemon}`.

- [ ] **Step 1: Test** `tests/team.test.ts` con `rng` determinista: con equipo vacío el Pokémon va al equipo; con 6 en el equipo y nuevo BST mayor que el mínimo, sustituye al de menor BST y este pasa a `box`; con nuevo BST menor o igual que el mínimo, el nuevo va a `box` y el equipo no cambia; `rng()` devuelto `0.03` marca `shiny: true`, `0.05` marca `false`; `tierForAward(1)==='C'`, `(4)==='B'`, `(7)==='A'`, `(11)==='S'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar; elegir al azar dentro del pool filtrado por tier, sin repetir especie ya en el equipo salvo que no queden candidatas.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: pokemon award and team replacement`

---

### Task 5: Combate y ciclo de vida de los retos

**Files:**
- Create: `netlify/functions/_lib/typeChart.ts`, `netlify/functions/_lib/battle.ts`, `netlify/functions/_lib/challenges.ts`
- Test: `tests/battle.test.ts`, `tests/challenges.test.ts`

**Interfaces:**
- Consumes: `OwnedPokemon`, `BattleDoc`, `CHALLENGE_TTL_MS`.
- Produces: `typeMultiplier(attack: PokemonType, defender: PokemonType[]): number` (tabla completa de 18 tipos, producto de multiplicadores); `resolveBattle(teamA: OwnedPokemon[], teamB: OwnedPokemon[], rng: () => number): {winner: 'A'|'B'; duels: {a: string; b: string; winner: 'A'|'B'}[]}` (duelo por posición, puntuación `bst × ventaja_de_tipo × (0.85 + rng()*0.3)`, hueco vacío pierde, empate global lo decide `rng`); `createChallenge(ctx: {now: number; challenger: UserDoc; opponent: UserDoc | null; openByChallenger: BattleDoc | null}): {ok: true; battle: BattleDoc} | {ok: false; reason: 'self'|'no_team'|'opponent_no_team'|'unknown_opponent'|'already_open'}`; `acceptChallenge(ctx: {now: number; pending: BattleDoc | null}): {ok: true} | {ok: false; reason: 'none'|'expired'}`; `pairRewardAllowed(lastWinAtForPair: number | null, now: number): boolean` (una vez por hora).

- [ ] **Step 1: Test** `tests/battle.test.ts`: `typeMultiplier('fire',['grass'])===2`, `('fire',['water'])===0.5`, `('normal',['ghost'])===0`, `('fire',['grass','bug'])===4`; con RNG fijo, un equipo con ventaja de tipo gana; equipo B vacío → gana A; el registro tiene un duelo por posición.
- [ ] **Step 2: Test** `tests/challenges.test.ts`: auto-reto → `reason 'self'`; retador sin Pokémon → `'no_team'`; rival `null` → `'unknown_opponent'`; reto abierto previo → `'already_open'`; `acceptChallenge` con `now - createdAt = 91_000` → `'expired'`, con `null` → `'none'`; `pairRewardAllowed(now-30*60_000, now)===false`, `(now-61*60_000, now)===true`, `(null, now)===true`.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implementar los tres módulos.
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6: Commit** `feat: type chart, battle resolution and challenge rules`

---

### Task 6: Parser de comandos y emotes

**Files:**
- Create: `netlify/functions/_lib/commands.ts`, `netlify/functions/_lib/emotes.ts`
- Test: `tests/commands.test.ts`, `tests/emotes.test.ts`

**Interfaces:**
- Produces: `parseCommand(text: string): {name: 'combate'|'acepto'; target: string} | null` (login en minúsculas, sin `@`, tolera espacios y mayúsculas); `countEmotes(input: {fragments: {type: string; text: string}[]; sevenTvNames: Set<string>}): number` (fragmentos `emote` de Twitch + palabras presentes en `sevenTvNames`); `fetchSevenTvEmoteNames(twitchUserId: string, fetchFn?: typeof fetch): Promise<Set<string>>` (devuelve conjunto vacío si la API falla).

- [ ] **Step 1: Test** `tests/commands.test.ts`: `'!combate @UserA'` y `'  !COMBATE   usera '` → `{name:'combate', target:'usera'}`; `'!acepto @Retador'` → `{name:'acepto', target:'retador'}`; `'!combate'` → `null`; `'hola'` → `null`.
- [ ] **Step 2: Test** `tests/emotes.test.ts`: 2 fragmentos `emote` + 1 palabra 7TV → 3; `fetchSevenTvEmoteNames` con `fetchFn` que lanza → `Set` vacío.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implementar; caché en memoria de 10 minutos para el set de 7TV.
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6: Commit** `feat: command parser and emote counting`

---

### Task 7: Seguridad de EventSub y función `twitch-eventsub`

**Files:**
- Create: `netlify/functions/_lib/twitchSignature.ts`, `netlify/functions/_lib/db.ts`, `netlify/functions/_lib/handlers.ts`, `netlify/functions/twitch-eventsub.ts`
- Test: `tests/signature.test.ts`, `tests/handlers.test.ts`

**Interfaces:**
- Consumes: todo lo de Tasks 3–6.
- Produces: `verifyTwitchSignature(input: {secret: string; messageId: string; timestamp: string; body: string; signature: string; now: number}): boolean`; `getDb(): Promise<Db>`; `handleNotification(deps: {db: Db; say: (text: string) => Promise<void>; rng: () => number; now: () => number; sevenTvNames: Set<string>}, type: string, event: any, messageId: string): Promise<void>` (enruta `channel.chat.message`, `channel.follow`, y con `config.affiliate` los de sub/cheer); la función responde a `webhook_callback_verification` con el `challenge` y a `revocation` con 204.

- [ ] **Step 1: Test** `tests/signature.test.ts`: firma correcta → `true`; cuerpo alterado → `false`; `timestamp` de hace 11 minutos → `false`.
- [ ] **Step 2: Test** `tests/handlers.test.ts` (Mongo falso en memoria): mismo `messageId` dos veces suma 1 punto una sola vez; mensaje del propio bot no suma; cruzar 500 puntos añade un Pokémon y el bot lo anuncia; `channel.follow` suma 100 una sola vez por usuario; `!combate @b` con `b` sin Pokémon llama a `say` con un error y no crea reto; `!acepto @a` sin reto vigente avisa y no crea combate; reto aceptado por dos usuarios con equipo guarda el combate `finished` y suma 50 al ganador salvo cooldown de par; con `affiliate=false` un evento de cheer se ignora.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implementar. Verificación con `crypto.createHmac('sha256', secret)` y comparación en tiempo constante; deduplicación por inserción en `events` con índice único y TTL (7 días); la función devuelve 2xx en cuanto procesa y no hace trabajo lento (el set de 7TV se lee de caché).
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6: Commit** `feat: eventsub webhook with signature check and game handlers`

---

### Task 8: OAuth, tokens, envío al chat y alta de suscripciones

**Files:**
- Create: `netlify/functions/_lib/tokens.ts`, `netlify/functions/_lib/twitchApi.ts`, `netlify/functions/twitch-auth.ts`, `netlify/functions/setup-eventsub.ts`
- Test: `tests/tokens.test.ts`, `tests/twitchApi.test.ts`

**Interfaces:**
- Produces: `encrypt(plain: string, key: string): string` / `decrypt(payload: string, key: string): string` (AES-256-GCM); `saveToken(db: Db, role: 'broadcaster'|'bot', token: {accessToken: string; refreshToken: string; expiresAt: number; scopes: string[]}): Promise<void>`; `getSenderToken(db: Db): Promise<{role: 'bot'|'broadcaster'; accessToken: string}>` (bot si existe, si no broadcaster; refresca si caduca); `sendChatMessage(db: Db, text: string, fetchFn?: typeof fetch): Promise<void>`; `neededSubscriptions(affiliate: boolean): {type: string; version: string}[]` (siempre `channel.chat.message` y `channel.follow` v2; con `affiliate` también `channel.subscribe`, `channel.subscription.gift`, `channel.subscription.message`, `channel.cheer`).
- `twitch-auth` inicia el flujo (`?role=broadcaster|bot`) y recibe el callback; `setup-eventsub` requiere cabecera `Authorization: Bearer ADMIN_SECRET`.

- [ ] **Step 1: Test** `tests/tokens.test.ts`: `decrypt(encrypt(x,k),k)===x`; clave incorrecta lanza; `getSenderToken` devuelve `role 'bot'` si hay bot y `'broadcaster'` si no.
- [ ] **Step 2: Test** `tests/twitchApi.test.ts`: `neededSubscriptions(false)` tiene 2 elementos y ninguno con `cheer`; `(true)` incluye `channel.cheer`; `sendChatMessage` con `fetchFn` simulado llama a `POST https://api.twitch.tv/helix/chat/messages` con `broadcaster_id`, `sender_id` y `message` recortado a 500 caracteres.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4:** Implementar; scopes de broadcaster: `user:read:chat user:write:chat moderator:read:followers` (más `channel:read:subscriptions bits:read` solo con `affiliate`); scopes de bot: `user:read:chat user:write:chat user:bot`. `state` aleatorio guardado y comprobado en el callback.
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6: Commit** `feat: twitch oauth, token storage, chat sender and subscription setup`

---

### Task 9: API de lectura

**Files:**
- Create: `netlify/functions/ranking.ts`, `netlify/functions/combates.ts`, `netlify/functions/usuario.ts`, `netlify/functions/buscar.ts`, `netlify/functions/meta.ts`
- Test: `tests/api.test.ts`

**Interfaces:**
- Produces (rutas con `export const config = {path: '/api/...'}`): `GET /api/ranking?by=points|messages|emotes|wins|bst&limit=100` → `{items: {login, displayName, value}[]}`; `GET /api/combates` → `{active: [], pending: [], recent: BattleDoc[]}` (aplica caducidad perezosa: marca `expired` los retos de más de 90 s); `GET /api/usuario?login=x` → perfil con `team`, `box`, `points`, o 404 `{error:'not_found'}`; `GET /api/buscar?q=ab` → hasta 10 logins que empiezan por `q`; `GET /api/meta` → `{goal: 100, current, milestones: {at, reward, reached}[], affiliate}` con el valor de followers leído de Helix y guardado en `config.lastFollowers`.

- [ ] **Step 1: Test** `tests/api.test.ts` con lógica extraída a funciones puras en `_lib/queries.ts`: ranking ordenado por `by`; 404 para login inexistente; `milestones` marca `reached` cuando `current >= at` (con `current=15` los dos primeros alcanzados); si Helix falla, `current` es `lastFollowers`; reto de 100 s pasa a `expired`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar `_lib/queries.ts` y las cinco funciones como envoltorios finos.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: read APIs for ranking, battles, profile, search and goal`

---

### Task 10: Frontend (shell, Inicio, Combates, Rankings, Buscar, Perfil)

**Files:**
- Create: `src/main.tsx`, `src/App.tsx`, `src/styles.css`, `src/lib/api.ts`, `src/lib/usePolling.ts`
- Create: `src/components/{Layout,GoalBar,PokemonCard,SocialLinks,EconomyGuide}.tsx`
- Create: `src/pages/{Home,Battles,Rankings,Search,Profile}.tsx`
- Test: `tests/frontend.test.tsx` (Vitest + Testing Library)

**Interfaces:**
- Consumes: rutas de Task 9 y constantes de Task 1.
- Produces: `usePolling<T>(fetcher: () => Promise<T>, intervalMs: number): {data: T | null; error: Error | null}`; rutas `/`, `/combates`, `/rankings`, `/buscar`, `/usuario/:login`.

- [ ] **Step 1: Test** `tests/frontend.test.tsx`: `GoalBar` con `current=15, goal=100` muestra «15 / 100»; `EconomyGuide` con `affiliate=false` no contiene «Bits» ni «Resub» y sí «Follow»; `SocialLinks` renderiza enlaces a `https://youtube.com/@Danikileitor`, `https://github.com/Danikileitor`, `https://x.com/Danikileitor`, `https://instagram.com/Danikileitor` y `https://linktr.ee/Danikileitor`; `PokemonCard` con `shiny` muestra la insignia; `usePolling` repite la llamada al cabo de `intervalMs`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementar. Estilo oscuro con identidad propia (no copiar la de pokealexextensible.es), responsive en móvil; polling 5–10 s en Combates y 30–60 s en Rankings/Meta. Inicio: título del canal, enlace a `https://www.twitch.tv/xdanikileitor`, barra de meta con hitos, guía de economía y redes. Antes de maquetar, cargar la skill `frontend-design`.
- [ ] **Step 4:** Run tests → PASS; `npm run build` compila.
- [ ] **Step 5: Commit** `feat: react frontend with home, battles, rankings, search and profile`

---

### Task 11: Despliegue y documentación

**Files:**
- Create: `README.md`
- Modify: `netlify.toml` (cabeceras de seguridad y `[functions] node_bundler = "esbuild"`)

**Interfaces:**
- Consumes: todo lo anterior.

- [ ] **Step 1:** Escribir `README.md` en español: crear el clúster en Atlas y permitir acceso desde Netlify; rellenar variables de `.env.example` en Netlify; ejecutar el seed (`npx tsx scripts/seed-pokemon.ts`); crear la app en Twitch Developer Console con redirect `SITE_URL/api/twitch-auth`; autorizar `broadcaster`; llamar a `setup-eventsub` con el `ADMIN_SECRET`; cómo activar `affiliate` y reautorizar scopes; cómo añadir la cuenta bot (autorizar con `?role=bot`, sin cambios de código); cómo cambiar hitos y recompensas en `config`.
- [ ] **Step 2:** Run `npm test && npm run build` → todo en verde.
- [ ] **Step 3:** `git remote add origin <repo de GitHub del usuario>` y push cuando el usuario indique la URL; conectar el repo en Netlify (pasos en el README).
- [ ] **Step 4: Commit** `docs: deployment guide and security headers`

---

## Autorrevisión

- **Cobertura de la spec:** páginas (T10), puntos/antispam (T3), Pokémon/tiers/caja (T2, T4), combates y reglas (T5, T7), emotes Twitch+7TV (T6), meta de followers y affiliate (T8, T9, T10), seguridad HMAC/dedupe/tokens cifrados (T7, T8), bot/broadcaster (T8), redes (T10), despliegue (T11).
- **Consistencia de tipos:** `OwnedPokemon`, `BattleDoc`, `UserDoc` salen de `shared/types.ts` (T1) y se consumen igual en T4, T5, T7 y T9.
- **Fuera de plan (YAGNI):** formas de Pokémon, login de viewers, replay animado de combates.

# Randomlocke de xDanikileitor

Web para el canal de Twitch **xDanikileitor**: el chat gana puntos, cada 500 puntos recibe un Pokémon aleatorio y los viewers pueden retarse con `!combate` y ver su equipo en el chat con `!equipo` (o `!equipo @usuario`; responde como máximo una vez cada 20 s por persona). Hay rankings, buscador de viewers y una meta de followers.

- **Front:** Vite + React + TypeScript (`src/`).
- **Backend:** Netlify Functions (`netlify/functions/`), con los eventos del chat recibidos por EventSub (webhooks de Twitch).
- **Datos:** MongoDB Atlas.
- **Diseño y decisiones:** `docs/superpowers/specs/2026-12-02-randomlocke-web-design.md`.

> **Estado:** la lógica de juego, la verificación de firmas y la interfaz están cubiertas por tests (`npm test`).
> Las funciones que hablan con Twitch y con Atlas (`twitch-auth`, `setup-eventsub`, `twitch-eventsub`, la API de lectura) están
> comprobadas con tipos y con dobles de prueba, pero **no se han ejecutado todavía contra Twitch ni Atlas reales**.
> Sigue la guía de abajo y revisa el primer evento real en los logs de Netlify.

## Puesta en marcha

### 1. Base de datos en Atlas

1. Crea un clúster gratuito en [MongoDB Atlas](https://www.mongodb.com/atlas) y un usuario de base de datos con contraseña larga y permiso de lectura y escritura solo sobre la base `randomlocke`.
2. En **Network Access** permite el acceso desde cualquier IP (`0.0.0.0/0`). Netlify no usa IPs fijas, así que no se puede acotar; por eso la contraseña del usuario debe ser fuerte y el usuario no debe tener más permisos de los necesarios.
3. Copia la cadena de conexión (`mongodb+srv://...`).

### 2. App de Twitch

1. En la [consola de desarrolladores de Twitch](https://dev.twitch.tv/console) crea una aplicación (tipo **Confidential**).
2. En **OAuth Redirect URLs** añade `https://TU-SITIO.netlify.app/api/twitch-auth` (el mismo valor que `SITE_URL` más `/api/twitch-auth`).
3. Guarda el **Client ID** y genera un **Client Secret**.
4. Averigua el ID numérico de tu canal (`TWITCH_BROADCASTER_ID`):

   ```bash
   TOKEN=$(curl -s -X POST "https://id.twitch.tv/oauth2/token" \
     -d "client_id=TU_CLIENT_ID&client_secret=TU_CLIENT_SECRET&grant_type=client_credentials" | jq -r .access_token)
   curl -s -H "Authorization: Bearer $TOKEN" -H "Client-Id: TU_CLIENT_ID" \
     "https://api.twitch.tv/helix/users?login=xdanikileitor" | jq -r '.data[0].id'
   ```

### 3. Variables de entorno

Genera los secretos propios con `openssl rand -hex 32` y cárgalos en Netlify (**Site configuration → Environment variables**) o en un `.env` local copiando `.env.example`:

| Variable | Qué es |
|---|---|
| `MONGODB_URI` | Cadena de conexión de Atlas |
| `MONGODB_DB` | Nombre de la base (por defecto `randomlocke`) |
| `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` | Credenciales de la app de Twitch |
| `TWITCH_EVENTSUB_SECRET` | Secreto aleatorio con el que Twitch firma los webhooks (10–100 caracteres) |
| `TWITCH_BROADCASTER_ID` | ID numérico de tu canal (paso 2.4) |
| `TOKEN_ENCRYPTION_KEY` | Clave aleatoria con la que se cifran los tokens de Twitch guardados en Mongo. Si la cambias, hay que volver a autorizar las cuentas |
| `ADMIN_SECRET` | Contraseña para autorizar cuentas y dar de alta los eventos. Solo la usas tú |
| `SITE_URL` | URL pública del sitio, sin barra final |

### 4. Despliegue

1. Sube el proyecto a GitHub (el remoto se añade con `git remote add origin <URL-de-tu-repo>` y `git push -u origin main`).
2. En Netlify elige **Add new site → Import an existing project**, conecta el repositorio y deja que lea `netlify.toml` (build `npm run build`, publicación `dist`, funciones en `netlify/functions`).
3. Añade las variables del paso 3 y vuelve a desplegar.

### 5. Rellenar el catálogo de Pokémon

Desde tu ordenador, con `MONGODB_URI` (y `MONGODB_DB`) en el entorno:

```bash
npm install
npx tsx scripts/seed-pokemon.ts
```

Descarga de PokéAPI las especies base de la Pokédex nacional (sin formas) y las guarda en `pokemon_pool`. Se puede repetir sin problema. Sin este paso nadie recibe Pokémon.

### 6. Conectar Twitch

1. Autoriza tu cuenta abriendo en el navegador (con la sesión de **xDanikileitor** iniciada):

   ```
   https://TU-SITIO.netlify.app/api/twitch-auth?role=broadcaster&key=TU_ADMIN_SECRET
   ```

   Se guarda el token cifrado. Si la cuenta no coincide con `TWITCH_BROADCASTER_ID`, no se guarda nada.
2. Da de alta los eventos:

   ```bash
   curl -X POST -H "Authorization: Bearer TU_ADMIN_SECRET" https://TU-SITIO.netlify.app/api/setup-eventsub
   ```

   La respuesta lista cada suscripción como `creada` o `ya existía`. Puedes repetirlo cuando quieras. Twitch comprueba que tu URL responde, así que el sitio ya tiene que estar desplegado.
3. Da sus recompensas a los followers que ya lo eran (+100 puntos del follow y un Pokémon de regalo si no tienen ninguno):

   ```bash
   curl -X POST -H "Authorization: Bearer TU_ADMIN_SECRET" https://TU-SITIO.netlify.app/api/backfill-followers
   ```

   Responde `finished: true` cuando ha terminado; si dice `false`, vuelve a lanzarlo. Se puede repetir sin riesgo: nadie cobra dos veces. Los followers nuevos reciben todo esto solos al dar follow.
4. Escribe en tu chat desde otra cuenta y mira **Netlify → Logs → Functions → `twitch-eventsub`**. Después de un mensaje, esa cuenta debería aparecer en `/rankings`.

## Cambiar la configuración

Todo vive en un único documento de la colección `config` de Atlas, con `_id: "main"`. Lo que no esté en el documento usa los valores por defecto, así que basta con crearlo con los campos que quieras cambiar:

```json
{
  "_id": "main",
  "followerGoal": 100,
  "milestones": [
    { "at": 5, "reward": "Tu recompensa real" },
    { "at": 15, "reward": "Otra recompensa" }
  ]
}
```

- **Recompensas e hitos:** edita `milestones` (la lista entera, en orden creciente de `at`). Las recompensas que hay ahora son de ejemplo y la web las muestra tal cual.
- **Meta:** `followerGoal`.
- **Cuentas que no puntúan:** `botLogins` (por defecto `nightbot`, `streamelements`, `streamlabs` y `moobot`). Si lo editas, incluye también esas si las usas.

## Cuando seas afiliado

1. En `config` pon `"affiliate": true`.
2. Vuelve a autorizar tu cuenta (paso 6.1) para que Twitch conceda los permisos de subs y bits.
3. Vuelve a ejecutar `setup-eventsub` (paso 6.2): crea las suscripciones que faltan (subs, regalos, resubs y bits).

La web muestra entonces las filas de subs y bits en «Cómo se ganan puntos». Twitch rechaza esas suscripciones en canales sin afiliación, por eso están desactivadas por defecto.

## Añadir una cuenta bot más adelante

Ahora responde tu propia cuenta. Para que lo haga otra cuenta (por ejemplo `DanikiBot`):

1. Crea la cuenta en Twitch.
2. Abre, con la sesión **de la cuenta bot** iniciada:

   ```
   https://TU-SITIO.netlify.app/api/twitch-auth?role=bot&key=TU_ADMIN_SECRET
   ```

3. Listo. A partir de ese momento los mensajes del bot salen con esa cuenta, y su nombre se añade solo a `botLogins` para que no gane puntos. No hay que tocar código ni repetir `setup-eventsub`.

Opcional: hazla moderadora de tu canal para que Twitch no limite sus mensajes.

## Desarrollo local

```bash
npm install
npm test            # tests
npm run dev         # solo el front (las llamadas a /api no responden)
npx netlify-cli dev # front + funciones, con las variables de un .env
npm run build       # comprueba tipos y genera dist/
```

## Límites que conviene conocer

- **Tu cuenta no puntúa ni puede retar.** Los mensajes de la cuenta del streamer se ignoran a propósito, para que las respuestas del bot (mientras use tu cuenta) no se cuenten como actividad.
- **Cada mensaje del chat es una llamada a una función.** El plan gratuito de Netlify tiene un tope mensual de invocaciones; con un chat pequeño sobra, pero si el canal crece conviene revisar el consumo.
- **Si el procesamiento de un evento falla** (por ejemplo, Atlas caído un momento), la función responde con un error y Twitch reenvía el evento. Si el fallo dura mucho, Twitch puede desactivar las suscripciones: vuelve a ejecutar `setup-eventsub` y se recrean las que falten.
- **Mensajes simultáneos del mismo viewer** no se pisan entre sí: cada guardado comprueba que nadie haya modificado al usuario y, si es así, se repite con los datos actuales. Un `!acepto` doble solo resuelve el combate una vez.
- **El «tiempo real» es de unos segundos:** la web consulta la API cada 7 s (combates) y cada 30–60 s (rankings y meta), y la API guarda respuestas en caché durante unos segundos.
- **El directo y el chat de la portada** son reproductores incrustados de Twitch. Twitch solo los muestra en el dominio indicado en `parent`, que la web rellena sola con el dominio desde el que se visita. Si pones un dominio propio, no hace falta cambiar nada. El reproductor entra silenciado (los navegadores bloquean el sonido automático) y se queda en una esquina al cambiar de página; la × lo cierra hasta que vuelvas al inicio.
- **Los followers** se leen de Twitch como mucho una vez por minuto; si Twitch falla, se muestra el último valor guardado.
- Los combates se resuelven al instante cuando el rival escribe `!acepto`, por eso la web nunca muestra uno «en curso».

## Chat en directo de la web

El recuadro de chat del inicio no es el embed de Twitch: es un historial propio (`/api/actividad`) que se rellena con cada mensaje y cada follow que llega por EventSub. Cada línea muestra el badge de follower (corazón), el nombre, los puntos totales, el mensaje y los puntos que dio. Las líneas se guardan en la colección `activity` y caducan a los 2 días. Para escribir hay que hacerlo en Twitch (botón «Escribir en Twitch»). El badge sale para quien ya consta como follower: los antiguos lo tendrán tras lanzar `backfill-followers`.

## Panel de administración (`/admin`)

Página oculta (no aparece en el menú, lleva `noindex`). Pide `ADMIN_SECRET`, que se envía como `Authorization: Bearer` a cada función de administración (`/api/admin-status`, `/api/setup-eventsub`, `/api/backfill-followers`); la página no da acceso por sí sola. Muestra cifras, cuentas de Twitch conectadas, suscripciones de EventSub y avisos (clave débil, streamer sin autorizar, catálogo vacío, falta `channel.chat.message`), y permite crear las suscripciones y repartir las recompensas a followers antiguos (repite hasta terminar). La clave se guarda solo en `sessionStorage` (se borra al cerrar la pestaña o al cerrar sesión). Usa una clave larga y aleatoria.

El panel también permite **regalar Pokémon** (a usuarios concretos o a todos, con tier y cantidad; con el equipo completo mejora al de menor BST y nunca gasta los premios por puntos) y **registrar un usuario** a mano (se busca su id real en Twitch; opcionalmente con lo de un follower). Funciones: `/api/admin-gift` y `/api/admin-user`, ambas con `Authorization: Bearer ADMIN_SECRET`.

Además: **corregir puntos** (`/api/admin-points`: suma o resta con un motivo obligatorio; sumar da los Pokémon que desbloquee, restar nunca quita Pokémon ni baja de 0), **participación del streamer** (`/api/admin-settings`: por defecto el streamer no puntúa ni combate; activándolo juega como un viewer más, salvo que esté en la lista de bots), **bots ignorados** (`/api/admin-bots`: añadir o quitar cuentas que no puntúan) e **historial de acciones** (`/api/admin-audit`: las últimas 50 acciones del panel, guardadas en la colección `audit`; si el registro falla, la acción no se rompe).

## Overlay para OBS

`/overlay` es una página con fondo transparente que enseña, de una en una, las alertas de **nuevo follow**, de **Pokémon conseguido / mejorado / shiny / regalado**. En OBS: *Fuentes → Navegador* con la URL `https://xdanikileitor.netlify.app/overlay`, tamaño 1920×1080 y sin marcar "Apagar fuente cuando no esté visible". Al abrirlo no repite lo que ya estaba en el historial; solo anuncia lo nuevo. También anuncia los **combates terminados** (ganador, rival y marcador).

## Historial en el perfil

Cada perfil (`/usuario/<login>`) muestra los **últimos 20 premios** (conseguido, mejorado, shiny o regalo) y los **últimos 10 combates** (victoria o derrota, rival y marcador). Los premios se guardan en el propio usuario (`prizes`, máximo 30), así que solo aparecen los conseguidos a partir de que existe este historial; los combates salen de la colección `battles` (índices por retador y por rival).

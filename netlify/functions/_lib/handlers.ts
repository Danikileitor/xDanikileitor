import {
  CHALLENGE_TTL_MS,
  ECONOMY,
  MAX_EMOTES_PER_MESSAGE,
} from "../../../shared/constants";
import type { ActivityDoc, Tier, UserDoc } from "../../../shared/types";
import { resolveBattle } from "./battle";
import {
  acceptChallenge,
  createChallenge,
  pairRewardAllowed,
} from "./challenges";
import { parseCommand, type ParsedCommand } from "./commands";
import { countEmotes } from "./emotes";
import { bitsPoints, pokemonOwed, scoreChatMessage } from "./points";
import type { Repo } from "./repo";
import {
  adminGiftPokemon,
  awardPokemon,
  giftPokemon,
  type AwardResult,
} from "./team";

export interface Deps {
  repo: Repo;
  say: (text: string) => Promise<void>;
  rng: () => number;
  now: () => number;
  sevenTvNames: Set<string>;
}

const MAX_SAVE_ATTEMPTS = 5;
const MAX_FEED_TEXT = 200;

async function announce(deps: Deps, text: string) {
  try {
    await deps.say(text);
  } catch (err) {
    console.error("say failed", err);
  }
}

/** Apunta una línea en el chat en directo de la web. Si falla no pasa nada: los puntos ya están guardados. */
async function recordActivity(deps: Deps, entry: ActivityDoc) {
  try {
    await deps.repo.recordActivity(entry);
  } catch (err) {
    console.error("recordActivity failed", err);
  }
}

async function announceAll(deps: Deps, messages: string[]) {
  for (const text of messages) await announce(deps, text);
}

function newUser(
  id: string,
  login: string,
  displayName: string,
  now: number,
): UserDoc {
  return {
    twitchId: id,
    login: login.toLowerCase(),
    displayName,
    points: 0,
    messages: 0,
    emotes: 0,
    wins: 0,
    team: [],
    awardCount: 0,
    lastScoredAt: null,
    followed: false,
    createdAt: now,
  };
}

/**
 * Lee al usuario, aplica `mutate` y lo guarda con escritura condicional. Si otra invocación lo modificó entre
 * medias, relee y repite, de modo que ninguna actualización se pierde. `mutate` devuelve los mensajes del bot,
 * que se anuncian solo después de guardar (un intento fallido no habla en el chat).
 */
async function updateUser(
  deps: Deps,
  id: string,
  login: string,
  displayName: string,
  mutate: (user: UserDoc) => Promise<string[]> | string[],
  options: { recordAwards?: boolean } = {},
): Promise<{ user: UserDoc; messages: string[] }> {
  for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
    const user =
      (await deps.repo.getUserById(id)) ??
      newUser(id, login, displayName, deps.now());
    const messages = await mutate(user);
    if (await deps.repo.saveUser(user)) {
      // Los premios se apuntan solo tras guardar: si hubo conflicto y se reintenta, el intento perdido no deja rastro.
      if (options.recordAwards !== false) await recordAwards(deps, user);
      return { user, messages };
    }
  }
  throw new Error(
    `No se pudo guardar al usuario ${id}: demasiados conflictos de escritura`,
  );
}

interface AwardNote {
  result: AwardResult;
  gift: boolean;
}

/** Premios ocurridos durante un `mutate`, a la espera de que se guarde al usuario (la clave es el documento de cada intento). */
const pendingAwards = new WeakMap<UserDoc, AwardNote[]>();

const MAX_PRIZE_HISTORY = 30;

function noteAward(
  user: UserDoc,
  result: AwardResult,
  gift: boolean,
  at: number,
) {
  if (!result.awarded) return;
  // El historial viaja con el usuario: se guarda (o se descarta en un reintento) junto con el resto de cambios.
  user.prizes = [
    ...(user.prizes ?? []),
    {
      at,
      name: result.awarded.name,
      tier: result.awarded.tier,
      shiny: result.awarded.shiny,
      sprite: result.awarded.sprite,
      outcome: result.outcome === "maxed" ? "added" : result.outcome,
      gift,
      ...(result.upgradedFrom ? { from: result.upgradedFrom.name } : {}),
    },
  ].slice(-MAX_PRIZE_HISTORY);
  pendingAwards.set(user, [
    ...(pendingAwards.get(user) ?? []),
    { result, gift },
  ]);
}

async function recordAwards(deps: Deps, user: UserDoc) {
  const notes = pendingAwards.get(user) ?? [];
  pendingAwards.delete(user);
  for (const { result, gift } of notes) {
    const awarded = result.awarded!;
    await recordActivity(deps, {
      kind: "award",
      // +1 ms: en el historial el premio sale justo después del mensaje que lo causó.
      at: deps.now() + 1,
      login: user.login,
      displayName: user.displayName,
      follower: user.followed,
      totalPoints: user.points,
      gained: 0,
      emotes: 0,
      award: {
        name: awarded.name,
        tier: awarded.tier,
        shiny: awarded.shiny,
        sprite: awarded.sprite,
        outcome: result.outcome === "maxed" ? "added" : result.outcome,
        gift,
        ...(result.upgradedFrom ? { from: result.upgradedFrom.name } : {}),
      },
    });
  }
}

/** Anuncio del bot para un premio. `gift` cambia el texto cuando el Pokémon nuevo es un regalo. */
function awardMessage(
  displayName: string,
  result: AwardResult,
  gift: boolean,
): string {
  const { awarded, upgradedFrom } = result;
  const who = `@${displayName}`;
  if (!awarded)
    return `🏅 ${who} ya tiene el equipo al máximo: nada que mejorar`;
  const shiny = awarded.shiny ? " ✨shiny" : "";
  if (result.outcome === "shiny")
    return `✨ ${who} ha hecho shiny a ${awarded.name} (tier ${awarded.tier})`;
  if (upgradedFrom)
    return `⬆️ ${who} ha mejorado a ${upgradedFrom.name} en ${awarded.name}${shiny} (tier ${awarded.tier})`;
  return gift
    ? `🎁 ${who} recibe a ${awarded.name}${shiny} de regalo (tier ${awarded.tier})`
    : `🎉 ${who} ha conseguido a ${awarded.name}${shiny} (tier ${awarded.tier})`;
}

/** Suma puntos y entrega los Pokémon que le correspondan. No guarda: devuelve los anuncios del bot. */
async function grantPoints(
  deps: Deps,
  user: UserDoc,
  amount: number,
): Promise<string[]> {
  if (amount <= 0) return [];
  user.points += amount;
  const owed = pokemonOwed(user.points, user.awardCount);
  if (owed === 0) return [];

  const pool = await deps.repo.getPool();
  if (pool.length === 0) return []; // se recupera en la siguiente ocasión: lo debido sale del total de puntos

  const messages: string[] = [];
  for (let i = 0; i < owed; i++) {
    const result = awardPokemon(
      { team: user.team, awardCount: user.awardCount },
      pool,
      deps.rng,
    );
    user.team = result.team;
    user.awardCount = result.awardCount;
    noteAward(user, result, false, deps.now());
    messages.push(awardMessage(user.displayName, result, false));
  }
  return messages;
}

/** Regalo para quien sigue el canal y aún no tiene ningún Pokémon. No guarda: devuelve los anuncios del bot. */
async function giftIfEmpty(deps: Deps, user: UserDoc): Promise<string[]> {
  if (user.team.length > 0) return [];
  const pool = await deps.repo.getPool();
  if (pool.length === 0) return []; // se entregará en la siguiente ocasión
  const result = giftPokemon(
    { team: user.team, awardCount: user.awardCount },
    pool,
    deps.rng,
  );
  user.team = result.team;
  noteAward(user, { ...result, outcome: "added" }, true, deps.now());
  const shiny = result.awarded.shiny ? " ✨shiny" : "";
  return [
    `🎁 @${user.displayName} recibe a ${result.awarded.name}${shiny} de regalo por seguir el canal`,
  ];
}

/** Recompensas de un follower: los puntos del follow (una vez) y el regalo si sigue sin Pokémon. */
async function rewardFollower(deps: Deps, user: UserDoc): Promise<string[]> {
  const messages: string[] = [];
  if (!user.followed) {
    user.followed = true;
    messages.push(...(await grantPoints(deps, user, ECONOMY.follow)));
  }
  messages.push(...(await giftIfEmpty(deps, user)));
  return messages;
}

export interface FollowerRewardsResult {
  processed: number;
  rewarded: number;
  finished: boolean;
}

/**
 * Da a los followers que ya lo eran todo lo que les corresponde: los puntos del follow y un Pokémon si no tienen.
 * Se puede repetir sin riesgo (quien ya cobró no cobra de nuevo). Con `deadline` (ms) se detiene a tiempo para no
 * pasar el límite de la función; `finished: false` indica que hay que volver a lanzarlo. Solo habla una vez, al final.
 */
export async function grantFollowerRewards(
  deps: Deps,
  followers: { id: string; login: string; displayName: string }[],
  deadline = Infinity,
): Promise<FollowerRewardsResult> {
  let processed = 0;
  let rewarded = 0;
  for (const f of followers) {
    if (deps.now() >= deadline) return await finish(false);
    let changed = false;
    await updateUser(
      deps,
      f.id,
      f.login,
      f.displayName,
      async (u) => {
        const wasFollowed = u.followed;
        const had = u.team.length;
        await rewardFollower(deps, u);
        changed = !wasFollowed || u.team.length > had;
        return []; // sin anuncios individuales: solo el resumen final
      },
      { recordAwards: false },
    );
    processed += 1;
    if (changed) rewarded += 1;
  }
  return await finish(true);

  async function finish(done: boolean): Promise<FollowerRewardsResult> {
    if (rewarded > 0) {
      await announce(
        deps,
        `🎁 ${rewarded} followers de siempre han recibido sus recompensas de follow. ¡Mirad vuestro equipo!`,
      );
    }
    return { processed, rewarded, finished: done };
  }
}

async function onChatMessage(deps: Deps, event: any) {
  const config = await deps.repo.getConfig();
  const login = String(event.chatter_user_login ?? "").toLowerCase();
  const isBroadcaster = event.chatter_user_id === event.broadcaster_user_id;
  if (
    (isBroadcaster && !config.streamerPlays) ||
    config.botLogins.includes(login)
  )
    return;

  const text: string = event.message?.text ?? "";
  const fragments = event.message?.fragments ?? [{ type: "text", text }];
  const emoteCount = countEmotes({
    fragments,
    sevenTvNames: deps.sevenTvNames,
  });

  let gained = 0;
  let scoredEmotes = 0;
  const { user, messages } = await updateUser(
    deps,
    event.chatter_user_id,
    login,
    event.chatter_user_name ?? login,
    async (u) => {
      const gift = u.followed ? await giftIfEmpty(deps, u) : [];
      const scored = scoreChatMessage({
        now: deps.now(),
        lastScoredAt: u.lastScoredAt,
        emoteCount,
        isBot: false,
      });
      gained = 0;
      scoredEmotes = 0;
      if (scored.scoredAt === null) return gift;
      gained = scored.points;
      scoredEmotes = Math.min(emoteCount, MAX_EMOTES_PER_MESSAGE);
      u.messages += 1;
      u.emotes += scoredEmotes;
      u.lastScoredAt = scored.scoredAt;
      return [...gift, ...(await grantPoints(deps, u, scored.points))];
    },
  );
  await announceAll(deps, messages);
  if (text.trim()) {
    await recordActivity(deps, {
      kind: "chat",
      at: deps.now(),
      login: user.login,
      displayName: user.displayName,
      follower: user.followed,
      totalPoints: user.points,
      gained,
      emotes: scoredEmotes,
      text: text.slice(0, MAX_FEED_TEXT),
    });
  }

  const command = parseCommand(text);
  if (command) await runCommand(deps, user, command);
}

async function runCommand(deps: Deps, user: UserDoc, command: ParsedCommand) {
  const { repo } = deps;
  const now = deps.now();
  const me = `@${user.displayName}`;

  if (command.name === "equipo") {
    await runTeamCommand(deps, user, command.target);
    return;
  }

  if (command.name === "combate") {
    const opponent = await repo.getUserByLogin(command.target);
    let open = await repo.findOpenByChallenger(user.twitchId);
    if (open && now - open.createdAt >= CHALLENGE_TTL_MS) {
      await repo.saveBattle({ ...open, status: "expired", finishedAt: now });
      open = null;
    }
    const result = createChallenge({
      now,
      challenger: user,
      opponent,
      openByChallenger: open,
    });
    if (!result.ok) {
      const reasons = {
        self: `${me}, no puedes retarte a ti mismo.`,
        no_team: `${me}, aún no tienes ningún Pokémon: sigue el canal para recibir uno de regalo o consigue 500 puntos.`,
        opponent_no_team: `${me}, @${command.target} todavía no tiene Pokémon.`,
        unknown_opponent: `${me}, no conozco a @${command.target}.`,
        already_open: `${me}, ya tienes un reto abierto.`,
      };
      await announce(deps, reasons[result.reason]);
      return;
    }
    await repo.insertBattle(result.battle);
    await announce(
      deps,
      `⚔️ ${me} reta a @${opponent!.displayName}. Responde con !acepto @${user.login} antes de ${CHALLENGE_TTL_MS / 1000} s.`,
    );
    return;
  }

  // !acepto @retador
  const challenger = await repo.getUserByLogin(command.target);
  const pending = challenger
    ? await repo.findPendingForOpponent(user.twitchId, challenger.twitchId)
    : null;
  const accepted = acceptChallenge({ now, pending });
  if (!accepted.ok) {
    if (accepted.reason === "expired" && pending) {
      await repo.saveBattle({ ...pending, status: "expired", finishedAt: now });
      await announce(deps, `${me}, el reto de @${command.target} ha caducado.`);
    } else {
      await announce(
        deps,
        `${me}, no tienes ningún reto pendiente de @${command.target}.`,
      );
    }
    return;
  }

  // Solo una invocación puede resolver el combate: si otro !acepto llegó a la vez, este se descarta.
  if (!(await repo.claimBattle(pending!))) return;

  const { winner, duels } = resolveBattle(
    challenger!.team,
    user.team,
    deps.rng,
  );
  const winnerUser = winner === "A" ? challenger! : user;
  const loserUser = winner === "A" ? user : challenger!;
  const rewarded = pairRewardAllowed(
    await repo.lastWinForPair(challenger!.twitchId, user.twitchId),
    now,
  );

  const { messages } = await updateUser(
    deps,
    winnerUser.twitchId,
    winnerUser.login,
    winnerUser.displayName,
    (u) => {
      u.wins += 1;
      return rewarded ? grantPoints(deps, u, ECONOMY.battleWin) : [];
    },
  );

  await repo.saveBattle({
    ...pending!,
    status: "finished",
    winnerId: winnerUser.twitchId,
    duels,
    rewarded,
    finishedAt: now,
  });
  const winnerSide = winner;
  const winnerWins = duels.filter((d) => d.winner === winnerSide).length;
  await recordActivity(deps, {
    kind: "battle",
    at: now,
    login: winnerUser.login,
    displayName: winnerUser.displayName,
    follower: winnerUser.followed,
    totalPoints: winnerUser.points,
    gained: 0,
    emotes: 0,
    battle: {
      winner: winnerUser.displayName,
      loser: loserUser.displayName,
      score: `${winnerWins} – ${duels.length - winnerWins}`,
      rewarded,
    },
  });
  await announceAll(deps, messages);
  await announce(
    deps,
    `🏆 @${winnerUser.displayName} gana el combate contra @${loserUser.displayName}${rewarded ? ` (+${ECONOMY.battleWin} puntos)` : ""}.`,
  );
}

async function awardToUser(
  deps: Deps,
  userId: string | null | undefined,
  login: string,
  name: string,
  amount: number,
) {
  if (!userId) return;
  const { messages } = await updateUser(deps, userId, login, name, (u) =>
    grantPoints(deps, u, amount),
  );
  await announceAll(deps, messages);
}

async function route(deps: Deps, type: string, event: any): Promise<void> {
  switch (type) {
    case "channel.chat.message":
      return onChatMessage(deps, event);

    case "channel.follow": {
      let isNew = false;
      const { user, messages } = await updateUser(
        deps,
        event.user_id,
        event.user_login,
        event.user_name,
        (u) => {
          isNew = !u.followed;
          return rewardFollower(deps, u);
        },
      );
      await announceAll(deps, messages);
      if (isNew) {
        await recordActivity(deps, {
          kind: "follow",
          at: deps.now(),
          login: user.login,
          displayName: user.displayName,
          follower: true,
          totalPoints: user.points,
          gained: ECONOMY.follow,
          emotes: 0,
        });
      }
      return;
    }
  }

  const config = await deps.repo.getConfig();
  if (!config.affiliate) return;

  switch (type) {
    case "channel.cheer":
      return awardToUser(
        deps,
        event.user_id,
        event.user_login,
        event.user_name,
        bitsPoints(event.bits ?? 0),
      );
    case "channel.subscribe":
      if (event.is_gift) return;
      return awardToUser(
        deps,
        event.user_id,
        event.user_login,
        event.user_name,
        ECONOMY.sub,
      );
    case "channel.subscription.message":
      return awardToUser(
        deps,
        event.user_id,
        event.user_login,
        event.user_name,
        ECONOMY.resub,
      );
    case "channel.subscription.gift":
      if (event.is_anonymous) return;
      return awardToUser(
        deps,
        event.user_id,
        event.user_login,
        event.user_name,
        ECONOMY.giftSub * (event.total ?? 1),
      );
  }
}

/**
 * Procesa una notificación de EventSub una sola vez por `messageId`. Si el procesamiento falla, el id se libera
 * y el error se relanza: la función responde 5xx y Twitch reenvía el evento en lugar de perderlo.
 */
export async function handleNotification(
  deps: Deps,
  type: string,
  event: any,
  messageId: string,
): Promise<void> {
  if (!(await deps.repo.claimEvent(messageId))) return;
  try {
    await route(deps, type, event);
  } catch (err) {
    await deps.repo
      .releaseEvent(messageId)
      .catch((releaseErr) => console.error("releaseEvent failed", releaseErr));
    throw err;
  }
}

export interface GiftOptions {
  count: number;
  tier: Tier;
  announce: boolean;
}

export interface GiftResult {
  processed: number;
  gifted: number;
  finished: boolean;
}

const MAX_INDIVIDUAL_ANNOUNCEMENTS = 3;

/**
 * Regalo del administrador: `count` Pokémon del tier elegido a cada usuario (o mejora si su equipo está completo).
 * No toca puntos ni premios pendientes. Con `deadline` (ms) se detiene a tiempo y dice hasta dónde llegó.
 */
export async function giftToUsers(
  deps: Deps,
  targets: { id: string; login: string; displayName: string }[],
  options: GiftOptions,
  deadline = Infinity,
): Promise<GiftResult> {
  const pool = await deps.repo.getPool();
  if (pool.length === 0)
    throw new Error("El catálogo de Pokémon está vacío: ejecuta el seed.");

  let processed = 0;
  let gifted = 0;
  const lines: string[] = [];
  for (const target of targets) {
    if (deps.now() >= deadline) break;
    const { messages } = await updateUser(
      deps,
      target.id,
      target.login,
      target.displayName,
      (u) => {
        const out: string[] = [];
        for (let i = 0; i < options.count; i++) {
          const result = adminGiftPokemon(
            { team: u.team, awardCount: u.awardCount },
            pool,
            deps.rng,
            options.tier,
          );
          u.team = result.team;
          if (result.awarded) gifted += 1;
          noteAward(u, result, true, deps.now());
          out.push(awardMessage(u.displayName, result, true));
        }
        return out;
      },
      {
        recordAwards:
          options.announce && targets.length <= MAX_INDIVIDUAL_ANNOUNCEMENTS,
      },
    );
    lines.push(...messages);
    processed += 1;
  }

  if (options.announce && processed > 0) {
    if (processed <= MAX_INDIVIDUAL_ANNOUNCEMENTS)
      await announceAll(deps, lines);
    else
      await announce(
        deps,
        `🎁 ${processed} usuarios han recibido un Pokémon de regalo del streamer`,
      );
  }
  return { processed, gifted, finished: processed === targets.length };
}

/**
 * Alta manual de un usuario con su id real de Twitch. Nunca pisa a uno existente. Con `follower` se le da lo de
 * cualquier follower (+100 puntos y regalo de bienvenida) una sola vez y sin hablar en el chat.
 */
export async function registerUser(
  deps: Deps,
  profile: { id: string; login: string; displayName: string },
  options: { follower: boolean },
): Promise<{ created: boolean; rewarded: boolean }> {
  const created = (await deps.repo.getUserById(profile.id)) === null;
  let rewarded = false;
  await updateUser(
    deps,
    profile.id,
    profile.login,
    profile.displayName,
    async (u) => {
      if (options.follower) {
        const wasFollowed = u.followed;
        const had = u.team.length;
        await rewardFollower(deps, u);
        rewarded = !wasFollowed || u.team.length > had;
      }
      return [];
    },
    { recordAwards: false },
  );
  return { created, rewarded };
}

/**
 * Corrección manual de puntos desde el panel. Sumar funciona como cualquier ganancia (da los Pokémon que desbloquea);
 * restar baja los puntos hasta un mínimo de 0 y NO quita Pokémon: el siguiente hay que volver a ganarlo.
 * Devuelve null si el usuario no existe.
 */
export async function adjustPoints(
  deps: Deps,
  login: string,
  delta: number,
): Promise<{ before: number; after: number; awarded: number } | null> {
  const existing = await deps.repo.getUserByLogin(login);
  if (!existing) return null;
  let before = 0;
  let awarded = 0;
  await updateUser(
    deps,
    existing.twitchId,
    existing.login,
    existing.displayName,
    async (u) => {
      before = u.points;
      const teamBefore = u.awardCount;
      if (delta >= 0) {
        const messages = await grantPoints(deps, u, delta);
        awarded = u.awardCount - teamBefore;
        return messages;
      }
      u.points = Math.max(0, u.points + delta);
      awarded = 0;
      return [];
    },
  );
  const after = (await deps.repo.getUserById(existing.twitchId))?.points ?? 0;
  return { before, after, awarded };
}

const TEAM_COMMAND_COOLDOWN_MS = 20_000;

const prettyName = (name: string) =>
  name
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/** `!equipo` / `!equipo @usuario`: responde en el chat con el equipo, como máximo una vez cada 20 s por usuario. */
async function runTeamCommand(deps: Deps, user: UserDoc, target: string) {
  const now = deps.now();
  if (
    user.lastTeamAt !== undefined &&
    now - user.lastTeamAt < TEAM_COMMAND_COOLDOWN_MS
  )
    return;
  await updateUser(
    deps,
    user.twitchId,
    user.login,
    user.displayName,
    async (u) => {
      u.lastTeamAt = now;
      return [];
    },
    { recordAwards: false },
  );

  const me = `@${user.displayName}`;
  const owner =
    target && target !== user.login
      ? await deps.repo.getUserByLogin(target)
      : user;
  if (!owner) {
    await announce(deps, `${me}, no conozco a @${target}.`);
    return;
  }
  if (owner.team.length === 0) {
    await announce(
      deps,
      owner === user
        ? `${me}, aún no tienes ningún Pokémon: sigue el canal para recibir uno de regalo o consigue 500 puntos.`
        : `${me}, @${owner.displayName} todavía no tiene Pokémon.`,
    );
    return;
  }
  const list = owner.team
    .map((p) => `${prettyName(p.name)} (${p.tier}${p.shiny ? " ✨" : ""})`)
    .join(", ");
  const bst = owner.team.reduce((sum, p) => sum + p.bst, 0);
  await announce(
    deps,
    owner === user
      ? `${me}, tu equipo: ${list} · BST ${bst}`
      : `${me}, equipo de @${owner.displayName}: ${list} · BST ${bst}`,
  );
}

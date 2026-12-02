import { CHALLENGE_TTL_MS, ECONOMY, MAX_EMOTES_PER_MESSAGE } from '../../../shared/constants';
import type { UserDoc } from '../../../shared/types';
import { resolveBattle } from './battle';
import { acceptChallenge, createChallenge, pairRewardAllowed } from './challenges';
import { parseCommand, type ParsedCommand } from './commands';
import { countEmotes } from './emotes';
import { bitsPoints, pokemonDue, scoreChatMessage } from './points';
import type { Repo } from './repo';
import { awardPokemon } from './team';

export interface Deps {
  repo: Repo;
  say: (text: string) => Promise<void>;
  rng: () => number;
  now: () => number;
  sevenTvNames: Set<string>;
}

async function announce(deps: Deps, text: string) {
  try {
    await deps.say(text);
  } catch (err) {
    console.error('say failed', err);
  }
}

function newUser(id: string, login: string, displayName: string, now: number): UserDoc {
  return {
    twitchId: id,
    login: login.toLowerCase(),
    displayName,
    points: 0,
    messages: 0,
    emotes: 0,
    wins: 0,
    team: [],
    box: [],
    awardCount: 0,
    lastScoredAt: null,
    followed: false,
    createdAt: now,
  };
}

async function loadOrCreate(deps: Deps, id: string, login: string, displayName: string): Promise<UserDoc> {
  return (await deps.repo.getUserById(id)) ?? newUser(id, login, displayName, deps.now());
}

/** Suma puntos y entrega los Pokémon de los hitos de 500 que se crucen. No guarda el usuario. */
async function grantPoints(deps: Deps, user: UserDoc, amount: number): Promise<void> {
  if (amount <= 0) return;
  const previous = user.points;
  user.points += amount;
  const due = pokemonDue(previous, user.points);
  if (due === 0) return;

  const pool = await deps.repo.getPool();
  if (pool.length === 0) return;
  for (let i = 0; i < due; i++) {
    const result = awardPokemon({ team: user.team, box: user.box, awardCount: user.awardCount }, pool, deps.rng);
    user.team = result.team;
    user.box = result.box;
    user.awardCount = result.awardCount;
    const shiny = result.awarded.shiny ? ' ✨shiny' : '';
    await announce(
      deps,
      `🎉 @${user.displayName} ha conseguido a ${result.awarded.name}${shiny} (tier ${result.awarded.tier})`,
    );
  }
}

async function onChatMessage(deps: Deps, event: any) {
  const config = await deps.repo.getConfig();
  const login = String(event.chatter_user_login ?? '').toLowerCase();
  if (event.chatter_user_id === event.broadcaster_user_id || config.botLogins.includes(login)) return;

  const user = await loadOrCreate(deps, event.chatter_user_id, login, event.chatter_user_name ?? login);
  const text: string = event.message?.text ?? '';
  const fragments = event.message?.fragments ?? [{ type: 'text', text }];
  const emoteCount = countEmotes({ fragments, sevenTvNames: deps.sevenTvNames });

  const scored = scoreChatMessage({
    now: deps.now(),
    lastScoredAt: user.lastScoredAt,
    emoteCount,
    isBot: false,
  });
  if (scored.scoredAt !== null) {
    user.messages += 1;
    user.emotes += Math.min(emoteCount, MAX_EMOTES_PER_MESSAGE);
    user.lastScoredAt = scored.scoredAt;
    await grantPoints(deps, user, scored.points);
  }
  await deps.repo.saveUser(user);

  const command = parseCommand(text);
  if (command) await runCommand(deps, user, command);
}

async function runCommand(deps: Deps, user: UserDoc, command: ParsedCommand) {
  const { repo } = deps;
  const now = deps.now();
  const me = `@${user.displayName}`;

  if (command.name === 'combate') {
    const opponent = await repo.getUserByLogin(command.target);
    let open = await repo.findOpenByChallenger(user.twitchId);
    if (open && now - open.createdAt >= CHALLENGE_TTL_MS) {
      await repo.saveBattle({ ...open, status: 'expired', finishedAt: now });
      open = null;
    }
    const result = createChallenge({ now, challenger: user, opponent, openByChallenger: open });
    if (!result.ok) {
      const reasons = {
        self: `${me}, no puedes retarte a ti mismo.`,
        no_team: `${me}, aún no tienes ningún Pokémon: consigue 500 puntos para el primero.`,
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
  const pending = challenger ? await repo.findPendingForOpponent(user.twitchId, challenger.twitchId) : null;
  const accepted = acceptChallenge({ now, pending });
  if (!accepted.ok) {
    if (accepted.reason === 'expired' && pending) {
      await repo.saveBattle({ ...pending, status: 'expired', finishedAt: now });
      await announce(deps, `${me}, el reto de @${command.target} ha caducado.`);
    } else {
      await announce(deps, `${me}, no tienes ningún reto pendiente de @${command.target}.`);
    }
    return;
  }

  const { winner, duels } = resolveBattle(challenger!.team, user.team, deps.rng);
  const winnerUser = winner === 'A' ? challenger! : user;
  const loserUser = winner === 'A' ? user : challenger!;
  const rewarded = pairRewardAllowed(await repo.lastWinForPair(challenger!.twitchId, user.twitchId), now);

  winnerUser.wins += 1;
  if (rewarded) await grantPoints(deps, winnerUser, ECONOMY.battleWin);

  await repo.saveBattle({
    ...pending!,
    status: 'finished',
    winnerId: winnerUser.twitchId,
    duels,
    rewarded,
    finishedAt: now,
  });
  await repo.saveUser(challenger!);
  await repo.saveUser(user);
  await announce(
    deps,
    `🏆 @${winnerUser.displayName} gana el combate contra @${loserUser.displayName}${rewarded ? ` (+${ECONOMY.battleWin} puntos)` : ''}.`,
  );
}

async function awardToUser(deps: Deps, userId: string | null | undefined, login: string, name: string, amount: number) {
  if (!userId) return;
  const user = await loadOrCreate(deps, userId, login, name);
  await grantPoints(deps, user, amount);
  await deps.repo.saveUser(user);
}

export async function handleNotification(deps: Deps, type: string, event: any, messageId: string): Promise<void> {
  if (!(await deps.repo.claimEvent(messageId))) return;

  switch (type) {
    case 'channel.chat.message':
      return onChatMessage(deps, event);

    case 'channel.follow': {
      const user = await loadOrCreate(deps, event.user_id, event.user_login, event.user_name);
      if (user.followed) return;
      user.followed = true;
      await grantPoints(deps, user, ECONOMY.follow);
      await deps.repo.saveUser(user);
      return;
    }
  }

  const config = await deps.repo.getConfig();
  if (!config.affiliate) return;

  switch (type) {
    case 'channel.cheer':
      return awardToUser(deps, event.user_id, event.user_login, event.user_name, bitsPoints(event.bits ?? 0));
    case 'channel.subscribe':
      if (event.is_gift) return;
      return awardToUser(deps, event.user_id, event.user_login, event.user_name, ECONOMY.sub);
    case 'channel.subscription.message':
      return awardToUser(deps, event.user_id, event.user_login, event.user_name, ECONOMY.resub);
    case 'channel.subscription.gift':
      if (event.is_anonymous) return;
      return awardToUser(deps, event.user_id, event.user_login, event.user_name, ECONOMY.giftSub * (event.total ?? 1));
  }
}

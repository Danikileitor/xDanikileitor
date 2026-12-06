import { beforeEach, describe, expect, it } from 'vitest';
import {
  adjustPoints,
  giftToUsers,
  grantFollowerRewards,
  handleNotification,
  registerUser,
} from '../netlify/functions/_lib/handlers';
import type { OwnedPokemon, PokemonSpecies, PokemonType, UserDoc } from '../shared/types';
import { createMemoryRepo } from './helpers/memoryRepo';

const BROADCASTER_ID = 'id-streamer';

const species = (id: number, name: string, tier: PokemonSpecies['tier'], bst: number): PokemonSpecies => ({
  id,
  name,
  types: ['normal'],
  bst,
  tier,
  isLegendary: false,
  sprite: `${name}.png`,
  shinySprite: `${name}-shiny.png`,
});

const mon = (name: string, type: PokemonType, bst = 400): OwnedPokemon => ({
  speciesId: 99,
  name,
  types: [type],
  bst,
  tier: 'B',
  shiny: false,
  sprite: '',
  obtainedAt: 1,
});

const userDoc = (login: string, team: OwnedPokemon[] = [], points = 0): UserDoc => ({
  twitchId: `id-${login}`,
  login,
  displayName: login,
  points,
  messages: 0,
  emotes: 0,
  wins: 0,
  team,
  awardCount: team.length,
  lastScoredAt: null,
  followed: false,
  createdAt: 1,
});

const chat = (login: string, text: string) => ({
  broadcaster_user_id: BROADCASTER_ID,
  chatter_user_id: `id-${login}`,
  chatter_user_login: login,
  chatter_user_name: login,
  message: { text, fragments: [{ type: 'text', text }] },
});

let counter = 0;
const nextId = () => `msg-${++counter}`;

function setup(seed: Parameters<typeof createMemoryRepo>[0] = {}) {
  const mem = createMemoryRepo({ pool: [species(1, 'mon-c', 'C', 300)], ...seed });
  const said: string[] = [];
  let clock = 1_000_000;
  const deps = {
    repo: mem.repo,
    say: async (text: string) => {
      said.push(text);
    },
    rng: () => 0.5,
    now: () => clock,
    sevenTvNames: new Set<string>(),
  };
  return {
    ...mem,
    said,
    deps,
    advance: (ms: number) => {
      clock += ms;
    },
    send: (type: string, event: unknown, id = nextId()) => handleNotification(deps, type, event, id),
  };
}

describe('handleNotification: chat points', () => {
  it('scores a repeated message id only once', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('ana', 'hola'), 'same-id');
    await t.send('channel.chat.message', chat('ana', 'hola'), 'same-id');
    expect(t.users.get('id-ana')?.points).toBe(1);
  });

  it('gives no points to configured bots', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('nightbot', 'hola'));
    expect(t.users.get('id-nightbot')?.points ?? 0).toBe(0);
  });

  it('gives no points to the broadcaster account', async () => {
    const t = setup();
    await t.send('channel.chat.message', { ...chat('streamer', 'hola'), chatter_user_id: BROADCASTER_ID });
    expect(t.users.get(BROADCASTER_ID)).toBeUndefined();
  });

  describe('when the streamer is allowed to play', () => {
    const streamer = (text: string) => ({ ...chat('streamer', text), chatter_user_id: BROADCASTER_ID });

    it('scores the broadcaster like any viewer', async () => {
      const t = setup({ config: { streamerPlays: true } });
      await t.send('channel.chat.message', streamer('hola'));
      expect(t.users.get(BROADCASTER_ID)?.points).toBe(1);
    });

    it('lets the broadcaster challenge and win a battle', async () => {
      const t = setup({
        config: { streamerPlays: true },
        users: [{ ...userDoc('streamer', [mon('s1', 'fire')]), twitchId: BROADCASTER_ID }, userDoc('bob', [mon('b1', 'grass')])],
      });
      await t.send('channel.chat.message', streamer('!combate @bob'));
      t.advance(10_000);
      await t.send('channel.chat.message', chat('bob', '!acepto @streamer'));
      expect(t.battles[0].status).toBe('finished');
      expect(t.battles[0].winnerId).toBe(BROADCASTER_ID);
    });

    it('still ignores the broadcaster if the account is also in the bot list', async () => {
      const t = setup({ config: { streamerPlays: true, botLogins: ['nightbot', 'streamer'] } });
      await t.send('channel.chat.message', streamer('hola'));
      expect(t.users.get(BROADCASTER_ID)).toBeUndefined();
    });

    it('still ignores the broadcaster by default', async () => {
      const t = setup({ config: { streamerPlays: false } });
      await t.send('channel.chat.message', streamer('hola'));
      expect(t.users.get(BROADCASTER_ID)).toBeUndefined();
    });
  });

  it('awards and announces a pokemon when crossing 500 points', async () => {
    const t = setup({ users: [userDoc('ana', [], 499)] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    const ana = t.users.get('id-ana')!;
    expect(ana.points).toBe(500);
    expect(ana.team).toHaveLength(1);
    expect(ana.awardCount).toBe(1);
    expect(t.said.some((s) => s.includes('mon-c'))).toBe(true);
  });
});

describe('handleNotification: follows and affiliate events', () => {
  it('gives 100 points for a follow, once per user', async () => {
    const t = setup();
    const follow = { user_id: 'id-bea', user_login: 'bea', user_name: 'bea' };
    await t.send('channel.follow', follow);
    await t.send('channel.follow', follow);
    expect(t.users.get('id-bea')?.points).toBe(100);
  });

  it('ignores cheers while affiliate is false', async () => {
    const t = setup();
    await t.send('channel.cheer', { user_id: 'id-cy', user_login: 'cy', user_name: 'cy', bits: 500 });
    expect(t.users.get('id-cy')).toBeUndefined();
  });

  it('scores cheers once affiliate is true', async () => {
    const t = setup({ config: { affiliate: true } });
    await t.send('channel.cheer', { user_id: 'id-cy', user_login: 'cy', user_name: 'cy', bits: 500 });
    expect(t.users.get('id-cy')?.points).toBe(20);
  });
});

describe('handleNotification: battles', () => {
  beforeEach(() => {
    counter = 0;
  });

  it('answers with an error when the opponent has no pokemon and creates no challenge', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob')] });
    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    expect(t.said.at(-1)).toMatch(/Pokémon/);
    expect(t.battles).toHaveLength(0);
  });

  it('answers when the opponent is unknown', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')])] });
    await t.send('channel.chat.message', chat('ana', '!combate @nadie'));
    expect(t.said.at(-1)).toMatch(/no conozco/);
    expect(t.battles).toHaveLength(0);
  });

  it('resolves the target case-insensitively', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob', [mon('b1', 'grass')])] });
    await t.send('channel.chat.message', chat('ana', '!combate @BOB'));
    expect(t.battles).toHaveLength(1);
    expect(t.battles[0].status).toBe('pending');
  });

  it('answers when accepting without a pending challenge', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob', [mon('b1', 'grass')])] });
    await t.send('channel.chat.message', chat('bob', '!acepto @ana'));
    expect(t.said.at(-1)).toMatch(/pendiente/);
    expect(t.battles).toHaveLength(0);
  });

  it('expires a challenge accepted after 90 seconds', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob', [mon('b1', 'grass')])] });
    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    t.advance(100_000);
    await t.send('channel.chat.message', chat('bob', '!acepto @ana'));
    expect(t.said.at(-1)).toMatch(/caducado/);
    expect(t.battles[0].status).toBe('expired');
  });

  it('puts a finished battle in the live feed with winner, loser, score and reward', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob', [mon('b1', 'grass')])] });
    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    t.advance(10_000);
    await t.send('channel.chat.message', chat('bob', '!acepto @ana'));
    const line = t.activity.find((a) => a.kind === 'battle');
    expect(line).toMatchObject({
      login: 'ana',
      battle: { winner: 'ana', loser: 'bob', score: '1 – 0', rewarded: true },
    });
    t.advance(10_000);
    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    t.advance(10_000);
    await t.send('channel.chat.message', chat('bob', '!acepto @ana'));
    expect(t.activity.filter((a) => a.kind === 'battle').at(-1)?.battle?.rewarded).toBe(false);
  });

  it('finishes an accepted battle, pays +50 to the winner and applies the pair cooldown', async () => {
    const t = setup({ users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob', [mon('b1', 'grass')])] });

    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    t.advance(10_000);
    await t.send('channel.chat.message', chat('bob', '!acepto @ana'));

    expect(t.battles[0].status).toBe('finished');
    expect(t.battles[0].winnerId).toBe('id-ana');
    expect(t.battles[0].rewarded).toBe(true);
    expect(t.users.get('id-ana')?.points).toBe(51); // +1 mensaje, +50 victoria
    expect(t.users.get('id-ana')?.wins).toBe(1);
    expect(t.users.get('id-bob')?.points).toBe(1);

    t.advance(10_000);
    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    t.advance(10_000);
    await t.send('channel.chat.message', chat('bob', '!acepto @ana'));

    expect(t.battles[1].status).toBe('finished');
    expect(t.battles[1].rewarded).toBe(false);
    expect(t.users.get('id-ana')?.wins).toBe(2);
    expect(t.users.get('id-ana')?.points).toBe(52); // solo +1 mensaje: mismo par dentro de una hora
  });
});

describe('handleNotification: concurrency and failures', () => {
  beforeEach(() => {
    counter = 0;
  });

  it('keeps both updates when a chat message and a follow hit the same viewer at once', async () => {
    const t = setup({ barriers: { getUserById: 2 } });
    await Promise.all([
      t.send('channel.chat.message', chat('ana', 'hola')),
      t.send('channel.follow', { user_id: 'id-ana', user_login: 'ana', user_name: 'ana' }),
    ]);
    const ana = t.users.get('id-ana')!;
    expect(ana.points).toBe(101); // +1 mensaje, +100 follow
    expect(ana.messages).toBe(1);
    expect(ana.followed).toBe(true);
  });

  it('resolves a challenge only once when !acepto arrives twice at the same time', async () => {
    const t = setup({
      users: [userDoc('ana', [mon('a1', 'fire')]), userDoc('bob', [mon('b1', 'grass')])],
      barriers: { findPendingForOpponent: 2 },
    });
    await t.send('channel.chat.message', chat('ana', '!combate @bob'));
    t.advance(10_000);
    await Promise.all([
      t.send('channel.chat.message', chat('bob', '!acepto @ana')),
      t.send('channel.chat.message', chat('bob', '!acepto @ana')),
    ]);
    expect(t.users.get('id-ana')?.wins).toBe(1);
    expect(t.battles.filter((b) => b.status === 'finished')).toHaveLength(1);
    expect(t.said.filter((s) => s.includes('gana el combate'))).toHaveLength(1);
  });

  it('lets Twitch redeliver an event whose processing failed', async () => {
    const t = setup();
    t.controls.failNextSave = true;
    await expect(t.send('channel.chat.message', chat('ana', 'hola'), 'ev-1')).rejects.toThrow('mongo down');
    await t.send('channel.chat.message', chat('ana', 'hola'), 'ev-1');
    expect(t.users.get('id-ana')?.points).toBe(1);
  });

  it('still delivers the pokemon owed once the pool is available, after crossing 500 with an empty pool', async () => {
    const t = setup({ pool: [], users: [userDoc('ana', [], 499)] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    expect(t.users.get('id-ana')?.points).toBe(500);
    expect(t.users.get('id-ana')?.team).toHaveLength(0);

    t.pool.push(species(1, 'mon-c', 'C', 300));
    t.advance(6_000);
    await t.send('channel.chat.message', chat('ana', 'otra vez'));
    expect(t.users.get('id-ana')?.points).toBe(501);
    expect(t.users.get('id-ana')?.team).toHaveLength(1);
  });
});

describe('follower gift', () => {
  it('gives a new follower a free Pokémon on top of the 100 points', async () => {
    const t = setup();
    await t.send('channel.follow', { user_id: 'id-bea', user_login: 'bea', user_name: 'bea' });
    const bea = t.users.get('id-bea')!;
    expect(bea.points).toBe(100);
    expect(bea.team).toHaveLength(1);
    expect(bea.awardCount).toBe(0);
    expect(t.said.some((s) => s.includes('regalo') && s.includes('mon-c'))).toBe(true);
  });

  it('does not gift a second Pokémon to a follower who already has one', async () => {
    const t = setup({ users: [userDoc('ana', [mon('pika', 'electric')])] });
    await t.send('channel.follow', { user_id: 'id-ana', user_login: 'ana', user_name: 'ana' });
    expect(t.users.get('id-ana')!.team).toHaveLength(1);
  });

  it('does not gift again when the same follow arrives twice', async () => {
    const t = setup();
    const follow = { user_id: 'id-bea', user_login: 'bea', user_name: 'bea' };
    await t.send('channel.follow', follow);
    await t.send('channel.follow', follow);
    expect(t.users.get('id-bea')!.team).toHaveLength(1);
  });

  it('gifts a known follower without Pokémon the first time they chat', async () => {
    const t = setup({ users: [{ ...userDoc('cy'), followed: true }] });
    await t.send('channel.chat.message', chat('cy', 'hola'));
    expect(t.users.get('id-cy')!.team).toHaveLength(1);
  });

  it('does not gift chatters who are not known followers', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('dan', 'hola'));
    expect(t.users.get('id-dan')!.team).toHaveLength(0);
  });

  it('lets a follower without Pokémon use !combate once the gift is in', async () => {
    const t = setup({ users: [{ ...userDoc('cy'), followed: true }, userDoc('eli', [mon('pika', 'electric')])] });
    await t.send('channel.chat.message', chat('cy', '!combate @eli'));
    expect(t.said.some((s) => s.includes('reta a'))).toBe(true);
  });
});

describe('grantFollowerRewards (existing followers)', () => {
  const followers = [
    { id: 'id-ana', login: 'ana', displayName: 'ana' },
    { id: 'id-bea', login: 'bea', displayName: 'bea' },
  ];

  it('gives every old follower the follow points and a Pokémon, without spamming the chat', async () => {
    const t = setup({ users: [userDoc('ana', [mon('pika', 'electric')], 30)] });
    const result = await grantFollowerRewards(t.deps, followers);
    const ana = t.users.get('id-ana')!;
    const bea = t.users.get('id-bea')!;
    expect(ana.points).toBe(130);
    expect(ana.followed).toBe(true);
    expect(ana.team).toHaveLength(1); // ya tenía Pokémon: no se le regala otro
    expect(bea.points).toBe(100);
    expect(bea.team).toHaveLength(1);
    expect(result).toEqual({ processed: 2, rewarded: 2, finished: true });
    expect(t.said).toHaveLength(1);
    expect(t.said[0]).toContain('2');
  });

  it('delivers the Pokémon that the follow points make due', async () => {
    const t = setup({ users: [{ ...userDoc('ana', [mon('pika', 'electric')], 450), awardCount: 0 }] });
    await grantFollowerRewards(t.deps, [followers[0]]);
    const ana = t.users.get('id-ana')!;
    expect(ana.points).toBe(550);
    expect(ana.team).toHaveLength(2);
  });

  it('is safe to run twice: nobody is paid again', async () => {
    const t = setup();
    await grantFollowerRewards(t.deps, followers);
    const second = await grantFollowerRewards(t.deps, followers);
    expect(second).toEqual({ processed: 2, rewarded: 0, finished: true });
    expect(t.users.get('id-bea')!.points).toBe(100);
    expect(t.users.get('id-bea')!.team).toHaveLength(1);
    expect(t.said).toHaveLength(1); // solo el resumen de la primera pasada
  });

  it('stops at the deadline and reports it is not finished', async () => {
    const t = setup();
    const result = await grantFollowerRewards(t.deps, followers, t.deps.now() - 1);
    expect(result.finished).toBe(false);
    expect(result.processed).toBe(0);
  });
});

describe('live chat feed', () => {
  it('records a chat message with its author, total points and what it earned', async () => {
    const t = setup({ users: [{ ...userDoc('ana', [], 10), followed: true }] });
    await t.send('channel.chat.message', chat('ana', 'hola a todos'));
    expect(t.activity.filter((a) => a.kind !== 'award')).toEqual([
      {
        kind: 'chat',
        at: 1_000_000,
        login: 'ana',
        displayName: 'ana',
        follower: true,
        totalPoints: 11,
        gained: 1,
        emotes: 0,
        text: 'hola a todos',
      },
    ]);
  });

  it('shows no follower badge for someone who is not a known follower', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('dan', 'hola'));
    expect(t.activity[0].follower).toBe(false);
  });

  it('counts the emotes that scored', async () => {
    const t = setup();
    const event = {
      ...chat('ana', 'hola Kappa Kappa'),
      message: {
        text: 'hola Kappa Kappa',
        fragments: [
          { type: 'text', text: 'hola ' },
          { type: 'emote', text: 'Kappa' },
          { type: 'text', text: ' ' },
          { type: 'emote', text: 'Kappa' },
        ],
      },
    };
    await t.send('channel.chat.message', event);
    expect(t.activity[0]).toMatchObject({ gained: 3, emotes: 2 });
  });

  it('still shows a message sent inside the cooldown, earning 0', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('ana', 'uno'));
    await t.send('channel.chat.message', chat('ana', 'dos'));
    expect(t.activity.map((a) => a.gained)).toEqual([1, 0]);
  });

  it('records a follow with its 100 points', async () => {
    const t = setup();
    await t.send('channel.follow', { user_id: 'id-bea', user_login: 'bea', user_name: 'Bea' });
    expect(t.activity.filter((a) => a.kind !== 'award')).toEqual([
      {
        kind: 'follow',
        at: 1_000_000,
        login: 'bea',
        displayName: 'Bea',
        follower: true,
        totalPoints: 100,
        gained: 100,
        emotes: 0,
      },
    ]);
  });

  it('does not record a repeated follow, bots or the broadcaster', async () => {
    const t = setup();
    const follow = { user_id: 'id-bea', user_login: 'bea', user_name: 'bea' };
    await t.send('channel.follow', follow);
    await t.send('channel.follow', follow);
    await t.send('channel.chat.message', chat('nightbot', 'hola'));
    await t.send('channel.chat.message', { ...chat('streamer', 'hola'), chatter_user_id: BROADCASTER_ID });
    expect(t.activity.filter((a) => a.kind !== 'award')).toHaveLength(1);
  });

  it('cuts very long messages', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('ana', 'x'.repeat(500)));
    expect(t.activity[0].text).toHaveLength(200);
  });

  it('keeps scoring when the feed cannot be written', async () => {
    const t = setup();
    const deps = {
      ...t.deps,
      repo: {
        ...t.repo,
        recordActivity: async () => {
          throw new Error('mongo down');
        },
      },
    };
    await handleNotification(deps, 'channel.chat.message', chat('ana', 'hola'), 'feed-fail');
    expect(t.users.get('id-ana')?.points).toBe(1);
  });
});

describe('full team upgrade', () => {
  const pool = [
    species(1, 'mon-c', 'C', 300),
    species(2, 'mon-b', 'B', 420),
    species(3, 'mon-a', 'A', 520),
    species(4, 'mon-s', 'S', 600),
  ];
  const six = () => [1, 2, 3, 4, 5, 6].map((i) => ({ ...mon(`m${i}`, 'normal'), speciesId: i, tier: 'C' as const }));

  it('upgrades a member instead of adding a seventh, and announces it', async () => {
    const t = setup({ pool, users: [{ ...userDoc('ana', six(), 499), awardCount: 0 }] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    const ana = t.users.get('id-ana')!;
    expect(ana.team).toHaveLength(6);
    expect(ana.team.some((p) => p.tier === 'B')).toBe(true);
    expect(ana).not.toHaveProperty('box');
    expect(t.said.some((s) => s.includes('mejorado'))).toBe(true);
  });

  it('says so when the whole team is already at the top and cannot improve', async () => {
    const maxed = six().map((p) => ({ ...p, tier: 'Z' as const, shiny: true }));
    const t = setup({ pool, users: [{ ...userDoc('ana', maxed, 499), awardCount: 0 }] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    expect(t.users.get('id-ana')!.team).toEqual(maxed);
    expect(t.users.get('id-ana')!.awardCount).toBe(1);
    expect(t.said.some((s) => s.includes('máximo'))).toBe(true);
  });

  it('announces a shiny upgrade when the whole team is Z and nothing has a higher BST', async () => {
    const maxed = six().map((p) => ({ ...p, tier: 'Z' as const }));
    const t = setup({ pool, users: [{ ...userDoc('ana', maxed, 499), awardCount: 0 }] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    expect(t.users.get('id-ana')!.team.filter((p) => p.shiny)).toHaveLength(1);
    expect(t.said.some((s) => s.includes('shiny'))).toBe(true);
  });
});

describe('giftToUsers (admin gift)', () => {
  const pool = [species(1, 'mon-c', 'C', 300), species(2, 'mon-b', 'B', 420), species(3, 'mon-a', 'A', 520)];
  const target = (login: string) => ({ id: `id-${login}`, login, displayName: login });

  it('gives each target the chosen number of Pokémon of the chosen tier, leaving points and awards alone', async () => {
    const t = setup({ pool, users: [userDoc('ana', [], 120)] });
    const r = await giftToUsers(t.deps, [target('ana'), target('bea')], { count: 2, tier: 'B', announce: false });
    expect(r).toEqual({ processed: 2, gifted: 4, finished: true });
    for (const id of ['id-ana', 'id-bea']) {
      const u = t.users.get(id)!;
      expect(u.team).toHaveLength(2);
      expect(u.team.every((p) => p.tier === 'B')).toBe(true);
      expect(u.awardCount).toBe(0);
    }
    expect(t.users.get('id-ana')!.points).toBe(120);
  });

  it('upgrades the lowest-BST member when the team is already full', async () => {
    const six = [1, 2, 3, 4, 5, 6].map((i) => ({
      ...mon(`m${i}`, 'normal', 300 + i),
      speciesId: 10 + i,
      tier: 'C' as const,
    }));
    const t = setup({ pool, users: [{ ...userDoc('ana', six), awardCount: 4 }] });
    await giftToUsers(t.deps, [target('ana')], { count: 1, tier: 'C', announce: false });
    const ana = t.users.get('id-ana')!;
    expect(ana.team).toHaveLength(6);
    expect(ana.team.filter((p) => p.tier === 'B')).toHaveLength(1);
    expect(ana.awardCount).toBe(4);
  });

  it('announces each user when there are up to three targets', async () => {
    const t = setup({ pool });
    await giftToUsers(t.deps, [target('ana'), target('bea')], { count: 1, tier: 'C', announce: true });
    expect(t.said).toHaveLength(2);
    expect(t.said[0]).toContain('@ana');
    expect(t.said[0]).toContain('regalo');
  });

  it('sends one summary line when there are more than three targets', async () => {
    const t = setup({ pool });
    await giftToUsers(t.deps, ['a', 'b', 'c', 'd'].map(target), { count: 1, tier: 'C', announce: true });
    expect(t.said).toHaveLength(1);
    expect(t.said[0]).toContain('4');
  });

  it('stays silent when announce is off', async () => {
    const t = setup({ pool });
    await giftToUsers(t.deps, [target('ana')], { count: 1, tier: 'C', announce: false });
    expect(t.said).toHaveLength(0);
  });

  it('stops at the deadline and reports how far it got', async () => {
    const t = setup({ pool });
    const r = await giftToUsers(
      t.deps,
      [target('ana'), target('bea')],
      { count: 1, tier: 'C', announce: false },
      t.deps.now() - 1,
    );
    expect(r).toEqual({ processed: 0, gifted: 0, finished: false });
  });

  it('refuses to gift when the catalogue is empty', async () => {
    const t = setup({ pool: [] });
    await expect(giftToUsers(t.deps, [target('ana')], { count: 1, tier: 'C', announce: false })).rejects.toThrow(
      /catálogo/,
    );
  });
});

describe('registerUser (admin)', () => {
  const profile = { id: 'id-zoe', login: 'zoe', displayName: 'Zoe' };

  it('creates an empty user with the real Twitch id', async () => {
    const t = setup();
    const r = await registerUser(t.deps, profile, { follower: false });
    expect(r).toEqual({ created: true, rewarded: false });
    const zoe = t.users.get('id-zoe')!;
    expect(zoe).toMatchObject({ login: 'zoe', displayName: 'Zoe', points: 0, followed: false });
    expect(zoe.team).toHaveLength(0);
  });

  it('treats a registered follower like any follower: +100 points and the welcome gift, silently', async () => {
    const t = setup();
    const r = await registerUser(t.deps, profile, { follower: true });
    expect(r).toEqual({ created: true, rewarded: true });
    const zoe = t.users.get('id-zoe')!;
    expect(zoe).toMatchObject({ points: 100, followed: true });
    expect(zoe.team).toHaveLength(1);
    expect(t.said).toHaveLength(0);
  });

  it('never overwrites an existing user, and does not pay a follower twice', async () => {
    const t = setup({ users: [{ ...userDoc('zoe', [mon('pika', 'electric')], 250), twitchId: 'id-zoe' }] });
    const first = await registerUser(t.deps, profile, { follower: true });
    expect(first).toEqual({ created: false, rewarded: true });
    expect(t.users.get('id-zoe')!.points).toBe(350);
    const second = await registerUser(t.deps, profile, { follower: true });
    expect(second).toEqual({ created: false, rewarded: false });
    expect(t.users.get('id-zoe')!.points).toBe(350);
  });
});

describe('award lines in the live feed', () => {
  const pool = [species(1, 'mon-c', 'C', 300), species(2, 'mon-b', 'B', 420)];
  const awards = (t: ReturnType<typeof setup>) => t.activity.filter((a) => a.kind === 'award');

  it('records a Pokémon won with points, right after the chat line that earned it', async () => {
    const t = setup({ pool, users: [userDoc('ana', [], 499)] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    const [line] = awards(t);
    expect(line).toMatchObject({
      kind: 'award',
      login: 'ana',
      totalPoints: 500,
      gained: 0,
      award: { name: 'mon-c', tier: 'C', shiny: false, outcome: 'added', gift: false },
    });
    expect(line.award?.sprite).toBeTruthy();
    const chatLine = t.activity.find((a) => a.kind === 'chat')!;
    expect(line.at).toBeGreaterThan(chatLine.at);
  });

  it('records an upgrade with the Pokémon it replaces', async () => {
    const six = [1, 2, 3, 4, 5, 6].map((i) => ({
      ...mon(`m${i}`, 'normal', 300 + i),
      speciesId: 10 + i,
      tier: 'C' as const,
    }));
    const t = setup({ pool, users: [{ ...userDoc('ana', six, 499), awardCount: 0 }] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    expect(awards(t)[0].award).toMatchObject({ outcome: 'tier', tier: 'B', from: 'm1' });
  });

  it('records the welcome gift of a new follower as a gift', async () => {
    const t = setup({ pool });
    await t.send('channel.follow', { user_id: 'id-bea', user_login: 'bea', user_name: 'Bea' });
    expect([...t.activity].sort((x, y) => x.at - y.at).map((a) => a.kind)).toEqual(['follow', 'award']);
    expect(awards(t)[0].award).toMatchObject({ gift: true, outcome: 'added', tier: 'C' });
  });

  it('does not record anything when nothing was awarded', async () => {
    const t = setup({ pool, users: [userDoc('ana', [], 10)] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    expect(awards(t)).toHaveLength(0);
  });

  it('does not record a phantom award when the save conflicts and the write is retried', async () => {
    const t = setup({ pool, users: [userDoc('ana', [], 499)], barriers: { getUserById: 2 } });
    await Promise.all([
      t.send('channel.chat.message', chat('ana', 'uno'), 'ev-a'),
      t.send('channel.chat.message', chat('ana', 'dos'), 'ev-b'),
    ]);
    expect(t.users.get('id-ana')!.team).toHaveLength(1);
    expect(awards(t)).toHaveLength(1);
  });

  it('stays silent for the follower backfill and for manual registration', async () => {
    const t = setup({ pool });
    await grantFollowerRewards(t.deps, [{ id: 'id-a', login: 'a', displayName: 'a' }]);
    await registerUser(t.deps, { id: 'id-b', login: 'b', displayName: 'b' }, { follower: true });
    expect(awards(t)).toHaveLength(0);
  });

  it('records admin gifts only when announced to a few users', async () => {
    const target = (login: string) => ({ id: `id-${login}`, login, displayName: login });
    const few = setup({ pool });
    await giftToUsers(few.deps, [target('ana')], { count: 2, tier: 'C', announce: true });
    expect(awards(few)).toHaveLength(2);
    expect(awards(few)[0].award?.gift).toBe(true);

    const silent = setup({ pool });
    await giftToUsers(silent.deps, [target('ana')], { count: 1, tier: 'C', announce: false });
    expect(awards(silent)).toHaveLength(0);

    const many = setup({ pool });
    await giftToUsers(many.deps, ['a', 'b', 'c', 'd'].map(target), { count: 1, tier: 'C', announce: true });
    expect(awards(many)).toHaveLength(0);
  });
});

describe('adjustPoints (admin correction)', () => {
  it('adds points and hands out the Pokémon they unlock', async () => {
    const t = setup({ users: [{ ...userDoc('ana', []), points: 450, awardCount: 0 }] });
    const result = await adjustPoints(t.deps, 'ana', 100);
    expect(result).toMatchObject({ before: 450, after: 550, awarded: 1 });
    expect(t.users.get('id-ana')?.points).toBe(550);
    expect(t.users.get('id-ana')?.team).toHaveLength(1);
  });

  it('subtracts points but never below zero and never takes Pokémon away', async () => {
    const t = setup({ users: [{ ...userDoc('ana', [mon('a1', 'fire')]), points: 600, awardCount: 1 }] });
    expect(await adjustPoints(t.deps, 'ana', -250)).toMatchObject({ before: 600, after: 350, awarded: 0 });
    expect(t.users.get('id-ana')?.team).toHaveLength(1);
    expect(await adjustPoints(t.deps, 'ana', -9999)).toMatchObject({ before: 350, after: 0 });
    expect(t.users.get('id-ana')?.points).toBe(0);
  });

  it('after a reduction the user has to earn the next Pokémon again', async () => {
    const t = setup({ users: [{ ...userDoc('ana', [mon('a1', 'fire')]), points: 600, awardCount: 1 }] });
    await adjustPoints(t.deps, 'ana', -200);
    expect(await adjustPoints(t.deps, 'ana', 100)).toMatchObject({ after: 500, awarded: 0 });
    expect(t.users.get('id-ana')?.team).toHaveLength(1);
  });

  it('returns null for an unknown login', async () => {
    const t = setup({ users: [] });
    expect(await adjustPoints(t.deps, 'nadie', 10)).toBeNull();
  });
});


describe('!equipo', () => {
  const team = (): OwnedPokemon[] => [
    { ...mon('rattata', 'normal'), tier: 'C', bst: 253 },
    { ...mon('flutter-mane', 'ghost'), tier: 'S', bst: 570, shiny: true },
  ];

  it('tells you your own team with tiers, shiny marks and the BST total', async () => {
    const t = setup({ users: [userDoc('ana', team())] });
    await t.send('channel.chat.message', chat('ana', '!equipo'));
    const reply = t.said.at(-1)!;
    expect(reply).toContain('@ana');
    expect(reply).toContain('Rattata (C)');
    expect(reply).toContain('Flutter Mane (S ✨)');
    expect(reply).toContain('BST 823');
  });

  it("tells someone else's team", async () => {
    const t = setup({ users: [userDoc('ana', []), userDoc('bea', team())] });
    await t.send('channel.chat.message', chat('ana', '!equipo @Bea'));
    expect(t.said.at(-1)).toMatch(/@ana.*@bea.*Rattata/);
  });

  it('says when the team is empty or the user is unknown', async () => {
    const t = setup({ users: [userDoc('ana', []), userDoc('bea', [])] });
    await t.send('channel.chat.message', chat('ana', '!equipo'));
    expect(t.said.at(-1)).toMatch(/aún no tienes ningún Pokémon/);
    t.advance(60_000);
    await t.send('channel.chat.message', chat('ana', '!equipo @bea'));
    expect(t.said.at(-1)).toMatch(/@bea todavía no tiene Pokémon/);
    t.advance(60_000);
    await t.send('channel.chat.message', chat('ana', '!equipo @nadie'));
    expect(t.said.at(-1)).toMatch(/no conozco a @nadie/);
  });

  it('answers once every 20 seconds per user so it cannot flood the chat', async () => {
    const t = setup({ users: [userDoc('ana', team())] });
    await t.send('channel.chat.message', chat('ana', '!equipo'));
    const after1 = t.said.length;
    t.advance(5_000);
    await t.send('channel.chat.message', chat('ana', '!equipo'));
    expect(t.said).toHaveLength(after1);
    t.advance(20_000);
    await t.send('channel.chat.message', chat('ana', '!equipo'));
    expect(t.said).toHaveLength(after1 + 1);
  });

  it('does not count the command as a new player when the user has no record yet', async () => {
    const t = setup();
    await t.send('channel.chat.message', chat('nueva', '!equipo'));
    expect(t.said.at(-1)).toMatch(/aún no tienes ningún Pokémon/);
  });
});


describe('prize history on the user', () => {
  it('stores each prize with its tier and what happened, newest last', async () => {
    const t = setup({ users: [{ ...userDoc('ana', []), points: 499, awardCount: 0 }] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    const prizes = t.users.get('id-ana')?.prizes ?? [];
    expect(prizes).toHaveLength(1);
    expect(prizes[0]).toMatchObject({ name: 'mon-c', tier: 'C', outcome: 'added', gift: false });
    expect(prizes[0].at).toBeGreaterThan(0);
  });

  it('records the welcome gift as a gift', async () => {
    const t = setup({ users: [{ ...userDoc('ana', []), followed: false }] });
    await registerUser(t.deps, { id: 'id-ana', login: 'ana', displayName: 'ana' }, { follower: true });
    expect(t.users.get('id-ana')?.prizes?.[0]).toMatchObject({ gift: true });
  });

  it('keeps only the last 30', async () => {
    const old = Array.from({ length: 30 }, (_, i) => ({
      at: i,
      name: `old-${i}`,
      tier: 'C' as const,
      shiny: false,
      sprite: '',
      outcome: 'added' as const,
      gift: false,
    }));
    const t = setup({ users: [{ ...userDoc('ana', []), points: 499, awardCount: 0, prizes: old }] });
    await t.send('channel.chat.message', chat('ana', 'hola'));
    const prizes = t.users.get('id-ana')!.prizes!;
    expect(prizes).toHaveLength(30);
    expect(prizes[0].name).toBe('old-1');
    expect(prizes[29].name).toBe('mon-c');
  });
});

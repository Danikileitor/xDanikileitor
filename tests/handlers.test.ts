import { beforeEach, describe, expect, it } from 'vitest';
import { handleNotification } from '../netlify/functions/_lib/handlers';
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
  box: [],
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

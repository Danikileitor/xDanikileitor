import { describe, expect, it } from 'vitest';
import { adminGiftPokemon, awardPokemon, giftPokemon, tierForAward } from '../netlify/functions/_lib/team';
import type { OwnedPokemon, PokemonSpecies, Tier } from '../shared/types';

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};

const species = (id: number, tier: Tier, bst: number): PokemonSpecies => ({
  id,
  name: `mon-${id}`,
  types: ['normal'],
  bst,
  tier,
  isLegendary: tier === 'Z',
  sprite: `s${id}.png`,
  shinySprite: `shiny${id}.png`,
});

const owned = (id: number, bst: number): OwnedPokemon => ({
  speciesId: id,
  name: `mon-${id}`,
  types: ['normal'],
  bst,
  tier: 'C',
  shiny: false,
  sprite: `s${id}.png`,
  obtainedAt: 1,
});

describe('tierForAward', () => {
  it('maps award index to tier', () => {
    const rng = seq(0);
    expect(tierForAward(1, rng)).toBe('C');
    expect(tierForAward(3, rng)).toBe('C');
    expect(tierForAward(4, rng)).toBe('B');
    expect(tierForAward(7, rng)).toBe('A');
    expect(tierForAward(11, rng)).toBe('S');
  });

  it('gives Z or S from the 15th award on, half and half', () => {
    expect(tierForAward(15, seq(0.1))).toBe('Z');
    expect(tierForAward(15, seq(0.9))).toBe('S');
  });
});

describe('awardPokemon', () => {
  const pool = [
    species(1, 'C', 300),
    species(2, 'B', 420),
    species(3, 'A', 520),
    species(4, 'S', 600),
    species(5, 'Z', 680),
    species(6, 'B', 430),
  ];
  const member = (id: number, tier: Tier) => ({ ...owned(id, 300), tier });

  it('puts the first pokemon in an empty team', () => {
    const result = awardPokemon({ team: [], awardCount: 0 }, pool, seq(0, 0.5));
    expect(result.team).toHaveLength(1);
    expect(result.team[0].tier).toBe('C');
    expect(result.awardCount).toBe(1);
    expect(result.awarded).toEqual(result.team[0]);
    expect(result).not.toHaveProperty('box');
  });

  it('upgrades a member of a full team to the next tier instead of adding a seventh', () => {
    const team = [1, 2, 3, 4, 5, 6].map((id) => member(id, 'C'));
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.5, 0.5));
    expect(result.team).toHaveLength(6);
    expect(result.awardCount).toBe(7);
    expect(result.team.filter((p) => p.tier === 'B')).toHaveLength(1);
    expect(result.team.filter((p) => p.tier === 'C')).toHaveLength(5);
    expect(result.upgradedFrom?.tier).toBe('C');
    expect(result.awarded?.tier).toBe('B');
  });

  it('upgrades the member with the lowest BST', () => {
    const bsts = [450, 380, 500, 420, 390, 470];
    const team = bsts.map((bst, i) => ({ ...member(i + 1, 'C'), bst }));
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0.5, 0, 0.5));
    expect(result.upgradedFrom?.speciesId).toBe(2);
    expect(result.team.map((p) => p.speciesId)).not.toContain(2);
    expect(result.team[1].tier).toBe('B'); // ocupa el mismo hueco
  });

  it('skips a lowest-BST member that is already at the top tier and upgrades the next lowest', () => {
    const team = [
      { ...member(1, 'Z'), bst: 300 },
      { ...member(2, 'C'), bst: 400 },
      { ...member(3, 'C'), bst: 350 },
      ...[4, 5, 6].map((id) => ({ ...member(id, 'S'), bst: 600 })),
    ];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0.5, 0, 0.5));
    expect(result.upgradedFrom?.speciesId).toBe(3);
  });

  it('only upgrades members that are not at the top tier', () => {
    const team = [member(1, 'Z'), member(2, 'Z'), member(3, 'Z'), member(4, 'Z'), member(5, 'Z'), member(7, 'S')];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.5, 0.5));
    expect(result.upgradedFrom?.speciesId).toBe(7);
    expect(result.awarded?.tier).toBe('Z');
  });

  it('keeps a shiny when its slot is upgraded', () => {
    const team = [{ ...member(1, 'C'), shiny: true }, ...[2, 3, 4, 5, 6].map((id) => member(id, 'Z'))];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.5, 0.9));
    expect(result.awarded?.shiny).toBe(true);
    expect(result.awarded?.sprite).toMatch(/^shiny/);
  });

  it('prefers a species the team does not have yet', () => {
    const team = [member(2, 'C'), ...[11, 12, 13, 14, 15].map((id) => member(id, 'Z'))];
    // El tier B del pool tiene dos especies (2 y 6); el equipo ya tiene la 2.
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.9));
    expect(result.awarded?.speciesId).toBe(6);
  });

  it('marks shiny when the roll is below 4 %', () => {
    expect(awardPokemon({ team: [], awardCount: 0 }, pool, seq(0, 0.03)).awarded?.shiny).toBe(true);
    expect(awardPokemon({ team: [], awardCount: 0 }, pool, seq(0, 0.05)).awarded?.shiny).toBe(false);
  });

  it('uses the shiny sprite for shiny pokemon', () => {
    expect(awardPokemon({ team: [], awardCount: 0 }, pool, seq(0, 0.03)).awarded?.sprite).toBe('shiny1.png');
  });
});

describe('awardPokemon with a team of six Z', () => {
  const zs = (bsts: number[]) =>
    bsts.map((bst, i) => ({ ...owned(i + 1, bst), tier: 'Z' as const }));
  const zpool = (bsts: Record<number, number>) =>
    Object.entries(bsts).map(([id, bst]) => species(Number(id), 'Z', bst));

  it('swaps the lowest-BST Z for the Z with the next higher BST', () => {
    const team = zs([600, 620, 640, 660, 680, 700]);
    const pool = [...zpool({ 1: 600, 2: 620, 3: 640, 4: 660, 5: 680, 6: 700 }), species(20, 'Z', 610), species(21, 'Z', 650)];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.9));
    expect(result.outcome).toBe('bst');
    expect(result.upgradedFrom?.speciesId).toBe(1);
    expect(result.awarded?.speciesId).toBe(20); // 610: el siguiente BST por encima de 600
    expect(result.team[0].speciesId).toBe(20);
    expect(result.awardCount).toBe(7);
  });

  it('keeps the shiny when swapping', () => {
    const team = [{ ...zs([600])[0], shiny: true }, ...zs([620, 640, 660, 680, 700]).map((p, i) => ({ ...p, speciesId: i + 2 }))];
    const pool = [...zpool({ 1: 600 }), species(20, 'Z', 610)];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.9));
    expect(result.awarded?.shiny).toBe(true);
  });

  it('makes the lowest-BST Z shiny when no Z has a higher BST', () => {
    const team = zs([600, 620, 640, 660, 680, 700]);
    const pool = zpool({ 1: 600, 2: 620, 3: 640, 4: 660, 5: 680, 6: 700 }); // ninguno libre con más BST
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.9));
    expect(result.outcome).toBe('shiny');
    expect(result.team[0].shiny).toBe(true);
    expect(result.team[0].speciesId).toBe(1);
    expect(result.team[0].sprite).toMatch(/^shiny/);
    expect(result.team.slice(1).every((p) => !p.shiny)).toBe(true);
  });

  it('changes nothing, but uses up the award, when it is shiny and cannot improve', () => {
    const team = zs([600, 620, 640, 660, 680, 700]).map((p, i) => (i === 0 ? { ...p, shiny: true } : p));
    const pool = zpool({ 1: 600, 2: 620, 3: 640, 4: 660, 5: 680, 6: 700 });
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0.9));
    expect(result.outcome).toBe('maxed');
    expect(result.awarded).toBeNull();
    expect(result.team).toEqual(team);
    expect(result.awardCount).toBe(7);
  });
});

describe('giftPokemon', () => {
  const pool = [species(1, 'C', 300), species(2, 'S', 600)];

  it('hands out a tier C Pokémon without using up the award schedule', () => {
    const r = giftPokemon({ team: [], awardCount: 0 }, pool, () => 0.5);
    expect(r.awarded.tier).toBe('C');
    expect(r.team).toHaveLength(1);
    expect(r.awardCount).toBe(0);
  });
});

describe('adminGiftPokemon', () => {
  const pool = [species(1, 'C', 300), species(2, 'B', 420), species(3, 'A', 520), species(4, 'S', 600)];

  it('adds a Pokémon of the chosen tier to a team with room, without using up the award schedule', () => {
    const r = adminGiftPokemon({ team: [], awardCount: 3 }, pool, () => 0.5, 'A');
    expect(r.team).toHaveLength(1);
    expect(r.awarded?.tier).toBe('A');
    expect(r.awardCount).toBe(3);
    expect(r.outcome).toBe('added');
  });

  it('upgrades the lowest-BST member when the team is full, ignoring the chosen tier, and keeps awardCount', () => {
    const team = [1, 2, 3, 4, 5, 6].map((id) => ({ ...owned(id, 300 + id), tier: 'C' as const }));
    const r = adminGiftPokemon({ team, awardCount: 9 }, pool, () => 0.5, 'S');
    expect(r.team).toHaveLength(6);
    expect(r.upgradedFrom?.speciesId).toBe(1);
    expect(r.awarded?.tier).toBe('B');
    expect(r.awardCount).toBe(9);
  });
});

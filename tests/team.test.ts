import { describe, expect, it } from 'vitest';
import { awardPokemon, giftPokemon, tierForAward } from '../netlify/functions/_lib/team';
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

  it('upgrades one member of a full team to the next tier instead of adding a seventh', () => {
    const team = [1, 2, 3, 4, 5, 6].map((id) => member(id, 'C'));
    // 15 → tier C (premio nº 7 sería B, pero la mejora depende del miembro, no del contador)
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0.5, 0, 0.5, 0.5));
    expect(result.team).toHaveLength(6);
    expect(result.awardCount).toBe(7);
    expect(result.team.filter((p) => p.tier === 'B')).toHaveLength(1);
    expect(result.team.filter((p) => p.tier === 'C')).toHaveLength(5);
    expect(result.upgradedFrom?.tier).toBe('C');
    expect(result.awarded?.tier).toBe('B');
  });

  it('picks the member to upgrade at random', () => {
    const team = [1, 2, 3, 4, 5, 6].map((id) => member(id, 'C'));
    const first = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0, 0.5, 0.5));
    const last = awardPokemon({ team, awardCount: 6 }, pool, seq(0.99, 0, 0.5, 0.5));
    expect(first.upgradedFrom?.speciesId).toBe(1);
    expect(last.upgradedFrom?.speciesId).toBe(6);
  });

  it('only upgrades members that are not at the top tier', () => {
    const team = [member(1, 'Z'), member(2, 'Z'), member(3, 'Z'), member(4, 'Z'), member(5, 'Z'), member(7, 'S')];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0.5, 0, 0.5, 0.5));
    expect(result.upgradedFrom?.speciesId).toBe(7);
    expect(result.awarded?.tier).toBe('Z');
  });

  it('changes nothing, but uses up the award, when the whole team is at the top tier', () => {
    const team = [1, 2, 3, 4, 5, 6].map((id) => member(id, 'Z'));
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0.5));
    expect(result.team).toEqual(team);
    expect(result.awarded).toBeNull();
    expect(result.awardCount).toBe(7);
  });

  it('keeps a shiny when its slot is upgraded', () => {
    const team = [{ ...member(1, 'C'), shiny: true }, ...[2, 3, 4, 5, 6].map((id) => member(id, 'Z'))];
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0, 0.5, 0.9));
    expect(result.awarded?.shiny).toBe(true);
    expect(result.awarded?.sprite).toMatch(/^shiny/);
  });

  it('prefers a species the team does not have yet', () => {
    const team = [member(2, 'C'), ...[11, 12, 13, 14, 15].map((id) => member(id, 'Z'))];
    // El tier B del pool tiene dos especies (2 y 6); el equipo ya tiene la 2.
    const result = awardPokemon({ team, awardCount: 6 }, pool, seq(0, 0, 0.9));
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

describe('giftPokemon', () => {
  const pool = [species(1, 'C', 300), species(2, 'S', 600)];

  it('hands out a tier C Pokémon without using up the award schedule', () => {
    const r = giftPokemon({ team: [], awardCount: 0 }, pool, () => 0.5);
    expect(r.awarded.tier).toBe('C');
    expect(r.team).toHaveLength(1);
    expect(r.awardCount).toBe(0);
  });
});

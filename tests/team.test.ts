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
  const pool = [species(1, 'C', 300), species(2, 'A', 520)];

  it('puts the first pokemon in an empty team', () => {
    const result = awardPokemon({ team: [], box: [], awardCount: 0 }, pool, seq(0, 0.5));
    expect(result.team).toHaveLength(1);
    expect(result.team[0].speciesId).toBe(1);
    expect(result.box).toHaveLength(0);
    expect(result.awardCount).toBe(1);
    expect(result.awarded).toEqual(result.team[0]);
  });

  it('replaces the lowest-BST member of a full team and boxes it', () => {
    const team = [owned(10, 300), owned(11, 450), owned(12, 460), owned(13, 470), owned(14, 480), owned(15, 490)];
    const result = awardPokemon({ team, box: [], awardCount: 6 }, pool, seq(0, 0.5));
    expect(result.awarded.speciesId).toBe(2);
    expect(result.team).toHaveLength(6);
    expect(result.team.map((p) => p.speciesId)).toContain(2);
    expect(result.team.map((p) => p.speciesId)).not.toContain(10);
    expect(result.box.map((p) => p.speciesId)).toEqual([10]);
  });

  it('boxes the new pokemon when it is not better than the lowest member', () => {
    const team = [owned(10, 600), owned(11, 610), owned(12, 620), owned(13, 630), owned(14, 640), owned(15, 650)];
    const result = awardPokemon({ team, box: [], awardCount: 6 }, pool, seq(0, 0.5));
    expect(result.team).toEqual(team);
    expect(result.box.map((p) => p.speciesId)).toEqual([2]);
  });

  it('marks shiny when the roll is below 4 %', () => {
    expect(awardPokemon({ team: [], box: [], awardCount: 0 }, pool, seq(0, 0.03)).awarded.shiny).toBe(true);
    expect(awardPokemon({ team: [], box: [], awardCount: 0 }, pool, seq(0, 0.05)).awarded.shiny).toBe(false);
  });

  it('uses the shiny sprite for shiny pokemon', () => {
    expect(awardPokemon({ team: [], box: [], awardCount: 0 }, pool, seq(0, 0.03)).awarded.sprite).toBe('shiny1.png');
  });
});

describe('giftPokemon', () => {
  const pool = [species(1, 'C', 300), species(2, 'S', 600)];

  it('hands out a tier C Pokémon without using up the award schedule', () => {
    const r = giftPokemon({ team: [], box: [], awardCount: 0 }, pool, () => 0.5);
    expect(r.awarded.tier).toBe('C');
    expect(r.team).toHaveLength(1);
    expect(r.awardCount).toBe(0);
  });
});

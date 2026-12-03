import { describe, expect, it } from 'vitest';
import { resolveBattle } from '../netlify/functions/_lib/battle';
import { typeMultiplier } from '../netlify/functions/_lib/typeChart';
import type { OwnedPokemon, PokemonType } from '../shared/types';

const mon = (name: string, types: PokemonType[], bst = 400): OwnedPokemon => ({
  speciesId: 1,
  name,
  types,
  bst,
  tier: 'B',
  shiny: false,
  sprite: '',
  obtainedAt: 1,
});

const fixedRng = () => 0.5;

describe('typeMultiplier', () => {
  it('handles super effective, resisted and immune matchups', () => {
    expect(typeMultiplier('fire', ['grass'])).toBe(2);
    expect(typeMultiplier('fire', ['water'])).toBe(0.5);
    expect(typeMultiplier('normal', ['ghost'])).toBe(0);
  });

  it('multiplies across both defender types', () => {
    expect(typeMultiplier('fire', ['grass', 'bug'])).toBe(4);
  });
});

describe('resolveBattle', () => {
  it('lets the team with type advantage win', () => {
    const result = resolveBattle([mon('charmander', ['fire'])], [mon('bulbasaur', ['grass'])], fixedRng);
    expect(result.winner).toBe('A');
    expect(result.duels).toEqual([{ a: 'charmander', b: 'bulbasaur', winner: 'A' }]);
  });

  it('lets B win when B has the advantage', () => {
    const result = resolveBattle([mon('bulbasaur', ['grass'])], [mon('charmander', ['fire'])], fixedRng);
    expect(result.winner).toBe('B');
  });

  it('makes A win when team B is empty', () => {
    const result = resolveBattle([mon('a', ['normal'])], [], fixedRng);
    expect(result.winner).toBe('A');
  });

  it('records one duel per position of the longer team', () => {
    const a = [mon('a1', ['fire']), mon('a2', ['fire']), mon('a3', ['fire'])];
    const b = [mon('b1', ['grass']), mon('b2', ['grass'])];
    const result = resolveBattle(a, b, fixedRng);
    expect(result.duels).toHaveLength(3);
    expect(result.duels[2]).toEqual({ a: 'a3', b: '—', winner: 'A' });
  });

  it('decides a drawn battle with the rng', () => {
    const a = [mon('a1', ['normal']), mon('a2', ['normal'], 100)];
    const b = [mon('b1', ['normal'], 100), mon('b2', ['normal'])];
    expect(resolveBattle(a, b, () => 0.1).winner).toBe('A');
    expect(resolveBattle(a, b, () => 0.9).winner).toBe('B');
  });
});

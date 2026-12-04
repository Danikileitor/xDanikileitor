import { SHINY_RATE } from '../../../shared/constants';
import type { OwnedPokemon, PokemonSpecies, Tier } from '../../../shared/types';

const TEAM_SIZE = 6;

interface TeamState {
  team: OwnedPokemon[];
  box: OwnedPokemon[];
  awardCount: number;
}

export function tierForAward(awardIndex: number, rng: () => number): Tier {
  if (awardIndex <= 3) return 'C';
  if (awardIndex <= 6) return 'B';
  if (awardIndex <= 10) return 'A';
  if (awardIndex <= 14) return 'S';
  return rng() < 0.5 ? 'Z' : 'S';
}

export function awardPokemon(
  state: TeamState,
  pool: PokemonSpecies[],
  rng: () => number,
): TeamState & { awarded: OwnedPokemon } {
  const awardCount = state.awardCount + 1;
  const tier = tierForAward(awardCount, rng);

  const inTier = pool.filter((s) => s.tier === tier);
  const candidates = inTier.length > 0 ? inTier : pool;
  const teamIds = new Set(state.team.map((p) => p.speciesId));
  const fresh = candidates.filter((s) => !teamIds.has(s.id));
  const choices = fresh.length > 0 ? fresh : candidates;

  const picked = choices[Math.floor(rng() * choices.length)];
  const shiny = rng() < SHINY_RATE;
  const awarded: OwnedPokemon = {
    speciesId: picked.id,
    name: picked.name,
    types: picked.types,
    bst: picked.bst,
    tier: picked.tier,
    shiny,
    sprite: shiny ? picked.shinySprite : picked.sprite,
    obtainedAt: Date.now(),
  };

  if (state.team.length < TEAM_SIZE) {
    return { team: [...state.team, awarded], box: state.box, awardCount, awarded };
  }

  let lowestIndex = 0;
  state.team.forEach((p, i) => {
    if (p.bst < state.team[lowestIndex].bst) lowestIndex = i;
  });
  const lowest = state.team[lowestIndex];

  if (awarded.bst > lowest.bst) {
    const team = state.team.map((p, i) => (i === lowestIndex ? awarded : p));
    return { team, box: [...state.box, lowest], awardCount, awarded };
  }
  return { team: state.team, box: [...state.box, awarded], awardCount, awarded };
}

/** Regalo de bienvenida: un Pokémon de tier C que no cuenta para el calendario de premios por puntos. */
export function giftPokemon(
  state: TeamState,
  pool: PokemonSpecies[],
  rng: () => number,
): TeamState & { awarded: OwnedPokemon } {
  const result = awardPokemon({ ...state, awardCount: 0 }, pool, rng);
  return { ...result, awardCount: state.awardCount };
}

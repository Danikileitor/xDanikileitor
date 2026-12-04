import { SHINY_RATE } from '../../../shared/constants';
import type { OwnedPokemon, PokemonSpecies, Tier } from '../../../shared/types';

const TEAM_SIZE = 6;

const TIER_ORDER: Tier[] = ['C', 'B', 'A', 'S', 'Z'];

interface TeamState {
  team: OwnedPokemon[];
  awardCount: number;
}

export interface AwardResult extends TeamState {
  /** El Pokémon que acaba de entrar al equipo, o null si no había nada que mejorar. */
  awarded: OwnedPokemon | null;
  /** Si el premio fue una mejora, el Pokémon al que sustituye. */
  upgradedFrom?: OwnedPokemon;
}

const nextTier = (tier: Tier): Tier | null => TIER_ORDER[TIER_ORDER.indexOf(tier) + 1] ?? null;

function pickSpecies(pool: PokemonSpecies[], tier: Tier, takenIds: Set<number>, rng: () => number): PokemonSpecies {
  const inTier = pool.filter((s) => s.tier === tier);
  const candidates = inTier.length > 0 ? inTier : pool;
  const fresh = candidates.filter((s) => !takenIds.has(s.id));
  const choices = fresh.length > 0 ? fresh : candidates;
  return choices[Math.floor(rng() * choices.length)];
}

function own(species: PokemonSpecies, shiny: boolean): OwnedPokemon {
  return {
    speciesId: species.id,
    name: species.name,
    types: species.types,
    bst: species.bst,
    tier: species.tier,
    shiny,
    sprite: shiny ? species.shinySprite : species.sprite,
    obtainedAt: Date.now(),
  };
}

export function tierForAward(awardIndex: number, rng: () => number): Tier {
  if (awardIndex <= 3) return 'C';
  if (awardIndex <= 6) return 'B';
  if (awardIndex <= 10) return 'A';
  if (awardIndex <= 14) return 'S';
  return rng() < 0.5 ? 'Z' : 'S';
}

/**
 * Premio por puntos. Con hueco libre entra un Pokémon nuevo (según el nº de premio). Con el equipo completo no hay
 * caja: se sustituye al miembro de menor BST (entre los que no estén ya en el tier máximo) por una especie del tier
 * siguiente, en el mismo hueco. Un shiny sigue
 * siéndolo al mejorar. Si todo el equipo está al máximo no cambia nada, pero el premio se da por entregado.
 */
export function awardPokemon(state: TeamState, pool: PokemonSpecies[], rng: () => number): AwardResult {
  const awardCount = state.awardCount + 1;
  const teamIds = new Set(state.team.map((p) => p.speciesId));

  if (state.team.length < TEAM_SIZE) {
    const species = pickSpecies(pool, tierForAward(awardCount, rng), teamIds, rng);
    const awarded = own(species, rng() < SHINY_RATE);
    return { team: [...state.team, awarded], awardCount, awarded };
  }

  const upgradable = state.team
    .map((p, index) => ({ p, index, to: nextTier(p.tier) }))
    .filter((c): c is { p: OwnedPokemon; index: number; to: Tier } => c.to !== null && pool.some((s) => s.tier === c.to));
  if (upgradable.length === 0) return { team: state.team, awardCount, awarded: null };

  const chosen = upgradable.reduce((lowest, c) => (c.p.bst < lowest.p.bst ? c : lowest));
  const species = pickSpecies(pool, chosen.to, teamIds, rng);
  const awarded = own(species, chosen.p.shiny || rng() < SHINY_RATE);
  const team = state.team.map((p, i) => (i === chosen.index ? awarded : p));
  return { team, awardCount, awarded, upgradedFrom: chosen.p };
}

/** Regalo de bienvenida: un Pokémon de tier C que no cuenta para el calendario de premios por puntos. */
export function giftPokemon(
  state: TeamState,
  pool: PokemonSpecies[],
  rng: () => number,
): TeamState & { awarded: OwnedPokemon } {
  const species = pickSpecies(pool, 'C', new Set(state.team.map((p) => p.speciesId)), rng);
  const awarded = own(species, rng() < SHINY_RATE);
  return { team: [...state.team, awarded], awardCount: state.awardCount, awarded };
}

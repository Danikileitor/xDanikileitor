import { SHINY_RATE } from '../../../shared/constants';
import type { OwnedPokemon, PokemonSpecies, Tier } from '../../../shared/types';

const TEAM_SIZE = 6;

const TIER_ORDER: Tier[] = ['C', 'B', 'A', 'S', 'Z'];

interface TeamState {
  team: OwnedPokemon[];
  awardCount: number;
}

/** Qué pasó con el premio: un Pokémon nuevo, mejora de tier, mejora de BST (equipo todo Z), shiny, o nada. */
export type AwardOutcome = 'added' | 'tier' | 'bst' | 'shiny' | 'maxed';

export interface AwardResult extends TeamState {
  outcome: AwardOutcome;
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
    return { team: [...state.team, awarded], awardCount, awarded, outcome: 'added' };
  }

  const upgradable = state.team
    .map((p, index) => ({ p, index, to: nextTier(p.tier) }))
    .filter((c): c is { p: OwnedPokemon; index: number; to: Tier } => c.to !== null && pool.some((s) => s.tier === c.to));
  if (upgradable.length === 0) {
    return state.team.every((p) => p.tier === 'Z')
      ? improveTopTeam(state, pool, awardCount, teamIds, rng)
      : { team: state.team, awardCount, awarded: null, outcome: 'maxed' };
  }

  const chosen = upgradable.reduce((lowest, c) => (c.p.bst < lowest.p.bst ? c : lowest));
  const species = pickSpecies(pool, chosen.to, teamIds, rng);
  const awarded = own(species, chosen.p.shiny || rng() < SHINY_RATE);
  const team = state.team.map((p, i) => (i === chosen.index ? awarded : p));
  return { team, awardCount, awarded, upgradedFrom: chosen.p, outcome: 'tier' };
}

/**
 * Equipo de seis Z: se intenta cambiar el Z de menor BST por el Z libre con el BST inmediatamente superior (conserva
 * el shiny). Si no hay ninguno con más BST, ese Pokémon pasa a ser shiny; si ya lo era, no cambia nada.
 */
function improveTopTeam(
  state: TeamState,
  pool: PokemonSpecies[],
  awardCount: number,
  teamIds: Set<number>,
  rng: () => number,
): AwardResult {
  const index = state.team.reduce((lowest, p, i) => (p.bst < state.team[lowest].bst ? i : lowest), 0);
  const current = state.team[index];

  const better = pool.filter((s) => s.tier === 'Z' && s.bst > current.bst && !teamIds.has(s.id));
  if (better.length > 0) {
    const nextBst = Math.min(...better.map((s) => s.bst));
    const same = better.filter((s) => s.bst === nextBst);
    const species = same[Math.floor(rng() * same.length)];
    const awarded = own(species, current.shiny || rng() < SHINY_RATE);
    return {
      team: state.team.map((p, i) => (i === index ? awarded : p)),
      awardCount,
      awarded,
      upgradedFrom: current,
      outcome: 'bst',
    };
  }

  if (current.shiny) return { team: state.team, awardCount, awarded: null, outcome: 'maxed' };

  const species = pool.find((s) => s.id === current.speciesId);
  const awarded: OwnedPokemon = { ...current, shiny: true, sprite: species?.shinySprite ?? current.sprite };
  return {
    team: state.team.map((p, i) => (i === index ? awarded : p)),
    awardCount,
    awarded,
    upgradedFrom: current,
    outcome: 'shiny',
  };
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

/**
 * Regalo del administrador. Con hueco libre añade un Pokémon del tier elegido; con el equipo completo mejora como un
 * premio normal (el de menor BST). Nunca gasta el calendario de premios por puntos: `awardCount` no cambia.
 */
export function adminGiftPokemon(state: TeamState, pool: PokemonSpecies[], rng: () => number, tier: Tier): AwardResult {
  if (state.team.length < TEAM_SIZE) {
    const species = pickSpecies(pool, tier, new Set(state.team.map((p) => p.speciesId)), rng);
    const awarded = own(species, rng() < SHINY_RATE);
    return { team: [...state.team, awarded], awardCount: state.awardCount, awarded, outcome: 'added' };
  }
  return { ...awardPokemon(state, pool, rng), awardCount: state.awardCount };
}

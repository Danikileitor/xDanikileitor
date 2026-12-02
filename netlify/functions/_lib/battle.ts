import type { OwnedPokemon } from '../../../shared/types';
import { typeMultiplier } from './typeChart';

type Side = 'A' | 'B';
export interface Duel {
  a: string;
  b: string;
  winner: Side;
}

const EMPTY_SLOT = '—';

function duelScore(attacker: OwnedPokemon, defender: OwnedPokemon, rng: () => number): number {
  const advantage = Math.max(...attacker.types.map((t) => typeMultiplier(t, defender.types)));
  return attacker.bst * advantage * (0.85 + rng() * 0.3);
}

export function resolveBattle(
  teamA: OwnedPokemon[],
  teamB: OwnedPokemon[],
  rng: () => number,
): { winner: Side; duels: Duel[] } {
  const slots = Math.max(teamA.length, teamB.length);
  const duels: Duel[] = [];
  let winsA = 0;
  let winsB = 0;

  for (let i = 0; i < slots; i++) {
    const a = teamA[i];
    const b = teamB[i];
    let winner: Side;
    if (!a) winner = 'B';
    else if (!b) winner = 'A';
    else {
      const scoreA = duelScore(a, b, rng);
      const scoreB = duelScore(b, a, rng);
      winner = scoreA === scoreB ? (rng() < 0.5 ? 'A' : 'B') : scoreA > scoreB ? 'A' : 'B';
    }
    if (winner === 'A') winsA++;
    else winsB++;
    duels.push({ a: a?.name ?? EMPTY_SLOT, b: b?.name ?? EMPTY_SLOT, winner });
  }

  const winner: Side = winsA === winsB ? (rng() < 0.5 ? 'A' : 'B') : winsA > winsB ? 'A' : 'B';
  return { winner, duels };
}

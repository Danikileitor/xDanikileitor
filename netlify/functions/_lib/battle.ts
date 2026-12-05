import type { BattleDuel, OwnedPokemon } from "../../../shared/types";
import { typeMultiplier } from "./typeChart";

type Side = "A" | "B";
export type Duel = BattleDuel;

const EMPTY_SLOT = "—";

function advantageOf(attacker: OwnedPokemon, defender: OwnedPokemon): number {
  return Math.max(
    ...attacker.types.map((t) => typeMultiplier(t, defender.types)),
  );
}

function duelScore(
  attacker: OwnedPokemon,
  defender: OwnedPokemon,
  rng: () => number,
): number {
  return attacker.bst * advantageOf(attacker, defender) * (0.85 + rng() * 0.3);
}

/** Vida del ganador: más alta cuanto mayor la ventaja (entre 10 y 90 si hubo rival, 100 si no). */
const remainingHp = (winnerScore: number, loserScore: number) =>
  Math.min(
    90,
    Math.max(10, Math.round(((winnerScore - loserScore) / winnerScore) * 100)),
  );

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
    let hp = 100;
    if (!a) winner = "B";
    else if (!b) winner = "A";
    else {
      const scoreA = duelScore(a, b, rng);
      const scoreB = duelScore(b, a, rng);
      winner =
        scoreA === scoreB
          ? rng() < 0.5
            ? "A"
            : "B"
          : scoreA > scoreB
            ? "A"
            : "B";
      hp =
        winner === "A"
          ? remainingHp(scoreA, scoreB)
          : remainingHp(scoreB, scoreA);
    }
    if (winner === "A") winsA++;
    else winsB++;
    duels.push({
      a: a?.name ?? EMPTY_SLOT,
      b: b?.name ?? EMPTY_SLOT,
      winner,
      aSprite: a?.sprite,
      bSprite: b?.sprite,
      aTier: a?.tier,
      bTier: b?.tier,
      aMult: a && b ? advantageOf(a, b) : undefined,
      bMult: a && b ? advantageOf(b, a) : undefined,
      hp,
    });
  }

  const winner: Side =
    winsA === winsB ? (rng() < 0.5 ? "A" : "B") : winsA > winsB ? "A" : "B";
  return { winner, duels };
}

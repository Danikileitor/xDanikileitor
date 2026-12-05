import { Link } from "react-router-dom";
import type { BattleDoc, BattleDuel } from "../../shared/types";

const pretty = (name: string) => name.replace(/-/g, " ");

function Fighter({
  name,
  sprite,
  tier,
  mult,
  hp,
  won,
}: {
  name: string;
  sprite?: string | null;
  tier?: string | null;
  mult?: number | null;
  hp: number;
  won: boolean;
}) {
  if (name === "—") {
    return (
      <div className="fighter fighter--empty">
        <span className="fighter__name">Sin Pokémon</span>
      </div>
    );
  }
  return (
    <div className="fighter" data-won={won} data-tier={tier ?? undefined}>
      {sprite && (
        <img
          className="fighter__sprite"
          src={sprite}
          alt={pretty(name)}
          width={56}
          height={56}
          loading="lazy"
        />
      )}
      <span className="fighter__name">{pretty(name)}</span>
      {tier && (
        <span className="tier" data-tier={tier}>
          Tier {tier}
        </span>
      )}
      {mult != null && mult > 1 && (
        <span className="fighter__eff">Supereficaz</span>
      )}
      <div
        className="hp"
        role="img"
        aria-label={`${pretty(name)}: ${hp}% de vida`}
        data-hp={hp}
      >
        <div className="hp__fill" style={{ width: `${hp}%` }} />
      </div>
    </div>
  );
}

function DuelRow({ duel }: { duel: BattleDuel }) {
  const winner = duel.winner === "A" ? duel.a : duel.b;
  // Combates anteriores a los detalles: solo hay nombres.
  if (duel.hp == null) {
    return (
      <li className="duel duel--plain" data-winner={duel.winner}>
        {duel.a} contra {duel.b}: gana {winner}
      </li>
    );
  }
  const hp = duel.hp;
  return (
    <li className="duel" data-winner={duel.winner}>
      <Fighter
        name={duel.a}
        sprite={duel.aSprite}
        tier={duel.aTier}
        mult={duel.aMult}
        hp={duel.winner === "A" ? hp : 0}
        won={duel.winner === "A"}
      />
      <span className="duel__vs" aria-hidden="true">
        VS
      </span>
      <Fighter
        name={duel.b}
        sprite={duel.bSprite}
        tier={duel.bTier}
        mult={duel.bMult}
        hp={duel.winner === "B" ? hp : 0}
        won={duel.winner === "B"}
      />
    </li>
  );
}

/** Resumen visual de un combate terminado: marcador y un duelo por línea, con barras de vida. */
export function BattleReplay({
  battle,
  showHead = true,
}: {
  battle: BattleDoc;
  showHead?: boolean;
}) {
  const challengerWon = battle.winnerId === battle.challengerId;
  const winner = challengerWon ? battle.challengerLogin : battle.opponentLogin;
  const loser = challengerWon ? battle.opponentLogin : battle.challengerLogin;
  const winnerSide = challengerWon ? "A" : "B";
  const winnerWins = battle.duels.filter((d) => d.winner === winnerSide).length;
  const loserWins = battle.duels.length - winnerWins;

  return (
    <div className="replay">
      {showHead && (
        <div className="replay__head">
          <p className="replay__title">
            <Link to={`/usuario/${winner}`}>@{winner}</Link> gana a{" "}
            <Link to={`/usuario/${loser}`}>@{loser}</Link>
          </p>
          <span className="replay__score" aria-label="Marcador">
            {winnerWins} – {loserWins}
          </span>
          {battle.rewarded && (
            <span className="chip chip--win">+50 puntos</span>
          )}
        </div>
      )}
      <ol className="duels-visual">
        {battle.duels.map((d, i) => (
          <DuelRow key={i} duel={d} />
        ))}
      </ol>
    </div>
  );
}

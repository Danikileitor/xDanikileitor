import {
  ECONOMY,
  POINTS_PER_POKEMON,
  SHINY_RATE,
} from "../../shared/constants";

interface Row {
  label: string;
  points: number;
  affiliateOnly?: boolean;
}

const ROWS: Row[] = [
  { label: "Mensaje en el chat", points: ECONOMY.message },
  { label: "Cada emote (Twitch y 7TV)", points: ECONOMY.emote },
  { label: "Follow al canal", points: ECONOMY.follow },
  { label: "Ganar un !combate", points: ECONOMY.battleWin },
  { label: "Suscripción o resub", points: ECONOMY.sub, affiliateOnly: true },
  { label: "Regalar 1 sub", points: ECONOMY.giftSub, affiliateOnly: true },
  { label: "Bits, de 1 a 100", points: ECONOMY.bitsLow, affiliateOnly: true },
  { label: "Bits, de 101 a 499", points: ECONOMY.bitsMid, affiliateOnly: true },
  { label: "Bits, 500 o más", points: ECONOMY.bitsHigh, affiliateOnly: true },
];

export function EconomyGuide({ affiliate }: { affiliate: boolean }) {
  const rows = ROWS.filter((r) => affiliate || !r.affiliateOnly);

  return (
    <div className="economy">
      <dl className="economy__rows">
        {rows.map((r) => (
          <div key={r.label} className="economy__row">
            <dt>{r.label}</dt>
            <dd>+{r.points}</dd>
          </div>
        ))}
      </dl>
      <p className="economy__note">
        Cada {POINTS_PER_POKEMON} puntos recibes un Pokémon aleatorio, con un{" "}
        {Math.round(SHINY_RATE * 100)} % de que sea shiny. Los puntos no se
        gastan. Con los 6 huecos del equipo llenos, cada Pokémon nuevo sustituye
        al de menor BST por uno del tier siguiente (C → B → A → S → Z); si era
        shiny, el nuevo también lo es. Con los 6 en Z, el de menor BST pasa al Z
        con el BST siguiente; si no hay ninguno mejor, se vuelve shiny.
      </p>
      <p className="economy__note">
        Si sigues el canal y aún no tienes ningún Pokémon, recibes uno de regalo
        (tier C), además de los {ECONOMY.follow} puntos del follow.
      </p>
    </div>
  );
}

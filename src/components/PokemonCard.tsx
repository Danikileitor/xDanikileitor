import type { OwnedPokemon } from "../../shared/types";
import { TYPE_NAMES_ES } from "../lib/typeNames";

/** Casilla del equipo: tier, sprite, nombre, tipos (en español, como badges) y BST. Sin `pokemon` pinta un hueco vacío. */
export function PokemonCard({ pokemon }: { pokemon?: OwnedPokemon }) {
  if (!pokemon) {
    return (
      <div className="slot slot--empty">
        <span className="slot__empty">Hueco libre</span>
      </div>
    );
  }

  return (
    <div
      className="slot"
      data-shiny={pokemon.shiny}
      data-tier={pokemon.tier}
      data-type={pokemon.types[0]}
    >
      {pokemon.shiny && <span className="slot__shiny">Shiny</span>}
      <span className="slot__tier">Tier {pokemon.tier}</span>
      <img
        className="slot__sprite"
        src={pokemon.sprite}
        alt=""
        width={96}
        height={96}
        loading="lazy"
      />
      <span className="slot__name">{pokemon.name.replace(/-/g, " ")}</span>
      <span className="slot__types">
        {pokemon.types.map((t) => (
          <span key={t} className="type-badge" data-type={t}>
            {TYPE_NAMES_ES[t] ?? t}
          </span>
        ))}
      </span>
      <span className="slot__bst">BST {pokemon.bst}</span>
    </div>
  );
}

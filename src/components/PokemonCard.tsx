import type { OwnedPokemon } from '../../shared/types';

/** Casilla de la caja PC: sprite, nombre, tier y BST. Sin `pokemon` pinta un hueco vacío. */
export function PokemonCard({ pokemon }: { pokemon?: OwnedPokemon }) {
  if (!pokemon) {
    return (
      <div className="slot slot--empty">
        <span className="slot__empty">Hueco libre</span>
      </div>
    );
  }

  return (
    <div className="slot" data-shiny={pokemon.shiny}>
      {pokemon.shiny && <span className="slot__shiny">Shiny</span>}
      <img className="slot__sprite" src={pokemon.sprite} alt="" width={96} height={96} loading="lazy" />
      <span className="slot__name">{pokemon.name}</span>
      <span className="slot__meta">
        <span className="tier" data-tier={pokemon.tier}>
          Tier {pokemon.tier}
        </span>
        <span className="slot__bst">BST {pokemon.bst}</span>
      </span>
      <span className="slot__types">{pokemon.types.join(', ')}</span>
    </div>
  );
}

/**
 * Rellena la colección `pokemon_pool` con las especies base de la Pokédex nacional
 * (sin formas) usando PokeAPI. Es idempotente: hace upsert por `id`.
 *
 * Uso: MONGODB_URI=... MONGODB_DB=... npx tsx scripts/seed-pokemon.ts
 */
import { MongoClient } from 'mongodb';
import { classifyTier } from '../netlify/functions/_lib/tiers';
import type { PokemonSpecies, PokemonType } from '../shared/types';

const API = 'https://pokeapi.co/api/v2';
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';
const CONCURRENCY = 10;

async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url);
    if (res.ok) return (await res.json()) as T;
    if (attempt === 3) throw new Error(`${url} → ${res.status}`);
    await new Promise((r) => setTimeout(r, 500 * attempt));
  }
  throw new Error('unreachable');
}

async function buildSpecies(id: number): Promise<PokemonSpecies> {
  const species = await getJson<{
    name: string;
    is_legendary: boolean;
    is_mythical: boolean;
    varieties: { is_default: boolean; pokemon: { url: string } }[];
  }>(`${API}/pokemon-species/${id}`);
  const defaultVariety = species.varieties.find((v) => v.is_default) ?? species.varieties[0];
  const pokemon = await getJson<{
    stats: { base_stat: number }[];
    types: { slot: number; type: { name: string } }[];
  }>(defaultVariety.pokemon.url);

  const bst = pokemon.stats.reduce((sum, s) => sum + s.base_stat, 0);
  const types = pokemon.types
    .sort((a, b) => a.slot - b.slot)
    .map((t) => t.type.name as PokemonType);
  const isLegendary = species.is_legendary || species.is_mythical;

  return {
    id,
    name: species.name,
    types,
    bst,
    tier: classifyTier(bst, isLegendary),
    isLegendary,
    sprite: `${SPRITES}/${id}.png`,
    shinySprite: `${SPRITES}/shiny/${id}.png`,
  };
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Falta MONGODB_URI');
  const dbName = process.env.MONGODB_DB ?? 'randomlocke';

  const list = await getJson<{ count: number }>(`${API}/pokemon-species?limit=1`);
  const ids = Array.from({ length: list.count }, (_, i) => i + 1);

  const client = new MongoClient(uri);
  await client.connect();
  const pool = client.db(dbName).collection<PokemonSpecies>('pokemon_pool');
  await pool.createIndex({ id: 1 }, { unique: true });

  let done = 0;
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    const batch = await Promise.all(ids.slice(i, i + CONCURRENCY).map(buildSpecies));
    await pool.bulkWrite(
      batch.map((s) => ({ replaceOne: { filter: { id: s.id }, replacement: s, upsert: true } })),
    );
    done += batch.length;
    console.log(`${done}/${ids.length}`);
  }

  await client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import type {
  ActivityDoc,
  BattleDoc,
  OwnedPokemon,
  PrizeEntry,
  Tier,
} from "../../shared/types";

export type RankBy = "points" | "messages" | "emotes" | "wins" | "bst";

export interface Meta {
  goal: number;
  current: number;
  affiliate: boolean;
  milestones: { at: number; reward: string; reached: boolean }[];
}

export interface TeamPreview {
  name: string;
  sprite: string;
  tier: Tier;
  shiny: boolean;
}

export interface RankItem {
  login: string;
  displayName: string;
  value: number;
  /** Foto de perfil de Twitch, si se ha podido obtener. */
  avatar?: string;
  /** Faltan en respuestas guardadas en caché de antes de existir la vista previa. */
  team?: TeamPreview[];
}

export interface Battles {
  active: BattleDoc[];
  pending: BattleDoc[];
  recent: BattleDoc[];
}

export interface Profile {
  login: string;
  displayName: string;
  points: number;
  messages: number;
  emotes: number;
  wins: number;
  awardCount: number;
  team: OwnedPokemon[];
  /** Del más reciente al más antiguo. Faltan en respuestas anteriores al historial. */
  prizes?: PrizeEntry[];
  battles?: ProfileBattle[];
}

export interface ProfileBattle {
  at: number;
  opponent: string;
  won: boolean;
  score: string;
  rewarded: boolean;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} respondió ${res.status}`);
  return (await res.json()) as T;
}

export const getMeta = () => getJson<Meta>("/api/meta");
export const getActivity = async () =>
  (await getJson<{ items: ActivityDoc[] }>("/api/actividad")).items;
export const getBattles = () => getJson<Battles>("/api/combates");

export async function getRanking(by: RankBy): Promise<RankItem[]> {
  return (
    await getJson<{ items: RankItem[] }>(`/api/ranking?by=${by}&limit=100`)
  ).items;
}

export async function searchUsers(
  query: string,
): Promise<{ login: string; displayName: string }[]> {
  return (
    await getJson<{ items: { login: string; displayName: string }[] }>(
      `/api/buscar?q=${encodeURIComponent(query)}`,
    )
  ).items;
}

/** Devuelve null si el viewer no existe (404). */
export async function getProfile(login: string): Promise<Profile | null> {
  const res = await fetch(`/api/usuario?login=${encodeURIComponent(login)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`/api/usuario respondió ${res.status}`);
  return (await res.json()) as Profile;
}

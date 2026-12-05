export type PokemonType =
  | 'normal' | 'fire' | 'water' | 'electric' | 'grass' | 'ice'
  | 'fighting' | 'poison' | 'ground' | 'flying' | 'psychic' | 'bug'
  | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel' | 'fairy';

export type Tier = 'C' | 'B' | 'A' | 'S' | 'Z';

export interface PokemonSpecies {
  id: number;
  name: string;
  types: PokemonType[];
  bst: number;
  tier: Tier;
  isLegendary: boolean;
  sprite: string;
  shinySprite: string;
}

export interface OwnedPokemon {
  speciesId: number;
  name: string;
  types: PokemonType[];
  bst: number;
  tier: Tier;
  shiny: boolean;
  sprite: string;
  obtainedAt: number;
}

export interface UserDoc {
  twitchId: string;
  login: string;
  displayName: string;
  points: number;
  messages: number;
  emotes: number;
  wins: number;
  team: OwnedPokemon[];
  awardCount: number;
  lastScoredAt: number | null;
  followed: boolean;
  createdAt: number;
  /** Versión para escrituras condicionales: evita que una invocación pise a otra simultánea. */
  version?: number;
}

/** `resolving`: reto aceptado y reclamado por una invocación, que está calculando el resultado. */
export type BattleStatus = 'pending' | 'resolving' | 'finished' | 'expired';

export interface BattleDoc {
  challengerId: string;
  challengerLogin: string;
  opponentId: string;
  opponentLogin: string;
  status: BattleStatus;
  winnerId: string | null;
  duels: { a: string; b: string; winner: 'A' | 'B' }[];
  rewarded?: boolean;
  createdAt: number;
  finishedAt: number | null;
}

export interface MilestoneConfig {
  at: number;
  reward: string;
}

export interface ConfigDoc {
  affiliate: boolean;
  followerGoal: number;
  milestones: MilestoneConfig[];
  lastFollowers: number | null;
  lastFollowersAt?: number | null;
  botLogins: string[];
}

/**
 * Línea del chat en directo de la web: un mensaje o un follow, con los puntos que dio y los totales del usuario.
 * `gained` son los puntos de ese mensaje (0 si cayó dentro del cooldown); `emotes` los emotes que contaron.
 */
export interface ActivityDoc {
  kind: 'chat' | 'follow' | 'award';
  at: number;
  login: string;
  displayName: string;
  follower: boolean;
  totalPoints: number;
  gained: number;
  emotes: number;
  text?: string;
  /** Solo en `kind: 'award'`: el Pokémon que entró (o mejoró) y cómo. */
  award?: {
    name: string;
    tier: Tier;
    shiny: boolean;
    sprite: string;
    /** added = Pokémon nuevo, tier = mejora de tier, bst = mejora de BST (equipo Z), shiny = pasa a shiny */
    outcome: 'added' | 'tier' | 'bst' | 'shiny';
    gift: boolean;
    /** Nombre del Pokémon al que sustituye, si es una mejora. */
    from?: string;
  };
}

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
  /** Últimos premios de Pokémon, del más antiguo al más reciente (máximo 30). */
  prizes?: PrizeEntry[];
  /** Última vez que se respondió a su `!equipo` (para no inundar el chat). */
  lastTeamAt?: number;
  followed: boolean;
  createdAt: number;
  /** Versión para escrituras condicionales: evita que una invocación pise a otra simultánea. */
  version?: number;
}

/** `resolving`: reto aceptado y reclamado por una invocación, que está calculando el resultado. */
export type BattleStatus = 'pending' | 'resolving' | 'finished' | 'expired';

/** Un duelo del combate. Los campos opcionales faltan en combates antiguos (la web los dibuja solo con los nombres). */
export interface BattleDuel {
  a: string;
  b: string;
  winner: 'A' | 'B';
  aSprite?: string;
  bSprite?: string;
  aTier?: Tier;
  bTier?: Tier;
  /** Multiplicador de tipos con el que atacó cada lado (2 = supereficaz). */
  aMult?: number;
  bMult?: number;
  /** Vida que le queda al ganador, de 10 a 100 (el perdedor se queda a 0). */
  hp?: number;
}

export interface BattleDoc {
  challengerId: string;
  challengerLogin: string;
  opponentId: string;
  opponentLogin: string;
  status: BattleStatus;
  winnerId: string | null;
  duels: BattleDuel[];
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
  /** Si es true el streamer puntúa y puede combatir como un viewer más (por defecto no). */
  streamerPlays?: boolean;
}

/**
 * Línea del chat en directo de la web: un mensaje o un follow, con los puntos que dio y los totales del usuario.
 * `gained` son los puntos de ese mensaje (0 si cayó dentro del cooldown); `emotes` los emotes que contaron.
 */
/** Un premio de Pokémon en el historial del usuario (se guardan los últimos 30). */
export interface PrizeEntry {
  at: number;
  name: string;
  tier: Tier;
  shiny: boolean;
  sprite: string;
  /** added = Pokémon nuevo, tier = mejora de tier, bst = mejora de BST (equipo Z), shiny = pasa a shiny */
  outcome: 'added' | 'tier' | 'bst' | 'shiny';
  gift: boolean;
  /** Nombre del Pokémon al que sustituye, si es una mejora. */
  from?: string;
}

export interface ActivityDoc {
  kind: 'chat' | 'follow' | 'award' | 'battle';
  at: number;
  login: string;
  displayName: string;
  follower: boolean;
  totalPoints: number;
  gained: number;
  emotes: number;
  text?: string;
  /** Solo en `kind: 'battle'`: quién ganó a quién (en `login`/`displayName` va el ganador). */
  battle?: { winner: string; loser: string; score: string; rewarded: boolean };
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

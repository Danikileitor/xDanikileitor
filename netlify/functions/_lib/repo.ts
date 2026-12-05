import type { ActivityDoc, BattleDoc, ConfigDoc, PokemonSpecies, UserDoc } from '../../../shared/types';

/** Acceso a datos que necesitan los handlers. La implementación real está en mongoRepo.ts. */
export interface Repo {
  /** true la primera vez que se ve este id de evento; false si ya se procesó. */
  claimEvent(id: string): Promise<boolean>;
  /** Devuelve el id a "no visto" para que Twitch pueda reenviar un evento cuyo procesamiento falló. */
  releaseEvent(id: string): Promise<void>;
  getUserById(twitchId: string): Promise<UserDoc | null>;
  getUserByLogin(login: string): Promise<UserDoc | null>;
  /**
   * Escritura condicional: solo se guarda si nadie ha modificado al usuario desde que se leyó.
   * Devuelve false en caso de conflicto (quien llama debe releer y repetir). Al guardar, actualiza `user.version`.
   */
  saveUser(user: UserDoc): Promise<boolean>;
  /** Usuarios ordenados por id, a partir del siguiente a `afterId` (null = desde el principio). Para recorrerlos por lotes. */
  listUsers(afterId: string | null, limit: number): Promise<{ id: string; login: string; displayName: string }[]>;
  getPool(): Promise<PokemonSpecies[]>;
  getConfig(): Promise<ConfigDoc>;
  findOpenByChallenger(challengerId: string): Promise<BattleDoc | null>;
  findPendingForOpponent(opponentId: string, challengerId: string): Promise<BattleDoc | null>;
  insertBattle(battle: BattleDoc): Promise<void>;
  /** Pasa un reto de `pending` a `resolving` de forma atómica. Solo una invocación obtiene true. */
  claimBattle(battle: BattleDoc): Promise<boolean>;
  /** Actualiza el combate identificado por (challengerId, createdAt). */
  saveBattle(battle: BattleDoc): Promise<void>;
  /** finishedAt del último combate con recompensa entre el par (en cualquier orden). */
  /** Añade una línea al chat en directo de la web. */
  recordActivity(entry: ActivityDoc): Promise<void>;
  lastWinForPair(userA: string, userB: string): Promise<number | null>;
}

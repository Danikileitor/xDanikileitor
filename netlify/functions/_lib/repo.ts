import type { BattleDoc, ConfigDoc, PokemonSpecies, UserDoc } from '../../../shared/types';

/** Acceso a datos que necesitan los handlers. La implementación real está en mongoRepo.ts. */
export interface Repo {
  /** true la primera vez que se ve este id de evento; false si ya se procesó. */
  claimEvent(id: string): Promise<boolean>;
  getUserById(twitchId: string): Promise<UserDoc | null>;
  getUserByLogin(login: string): Promise<UserDoc | null>;
  saveUser(user: UserDoc): Promise<void>;
  getPool(): Promise<PokemonSpecies[]>;
  getConfig(): Promise<ConfigDoc>;
  findOpenByChallenger(challengerId: string): Promise<BattleDoc | null>;
  findPendingForOpponent(opponentId: string, challengerId: string): Promise<BattleDoc | null>;
  insertBattle(battle: BattleDoc): Promise<void>;
  /** Actualiza el combate identificado por (challengerId, createdAt). */
  saveBattle(battle: BattleDoc): Promise<void>;
  /** finishedAt del último combate con recompensa entre el par (en cualquier orden). */
  lastWinForPair(userA: string, userB: string): Promise<number | null>;
}

import { MILESTONES } from '../../../shared/constants';
import type { ConfigDoc } from '../../../shared/types';

// Recompensas PLACEHOLDER: el streamer las cambiará en la colección `config`.
const PLACEHOLDER_REWARDS = [
  '+50 puntos para todos los participantes',
  'Sorteo de 1 Pokémon extra en el chat',
  '+100 puntos para todos los participantes',
  'Doble de puntos durante una hora de directo',
  'Pokémon de tier A garantizado para quien participe',
  'Combate especial contra el streamer',
  'Pokémon de tier Z (legendario) para todos',
];

/** Añade el login de la cuenta bot a la lista de cuentas que no puntúan (sin duplicados, en minúsculas). */
export function addBotLogin(current: string[], login: string): string[] {
  const normalized = login.toLowerCase();
  return current.includes(normalized) ? [...current] : [...current, normalized];
}

/** Quita un login de la lista de cuentas que no puntúan (sin importar mayúsculas). */
export function removeBotLogin(current: string[], login: string): string[] {
  const normalized = login.toLowerCase();
  return current.filter((l) => l !== normalized);
}

const LOGIN = /^[a-z0-9_]{1,25}$/;

/** Login de Twitch listo para usar (sin @, en minúsculas), o null si no es válido. */
export function normalizeLogin(raw: string): string | null {
  const login = raw.trim().replace(/^@/, '').toLowerCase();
  return LOGIN.test(login) ? login : null;
}

export function defaultConfig(): ConfigDoc {
  return {
    affiliate: false,
    followerGoal: 100,
    milestones: MILESTONES.map((at, i) => ({
      at,
      reward: PLACEHOLDER_REWARDS[i],
    })),
    lastFollowers: null,
    botLogins: ['nightbot', 'streamelements', 'streamlabs', 'moobot'],
  };
}

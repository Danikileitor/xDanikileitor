import type { Repo } from './repo';

/**
 * Devuelve la función que escribe en el chat.
 * Por ahora solo registra el mensaje en el log; la Tarea 8 la sustituye por el envío real vía Helix.
 */
export function createSay(_repo: Repo): (text: string) => Promise<void> {
  return async (text) => {
    console.log('[bot]', text);
  };
}

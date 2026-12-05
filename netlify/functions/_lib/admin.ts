const MIN_SECRET_LENGTH = 16;

/** Una clave de administrador es débil si falta, es corta o es un solo carácter repetido. */
export function secretIsWeak(secret: string | null | undefined): boolean {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return true;
  return new Set(secret).size < 5;
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Db } from 'mongodb';

export type Role = 'broadcaster' | 'bot';

export interface TokenData {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
  userId: string;
  login: string;
}

/** Almacén de tokens por rol. La implementación real guarda cifrado en Mongo (mongoTokenStore). */
export interface TokenStore {
  get(role: Role): Promise<TokenData | null>;
  put(role: Role, token: TokenData): Promise<void>;
}

const REFRESH_MARGIN_MS = 60_000;

const keyFrom = (secret: string) => createHash('sha256').update(secret).digest();

/** AES-256-GCM. Formato: base64(iv(12) | tag(16) | ciphertext). */
export function encrypt(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

export function decrypt(payload: string, secret: string): string {
  const raw = Buffer.from(payload, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}

export async function getSenderToken(
  store: TokenStore,
  deps: { now: number; refresh: (token: TokenData) => Promise<TokenData> },
): Promise<{ role: Role; accessToken: string; userId: string }> {
  let role: Role = 'bot';
  let token = await store.get('bot');
  if (!token) {
    role = 'broadcaster';
    token = await store.get('broadcaster');
  }
  if (!token) throw new Error('No hay ninguna cuenta autorizada: autoriza al streamer en /api/twitch-auth?role=broadcaster');

  if (token.expiresAt - deps.now < REFRESH_MARGIN_MS) {
    token = await deps.refresh(token);
    await store.put(role, token);
  }
  return { role, accessToken: token.accessToken, userId: token.userId };
}

/** Guarda los tokens cifrados en la colección `tokens` (un documento por rol). */
export function createMongoTokenStore(db: Db, secret: string): TokenStore {
  const col = db.collection<{ _id: Role; payload: string; updatedAt: number }>('tokens');
  return {
    async get(role) {
      const doc = await col.findOne({ _id: role });
      return doc ? (JSON.parse(decrypt(doc.payload, secret)) as TokenData) : null;
    },
    async put(role, token) {
      await col.replaceOne(
        { _id: role },
        { payload: encrypt(JSON.stringify(token), secret), updatedAt: Date.now() },
        { upsert: true },
      );
    },
  };
}

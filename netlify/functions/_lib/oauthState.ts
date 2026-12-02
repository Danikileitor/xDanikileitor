import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Role } from './tokens';

const STATE_TTL_MS = 10 * 60_000;

const sign = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('hex');

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** `state` firmado: solo los flujos iniciados por el administrador pueden completarse en el callback. */
export function createState(role: Role, secret: string, now: number): string {
  const body = `${role}.${now}.${randomBytes(8).toString('hex')}`;
  return `${body}.${sign(body, secret)}`;
}

export function verifyState(state: string, secret: string, now: number): { ok: true; role: Role } | { ok: false } {
  const parts = state.split('.');
  if (parts.length !== 4) return { ok: false };
  const [role, issuedAt, nonce, signature] = parts;
  if (role !== 'broadcaster' && role !== 'bot') return { ok: false };
  if (!safeEqual(signature, sign(`${role}.${issuedAt}.${nonce}`, secret))) return { ok: false };
  const age = now - Number(issuedAt);
  if (!Number.isFinite(age) || age < 0 || age > STATE_TTL_MS) return { ok: false };
  return { ok: true, role };
}

export function isAdmin(candidate: string | null | undefined, secret: string | null | undefined): boolean {
  if (!secret || !candidate) return false;
  return safeEqual(candidate, secret);
}

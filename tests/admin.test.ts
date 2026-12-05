import { describe, expect, it } from 'vitest';
import { secretIsWeak } from '../netlify/functions/_lib/admin';

describe('secretIsWeak', () => {
  it('flags short secrets', () => {
    expect(secretIsWeak('corta')).toBe(true);
    expect(secretIsWeak('a'.repeat(15))).toBe(true);
  });

  it('flags a missing secret', () => {
    expect(secretIsWeak(undefined)).toBe(true);
    expect(secretIsWeak('')).toBe(true);
  });

  it('accepts a long secret', () => {
    expect(secretIsWeak('x7Qm2-Lp9Vt4-Rk8Zc1-Wd5N')).toBe(false);
  });

  it('flags a long secret made of one repeated character', () => {
    expect(secretIsWeak('a'.repeat(40))).toBe(true);
  });
});

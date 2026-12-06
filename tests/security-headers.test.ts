import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const toml = readFileSync('netlify.toml', 'utf8');
const csp = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1] ?? '';
const directive = (name: string) =>
  csp
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `)) ?? '';

describe('Content-Security-Policy', () => {
  it('allows the fonts the build inlines as data: URIs', () => {
    expect(directive('font-src')).toMatch(/'self'/);
    expect(directive('font-src')).toMatch(/data:/);
  });

  it('allows Twitch avatars and Pokémon sprites', () => {
    expect(directive('img-src')).toContain('https://static-cdn.jtvnw.net');
    expect(directive('img-src')).toContain('https://raw.githubusercontent.com');
  });

  it('still blocks everything else by default', () => {
    expect(directive('default-src')).toBe("default-src 'self'");
  });
});

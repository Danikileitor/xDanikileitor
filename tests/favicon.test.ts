import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEME_COLORS } from '../src/lib/theme';

const root = resolve(__dirname, '..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const inPublic = (url: string) => existsSync(resolve(root, 'public', url.replace(/^\//, '').split('?')[0]));

// Color de fondo del tema noche: el primer bloque :root de styles.css.
const darkCanvas = /:root\s*\{[^}]*--canvas:\s*(#[0-9a-f]{6})/i.exec(read('src/styles.css'))![1].toLowerCase();

describe('favicon and manifest', () => {
  const html = read('index.html');
  const manifest = JSON.parse(read('public/site.webmanifest'));

  it('links every icon from the page and the files exist', () => {
    for (const rel of ['icon', 'shortcut icon', 'apple-touch-icon', 'manifest']) {
      const tag = new RegExp(`<link[^>]*rel="${rel}"[^>]*href="([^"]+)"`).exec(html);
      expect(tag, `falta <link rel="${rel}">`).toBeTruthy();
      expect(inPublic(tag![1]), `no existe public${tag![1]}`).toBe(true);
    }
  });

  it('declares the manifest icons and they exist', () => {
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) expect(inPublic(icon.src), icon.src).toBe(true);
    expect(manifest.name).toBe('xDanikileitor');
  });

  it('uses the dark blue background of the night theme for the manifest and the browser bar', () => {
    expect(manifest.background_color.toLowerCase()).toBe(darkCanvas);
    expect(manifest.theme_color.toLowerCase()).toBe(darkCanvas);
    expect(/<meta name="theme-color" content="(#[0-9a-f]{6})"/i.exec(html)![1].toLowerCase()).toBe(darkCanvas);
    expect(THEME_COLORS.dark.toLowerCase()).toBe(darkCanvas);
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from '../src/components/Layout';
import { applyTheme, getStoredTheme } from '../src/lib/theme';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('getStoredTheme', () => {
  it('defaults to the night theme when nothing is stored', () => {
    expect(getStoredTheme()).toBe('dark');
  });

  it('returns the stored light theme', () => {
    localStorage.setItem('theme', 'light');
    expect(getStoredTheme()).toBe('light');
  });

  it('falls back to night for an unknown stored value', () => {
    localStorage.setItem('theme', 'purple');
    expect(getStoredTheme()).toBe('dark');
  });

  it('falls back to night when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getStoredTheme()).toBe('dark');
  });
});

describe('applyTheme', () => {
  it('sets the theme on the page and remembers it', () => {
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('still applies the theme when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});

describe('theme button', () => {
  function renderLayout() {
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<p>inicio</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it('offers the light mode while the night mode is on, and switches', () => {
    applyTheme('dark');
    renderLayout();
    fireEvent.click(screen.getByRole('button', { name: 'Modo claro' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('button', { name: 'Modo noche' })).toBeTruthy();
  });

  it('switches back to night', () => {
    applyTheme('light');
    renderLayout();
    fireEvent.click(screen.getByRole('button', { name: 'Modo noche' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('starts in night mode when the page has no theme yet', () => {
    renderLayout();
    expect(screen.getByRole('button', { name: 'Modo claro' })).toBeTruthy();
  });
});

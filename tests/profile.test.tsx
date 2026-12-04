// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Profile } from '../src/pages/Profile';
import { Search } from '../src/pages/Search';

const mons = [540, 570, 555, 600, 590].map((bst, i) => ({
  speciesId: i + 1,
  name: `mon-${i + 1}`,
  types: ['fire'] as ['fire'],
  bst,
  tier: 'S' as const,
  shiny: false,
  sprite: `s${i}.png`,
  obtainedAt: i,
}));

vi.mock('../src/lib/api', () => ({
  getMeta: vi.fn(async () => ({ goal: 100, current: 1, affiliate: false, milestones: [] })),
  searchUsers: vi.fn(async () => []),
  getProfile: vi.fn(async () => ({
    login: 'ana',
    displayName: 'Ana',
    points: 7247,
    messages: 27,
    emotes: 3,
    wins: 2,
    awardCount: 14,
    team: mons,
  })),
}));

afterEach(cleanup);

const renderProfile = () =>
  render(
    <MemoryRouter initialEntries={['/usuario/ana']}>
      <Routes>
        <Route path="/usuario/:login" element={<Profile />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Profile', () => {
  it('shows the stats as cards, including the Pokémon rolls', async () => {
    renderProfile();
    await screen.findByRole('heading', { name: 'Ana' });
    for (const [label, value] of [
      ['Mensajes enviados', '27'],
      ['Emotes enviados', '3'],
      ['Victorias', '2'],
      ['Tiradas Pokémon', '14'],
    ]) {
      const card = screen.getByText(label).closest('div')!;
      expect(within(card).getByText(value)).toBeTruthy();
    }
    expect(screen.getByText('7247 PTS')).toBeTruthy();
  });

  it('shows a progress bar to the next Pokémon with the points still missing', async () => {
    renderProfile();
    const bar = await screen.findByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('247');
    expect(bar.getAttribute('aria-valuemax')).toBe('500');
    expect(screen.getByText('Faltan 253 puntos')).toBeTruthy();
  });

  it('lays the team out as six slots and has no box', async () => {
    renderProfile();
    await screen.findByRole('heading', { name: 'Ana' });
    expect(screen.getByText('Equipo Pokémon (5 / 6)')).toBeTruthy();
    expect(screen.getAllByText('Hueco libre')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Caja' })).toBeNull();
  });

  it('shows the total BST of the team', async () => {
    renderProfile();
    expect(await screen.findByText('BST total del equipo: 2855')).toBeTruthy();
  });

  it('keeps the points guide beside the profile', async () => {
    renderProfile();
    expect(await screen.findByRole('heading', { name: 'Cómo se ganan puntos' })).toBeTruthy();
  });
});

describe('Search page copy', () => {
  it('no longer mentions a box', () => {
    render(
      <MemoryRouter>
        <Search />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/caja/i)).toBeNull();
  });
});

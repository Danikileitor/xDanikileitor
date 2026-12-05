// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EconomyGuide } from '../src/components/EconomyGuide';
import { GoalBar, routeProgress } from '../src/components/GoalBar';
import { PokemonCard } from '../src/components/PokemonCard';
import { SocialLinks } from '../src/components/SocialLinks';
import { usePolling } from '../src/lib/usePolling';
import type { OwnedPokemon } from '../shared/types';

vi.mock('../src/lib/api', () => ({
  getProfile: vi.fn(async () => null),
  getBattles: vi.fn(async () => ({ active: [], pending: [], recent: [] })),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const milestones = [5, 15, 25, 40, 55, 75, 100].map((at) => ({ at, reward: `premio ${at}`, reached: false }));

describe('GoalBar', () => {
  it('shows the current and goal numbers', () => {
    render(<GoalBar current={15} goal={100} milestones={milestones.map((m) => ({ ...m, reached: m.at <= 15 }))} />);
    expect(screen.getByText('15 / 100')).toBeTruthy();
  });

  it('does not announce the next reward while the goal is open', () => {
    render(<GoalBar current={15} goal={100} milestones={milestones.map((m) => ({ ...m, reached: m.at <= 15 }))} />);
    expect(screen.queryByText(/Siguiente recompensa/)).toBeNull();
  });

  it('still lists every milestone with its reward', () => {
    render(<GoalBar current={15} goal={100} milestones={milestones.map((m) => ({ ...m, reached: m.at <= 15 }))} />);
    for (const at of [5, 15, 25, 40, 55, 75, 100]) {
      expect(screen.getByText(`premio ${at}`)).toBeTruthy();
    }
  });

  it('announces the goal as completed', () => {
    render(<GoalBar current={100} goal={100} milestones={milestones.map((m) => ({ ...m, reached: true }))} />);
    expect(screen.getByText(/Meta completada/)).toBeTruthy();
  });
});

describe('routeProgress', () => {
  const stops = [5, 15, 25, 40, 55, 75, 100];

  it('is 0 with no followers and 100 at the goal', () => {
    expect(routeProgress(0, stops)).toBe(0);
    expect(routeProgress(100, stops)).toBe(100);
    expect(routeProgress(250, stops)).toBe(100);
  });

  it('sits exactly on a stop when a milestone is reached', () => {
    expect(routeProgress(5, stops)).toBeCloseTo(100 / 7, 5);
    expect(routeProgress(15, stops)).toBeCloseTo(200 / 7, 5);
  });

  it('interpolates between stops', () => {
    // 10 está a mitad de camino entre 5 y 15: entre la parada 1 y la 2
    expect(routeProgress(10, stops)).toBeCloseTo(150 / 7, 5);
  });
});

describe('EconomyGuide', () => {
  it('hides bits and subs while the channel is not affiliate', () => {
    render(<EconomyGuide affiliate={false} />);
    expect(screen.queryByText(/bits/i)).toBeNull();
    expect(screen.queryByText(/resub/i)).toBeNull();
    expect(screen.getByText(/Follow/)).toBeTruthy();
  });

  it('shows bits and subs once affiliate', () => {
    render(<EconomyGuide affiliate />);
    expect(screen.getAllByText(/Bits/)).toHaveLength(3);
    expect(screen.getByText(/resub/i)).toBeTruthy();
  });
});

describe('SocialLinks', () => {
  it('links to the channel networks and the Linktree', () => {
    render(<SocialLinks />);
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    for (const href of [
      'https://youtube.com/@Danikileitor',
      'https://github.com/Danikileitor',
      'https://x.com/Danikileitor',
      'https://instagram.com/Danikileitor',
      'https://linktr.ee/Danikileitor',
    ]) {
      expect(hrefs).toContain(href);
    }
  });

  it('opens external links safely', () => {
    render(<SocialLinks />);
    for (const a of screen.getAllByRole('link')) {
      expect(a.getAttribute('rel')).toContain('noopener');
    }
  });
});

describe('PokemonCard', () => {
  const pokemon: OwnedPokemon = {
    speciesId: 25,
    name: 'pikachu',
    types: ['electric'],
    bst: 320,
    tier: 'C',
    shiny: false,
    sprite: 'p.png',
    obtainedAt: 1,
  };

  it('shows the shiny badge only for shiny pokemon', () => {
    const { rerender } = render(<PokemonCard pokemon={pokemon} />);
    expect(screen.queryByText('Shiny')).toBeNull();
    rerender(<PokemonCard pokemon={{ ...pokemon, shiny: true }} />);
    expect(screen.getByText('Shiny')).toBeTruthy();
  });

  it('orders the card as tier, sprite, name, type badges in Spanish, then BST', () => {
    const { container } = render(
      <PokemonCard pokemon={{ ...pokemon, name: 'flutter-mane', types: ['ghost', 'fairy'], bst: 570, tier: 'S' }} />,
    );
    const card = container.querySelector('.slot')!;
    const order = Array.from(card.children).map((el) => el.className.split(' ')[0]);
    expect(order).toEqual(['slot__tier', 'slot__sprite', 'slot__name', 'slot__types', 'slot__bst']);
    expect(card.querySelector('.slot__tier')?.textContent).toBe('Tier S');
    expect(card.querySelector('.slot__name')?.textContent).toBe('flutter mane');
    const badges = Array.from(card.querySelectorAll('.slot__types .type-badge')).map((b) => b.textContent);
    expect(badges).toEqual(['Fantasma', 'Hada']);
    expect(card.querySelector('.slot__bst')?.textContent).toBe('BST 570');
  });

  it('tags the card with its main type and every badge with its own type, so they can be coloured', () => {
    const { container } = render(<PokemonCard pokemon={{ ...pokemon, types: ['ghost', 'fairy'], tier: 'A' }} />);
    expect(container.querySelector('.slot')?.getAttribute('data-type')).toBe('ghost');
    const badges = Array.from(container.querySelectorAll('.type-badge')).map((b) => b.getAttribute('data-type'));
    expect(badges).toEqual(['ghost', 'fairy']);
    expect(container.querySelector('.slot')?.getAttribute('data-tier')).toBe('A');
  });

  it('names every type in Spanish', async () => {
    const { TYPE_NAMES_ES } = await import('../src/lib/typeNames');
    expect(Object.keys(TYPE_NAMES_ES)).toHaveLength(18);
    expect(TYPE_NAMES_ES.electric).toBe('Eléctrico');
    expect(TYPE_NAMES_ES.psychic).toBe('Psíquico');
  });
});

describe('usePolling', () => {
  it('calls the fetcher again after the interval and exposes the data', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockResolvedValueOnce('uno').mockResolvedValueOnce('dos');
    const { result } = renderHook(() => usePolling(fetcher, 1000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current.data).toBe('uno');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current.data).toBe('dos');
  });

  it('exposes the error and keeps polling', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('caído')).mockResolvedValueOnce('ok');
    const { result } = renderHook(() => usePolling(fetcher, 1000));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.error?.message).toBe('caído');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.data).toBe('ok');
    expect(result.current.error).toBeNull();
  });

  it('stops polling on unmount', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockResolvedValue('x');
    const { unmount } = renderHook(() => usePolling(fetcher, 1000));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    unmount();
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('pages (empty states)', () => {
  it('tells the visitor what to do when there are no battles', async () => {
    const { Battles } = await import('../src/pages/Battles');
    render(
      <MemoryRouter>
        <Battles />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/No hay retos abiertos/)).toBeTruthy();
  });

  it('shows a clear message for an unknown viewer instead of crashing', async () => {
    const { Profile } = await import('../src/pages/Profile');
    render(
      <MemoryRouter initialEntries={['/usuario/fantasma']}>
        <Routes>
          <Route path="/usuario/:login" element={<Profile />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/No hay ningún viewer/)).toBeTruthy();
  });
});

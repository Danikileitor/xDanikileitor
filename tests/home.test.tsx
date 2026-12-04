// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { SocialLinks } from '../src/components/SocialLinks';

vi.mock('../src/lib/api', () => ({
  getMeta: vi.fn(async () => ({
    goal: 100,
    current: 27,
    affiliate: false,
    milestones: [5, 15, 25, 40, 55, 75, 100].map((at) => ({ at, reward: `premio ${at}`, reached: at <= 27 })),
  })),
  getBattles: vi.fn(async () => ({ active: [], pending: [], recent: [] })),
  getRanking: vi.fn(async () => []),
  searchUsers: vi.fn(async () => []),
  getProfile: vi.fn(async () => null),
  getActivity: vi.fn(async () => []),
}));

afterEach(cleanup);

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const streamFrame = () => screen.queryByTitle('Directo de xDanikileitor') as HTMLIFrameElement | null;
const modeOf = (frame: HTMLElement) => frame.closest('[data-mode]')?.getAttribute('data-mode');

describe('SocialLinks', () => {
  it('shows an icon next to every network and keeps the accessible name', () => {
    render(<SocialLinks />);
    for (const name of ['Twitch', 'YouTube', 'X / Twitter', 'Instagram', 'GitHub', 'Todos mis enlaces']) {
      const link = screen.getByRole('link', { name });
      expect(link.querySelector('svg path')).toBeTruthy();
      expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    }
  });
});

describe('Home layout', () => {
  it('puts title, goal, stream and chat in a four-panel board, in that reading order', () => {
    renderApp('/');
    const board = screen.getByTestId('board');
    const panels = within(board).getAllByRole('region');
    expect(panels.map((p) => within(p).getAllByRole('heading')[0].textContent)).toEqual([
      'xDanikileitor',
      'Meta de followers',
      'Directo en Twitch',
      'Chat en tiempo real',
    ]);
  });

  it('titles the page with just the channel name', () => {
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('xDanikileitor');
  });

  it('keeps the social links inside the title panel', () => {
    renderApp('/');
    const hero = within(screen.getByTestId('board')).getAllByRole('region')[0];
    expect(within(hero).getByRole('link', { name: 'X / Twitter' })).toBeTruthy();
    expect(within(hero).getByRole('link', { name: 'Ver ranking global' })).toBeTruthy();
  });

  it('shows neither the battles nor the points guide on the home page', () => {
    renderApp('/');
    expect(screen.queryByRole('heading', { name: 'Zona de combate' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cómo se ganan puntos' })).toBeNull();
  });

  it('shows the live chat history instead of the Twitch embed, with a link to chat on Twitch', async () => {
    renderApp('/');
    expect(screen.queryByTitle('Chat de Twitch')).toBeNull();
    expect(await screen.findByText(/Aún no hay mensajes/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Escribir en Twitch' }) as HTMLAnchorElement;
    expect(link.href).toBe('https://www.twitch.tv/popout/xdanikileitor/chat?popout=');
  });
});

describe('chat popup', () => {
  it('opens the Twitch chat in a popup window, not in a new tab', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    renderApp('/');
    fireEvent.click(await screen.findByRole('link', { name: 'Escribir en Twitch' }));
    expect(open).toHaveBeenCalledTimes(1);
    const [url, , features] = open.mock.calls[0];
    expect(url).toBe('https://www.twitch.tv/popout/xdanikileitor/chat?popout=');
    expect(features).toMatch(/popup/);
    expect(features).toMatch(/width=\d+/);
    expect(features).toMatch(/height=\d+/);
    open.mockRestore();
  });

  it('falls back to the normal link when the browser blocks the popup', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    renderApp('/');
    const link = await screen.findByRole('link', { name: 'Escribir en Twitch' });
    const notPrevented = fireEvent.click(link);
    expect(notPrevented).toBe(true); // sin preventDefault: el enlace abre su pestaña
    open.mockRestore();
  });
});

describe('points guide', () => {
  it('lives on the search page', async () => {
    renderApp('/buscar');
    expect(await screen.findByRole('heading', { name: 'Cómo se ganan puntos' })).toBeTruthy();
    expect(await screen.findByText('Mensaje en el chat')).toBeTruthy();
  });

  it('tells followers about the free Pokémon', async () => {
    renderApp('/buscar');
    expect(await screen.findByText(/regalo/i)).toBeTruthy();
  });
});

describe('page width', () => {
  it('uses the wide frame on the home page only', () => {
    renderApp('/');
    expect(screen.getByTestId('frame').className).toContain('frame--wide');
    fireEvent.click(screen.getByRole('link', { name: 'Rankings' }));
    expect(screen.getByTestId('frame').className).not.toContain('frame--wide');
  });
});

describe('persistent stream', () => {
  it('shows the stream big on the home page', () => {
    renderApp('/');
    const frame = streamFrame()!;
    expect(frame.src).toContain('https://player.twitch.tv/');
    expect(frame.src).toContain('channel=xdanikileitor');
    expect(frame.src).toContain('parent=localhost');
    expect(frame.src).toContain('muted=true');
    expect(modeOf(frame)).toBe('home');
  });

  it('shrinks to the corner on other pages', () => {
    renderApp('/rankings');
    expect(modeOf(streamFrame()!)).toBe('mini');
  });

  it('keeps the very same player when moving between pages', () => {
    renderApp('/');
    const before = streamFrame()!;
    fireEvent.click(screen.getByRole('link', { name: 'Rankings' }));
    const after = streamFrame()!;
    expect(after).toBe(before);
    expect(modeOf(after)).toBe('mini');
    fireEvent.click(screen.getByRole('link', { name: 'Inicio' }));
    expect(streamFrame()).toBe(before);
    expect(modeOf(before)).toBe('home');
  });

  it('can be closed from the corner, and comes back on the home page', () => {
    renderApp('/rankings');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar el directo' }));
    expect(streamFrame()).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Inicio' }));
    expect(streamFrame()).not.toBeNull();
  });

  it('has no close button while it is big on the home page', () => {
    renderApp('/');
    expect(screen.queryByRole('button', { name: 'Cerrar el directo' })).toBeNull();
  });
});

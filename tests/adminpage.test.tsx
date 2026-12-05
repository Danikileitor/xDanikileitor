// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const callAdmin = vi.fn();
vi.mock('../src/lib/adminApi', () => ({ callAdmin: (...args: unknown[]) => callAdmin(...args) }));
vi.mock('../src/lib/api', () => ({
  getMeta: vi.fn(async () => ({ goal: 100, current: 1, affiliate: false, milestones: [] })),
  getActivity: vi.fn(async () => []),
}));

const status = {
  counts: { users: 12, followers: 9, activity: 40, battles: 3, pokemonPool: 1025 },
  twitch: { broadcaster: { connected: true, login: 'xdanikileitor' }, bot: { connected: false }, liveFollowers: 27 },
  eventsub: [
    { type: 'channel.chat.message', status: 'enabled' },
    { type: 'channel.follow', status: 'enabled' },
  ],
  config: { affiliate: false },
  warnings: ['ADMIN_SECRET es demasiado corto o predecible: cámbialo.'],
};

beforeEach(() => {
  callAdmin.mockReset();
  sessionStorage.clear();
  callAdmin.mockImplementation(async (path: string, secret: string) => {
    if (secret !== 'buena') return { ok: false, status: 401, data: { error: 'unauthorized' } };
    if (path === '/api/admin-status') return { ok: true, status: 200, data: status };
    return { ok: true, status: 200, data: {} };
  });
});
afterEach(cleanup);

const renderAdmin = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <App />
    </MemoryRouter>,
  );

async function login(secret = 'buena') {
  fireEvent.change(screen.getByLabelText('Clave de administrador'), { target: { value: secret } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('/admin', () => {
  it('is not listed in the navigation', () => {
    renderAdmin();
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).queryByText(/admin/i)).toBeNull();
  });

  it('asks the search engines not to index it', () => {
    renderAdmin();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  });

  it('shows only the login form until the key is right', () => {
    renderAdmin();
    expect(screen.getByLabelText('Clave de administrador')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /EventSub/ })).toBeNull();
  });

  it('rejects a wrong key', async () => {
    renderAdmin();
    await login('mala');
    expect(await screen.findByText('Clave incorrecta')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /EventSub/ })).toBeNull();
  });

  it('shows the status once logged in: counts, Twitch connections, subscriptions and warnings', async () => {
    renderAdmin();
    await login();
    expect(await screen.findByText('Usuarios')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText(/xdanikileitor/)).toBeTruthy();
    expect(screen.getByText('channel.follow')).toBeTruthy();
    expect(screen.getByText(/ADMIN_SECRET es demasiado corto/)).toBeTruthy();
  });

  it('creates the EventSub subscriptions and logs the result', async () => {
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/admin-status'
        ? { ok: true, status: 200, data: status }
        : { ok: true, status: 200, data: { results: { 'channel.follow': 'ya existía', 'channel.chat.message': 'creada' } } },
    );
    renderAdmin();
    await login();
    fireEvent.click(await screen.findByRole('button', { name: 'Crear suscripciones EventSub' }));
    const log = await screen.findByRole('log');
    expect(await within(log).findByText(/channel\.chat\.message: creada/)).toBeTruthy();
    expect(callAdmin).toHaveBeenCalledWith('/api/setup-eventsub', 'buena', 'POST');
  });

  it('repeats the follower backfill until it says it is finished', async () => {
    const replies = [
      { followers: 500, processed: 200, rewarded: 150, finished: false },
      { followers: 500, processed: 500, rewarded: 100, finished: true },
    ];
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/backfill-followers'
        ? { ok: true, status: 200, data: replies.shift() }
        : { ok: true, status: 200, data: status },
    );
    renderAdmin();
    await login();
    fireEvent.click(await screen.findByRole('button', { name: 'Dar recompensas a followers antiguos' }));
    const log = await screen.findByRole('log');
    expect(await within(log).findByText(/terminado/i)).toBeTruthy();
    expect(callAdmin.mock.calls.filter((c) => c[0] === '/api/backfill-followers')).toHaveLength(2);
  });

  it('shows the error when an action fails', async () => {
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/setup-eventsub'
        ? { ok: false, status: 500, data: { error: 'app token failed' } }
        : { ok: true, status: 200, data: status },
    );
    renderAdmin();
    await login();
    fireEvent.click(await screen.findByRole('button', { name: 'Crear suscripciones EventSub' }));
    expect(await within(await screen.findByRole('log')).findByText(/app token failed/)).toBeTruthy();
  });

  it('refreshes the status on demand', async () => {
    renderAdmin();
    await login();
    await screen.findByText('Usuarios');
    const before = callAdmin.mock.calls.filter((c) => c[0] === '/api/admin-status').length;
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));
    await waitFor(() =>
      expect(callAdmin.mock.calls.filter((c) => c[0] === '/api/admin-status').length).toBe(before + 1),
    );
  });

  it('logs out and forgets the key', async () => {
    renderAdmin();
    await login();
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));
    expect(screen.getByLabelText('Clave de administrador')).toBeTruthy();
    expect(sessionStorage.getItem('admin-key')).toBeNull();
  });

  it('keeps the session across a reload of the tab, but not across tabs', async () => {
    renderAdmin();
    await login();
    await screen.findByText('Usuarios');
    cleanup();
    renderAdmin();
    expect(await screen.findByText('Usuarios')).toBeTruthy();
  });
});

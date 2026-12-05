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

describe('/admin: gift Pokémon', () => {
  const giftCalls = () => callAdmin.mock.calls.filter((c) => c[0] === '/api/admin-gift');
  const open = async () => {
    renderAdmin();
    await login();
    await screen.findByText('Usuarios');
  };
  const reply = (data: unknown, ok = true) => async (path: string) =>
    path === '/api/admin-status' ? { ok: true, status: 200, data: status } : { ok, status: ok ? 200 : 500, data };

  it('gifts a Pokémon to one or several users, cleaning up the names', async () => {
    callAdmin.mockImplementation(reply({ processed: 3, gifted: 3, finished: true, notFound: [], remaining: [] }));
    await open();
    fireEvent.change(screen.getByLabelText('Usuarios (separados por comas o espacios)'), {
      target: { value: '@Ana, bea  CY, ana' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    await waitFor(() => expect(giftCalls()).toHaveLength(1));
    expect(giftCalls()[0]).toEqual([
      '/api/admin-gift',
      'buena',
      'POST',
      { mode: 'users', logins: ['ana', 'bea', 'cy'], count: 1, tier: 'C', announce: true },
    ]);
    expect(await within(screen.getByRole('log')).findByText(/3 usuarios/)).toBeTruthy();
  });

  it('sends the chosen tier, quantity and chat announcement setting', async () => {
    callAdmin.mockImplementation(reply({ processed: 1, gifted: 2, finished: true, notFound: [], remaining: [] }));
    await open();
    fireEvent.change(screen.getByLabelText('Usuarios (separados por comas o espacios)'), { target: { value: 'ana' } });
    fireEvent.change(screen.getByLabelText('Tier del regalo'), { target: { value: 'S' } });
    fireEvent.change(screen.getByLabelText('Cantidad por usuario'), { target: { value: '2' } });
    fireEvent.click(screen.getByLabelText('Avisar en el chat'));
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    await waitFor(() => expect(giftCalls()).toHaveLength(1));
    expect(giftCalls()[0][3]).toMatchObject({ count: 2, tier: 'S', announce: false });
  });

  it('lists the users that were not found', async () => {
    callAdmin.mockImplementation(reply({ processed: 1, gifted: 1, finished: true, notFound: ['fantasma'], remaining: [] }));
    await open();
    fireEvent.change(screen.getByLabelText('Usuarios (separados por comas o espacios)'), { target: { value: 'ana fantasma' } });
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    expect(await within(await screen.findByRole('log')).findByText(/No encontrados: fantasma/)).toBeTruthy();
  });

  it('asks for at least one user instead of calling the server', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    expect(await screen.findByText('Indica al menos un usuario')).toBeTruthy();
    expect(giftCalls()).toHaveLength(0);
  });

  it('gifts everybody in batches until the server says it is finished, after a confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const replies = [
      { processed: 200, gifted: 200, finished: false, nextAfter: 'id-200' },
      { processed: 40, gifted: 40, finished: true },
    ];
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/admin-gift' ? { ok: true, status: 200, data: replies.shift() } : { ok: true, status: 200, data: status },
    );
    await open();
    fireEvent.click(screen.getByLabelText('Todos los usuarios'));
    expect(screen.queryByLabelText('Usuarios (separados por comas o espacios)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    await waitFor(() => expect(giftCalls()).toHaveLength(2));
    expect(giftCalls()[0][3]).toMatchObject({ mode: 'all' });
    expect(giftCalls()[0][3].after).toBeUndefined();
    expect(giftCalls()[1][3]).toMatchObject({ mode: 'all', after: 'id-200' });
    expect(await within(screen.getByRole('log')).findByText(/240 usuarios/)).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('does nothing when the confirmation for everybody is declined', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    await open();
    fireEvent.click(screen.getByLabelText('Todos los usuarios'));
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    expect(giftCalls()).toHaveLength(0);
    vi.restoreAllMocks();
  });

  it('shows the server error', async () => {
    callAdmin.mockImplementation(reply({ error: 'El catálogo de Pokémon está vacío' }, false));
    await open();
    fireEvent.change(screen.getByLabelText('Usuarios (separados por comas o espacios)'), { target: { value: 'ana' } });
    fireEvent.click(screen.getByRole('button', { name: 'Regalar Pokémon' }));
    expect(await within(await screen.findByRole('log')).findByText(/catálogo/)).toBeTruthy();
  });
});

describe('/admin: register a user', () => {
  const userCalls = () => callAdmin.mock.calls.filter((c) => c[0] === '/api/admin-user');
  const open = async () => {
    renderAdmin();
    await login();
    await screen.findByText('Usuarios');
  };

  it('registers a user, optionally as a follower', async () => {
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/admin-user'
        ? { ok: true, status: 200, data: { created: true, rewarded: true, user: { id: '1', login: 'zoe', displayName: 'Zoe' } } }
        : { ok: true, status: 200, data: status },
    );
    await open();
    fireEvent.change(screen.getByLabelText('Usuario de Twitch'), { target: { value: '@Zoe' } });
    fireEvent.click(screen.getByLabelText('Es follower (+100 puntos y regalo de bienvenida)'));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar usuario' }));
    await waitFor(() => expect(userCalls()).toHaveLength(1));
    expect(userCalls()[0]).toEqual(['/api/admin-user', 'buena', 'POST', { login: 'zoe', follower: true }]);
    expect(await within(screen.getByRole('log')).findByText(/Zoe registrado/)).toBeTruthy();
  });

  it('says when the user already existed', async () => {
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/admin-user'
        ? { ok: true, status: 200, data: { created: false, rewarded: false, user: { id: '1', login: 'zoe', displayName: 'Zoe' } } }
        : { ok: true, status: 200, data: status },
    );
    await open();
    fireEvent.change(screen.getByLabelText('Usuario de Twitch'), { target: { value: 'zoe' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar usuario' }));
    expect(await within(await screen.findByRole('log')).findByText(/ya estaba registrado/)).toBeTruthy();
    expect(userCalls()[0][3]).toEqual({ login: 'zoe', follower: false });
  });

  it('shows the error when Twitch does not know the user', async () => {
    callAdmin.mockImplementation(async (path: string) =>
      path === '/api/admin-user'
        ? { ok: false, status: 404, data: { error: 'Ese usuario no existe en Twitch' } }
        : { ok: true, status: 200, data: status },
    );
    await open();
    fireEvent.change(screen.getByLabelText('Usuario de Twitch'), { target: { value: 'nadie' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar usuario' }));
    expect(await within(await screen.findByRole('log')).findByText(/no existe en Twitch/)).toBeTruthy();
  });

  it('needs a name before calling the server', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar usuario' }));
    expect(await screen.findByText('Escribe el usuario de Twitch')).toBeTruthy();
    expect(userCalls()).toHaveLength(0);
  });
});

describe('/admin: no double runs', () => {
  const deferred = () => {
    let resolve!: (v: unknown) => void;
    const promise = new Promise((r) => (resolve = r));
    return { promise, resolve };
  };
  const actionNames = [
    'Crear suscripciones EventSub',
    'Dar recompensas a followers antiguos',
    'Regalar Pokémon',
    'Registrar usuario',
    'Actualizar estado',
    'Cerrar sesión',
  ];

  async function openWithSlow(path: string) {
    const slow = deferred();
    callAdmin.mockImplementation(async (p: string) =>
      p === path ? slow.promise : { ok: true, status: 200, data: status },
    );
    renderAdmin();
    await login();
    await screen.findByText('Usuarios');
    return slow;
  }

  it('disables every button while an action runs, and ignores a second click', async () => {
    const slow = await openWithSlow('/api/setup-eventsub');
    const button = screen.getByRole('button', { name: 'Crear suscripciones EventSub' });
    fireEvent.click(button);
    fireEvent.click(button);
    for (const name of actionNames) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(callAdmin.mock.calls.filter((c) => c[0] === '/api/setup-eventsub')).toHaveLength(1);

    slow.resolve({ ok: true, status: 200, data: { results: {} } });
    await waitFor(() =>
      expect((screen.getByRole('button', { name: 'Crear suscripciones EventSub' }) as HTMLButtonElement).disabled).toBe(false),
    );
    for (const name of actionNames) {
      expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it('marks only the running button as busy, and clears it afterwards', async () => {
    const slow = await openWithSlow('/api/setup-eventsub');
    const setup = screen.getByRole('button', { name: 'Crear suscripciones EventSub' });
    const backfill = screen.getByRole('button', { name: 'Dar recompensas a followers antiguos' });
    expect(setup.getAttribute('aria-busy')).not.toBe('true');
    fireEvent.click(setup);
    expect(setup.getAttribute('aria-busy')).toBe('true');
    expect(backfill.getAttribute('aria-busy')).not.toBe('true');
    slow.resolve({ ok: true, status: 200, data: { results: {} } });
    await waitFor(() => expect(setup.getAttribute('aria-busy')).not.toBe('true'));
  });

  it('locks the gift form while it is sending', async () => {
    const slow = await openWithSlow('/api/admin-gift');
    fireEvent.change(screen.getByLabelText('Usuarios (separados por comas o espacios)'), { target: { value: 'ana' } });
    const button = screen.getByRole('button', { name: 'Regalar Pokémon' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(callAdmin.mock.calls.filter((c) => c[0] === '/api/admin-gift')).toHaveLength(1);
    slow.resolve({ ok: true, status: 200, data: { processed: 1, gifted: 1, finished: true } });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  });

  it('locks the refresh button while the status is loading', async () => {
    renderAdmin();
    await login();
    await screen.findByText('Usuarios');
    const statusCalls = () => callAdmin.mock.calls.filter((c) => c[0] === '/api/admin-status').length;
    const before = statusCalls();
    const slowStatus = deferred();
    callAdmin.mockImplementation(async () => slowStatus.promise);
    const refresh = screen.getByRole('button', { name: 'Actualizar estado' });
    fireEvent.click(refresh);
    fireEvent.click(refresh);
    expect((refresh as HTMLButtonElement).disabled).toBe(true);
    expect(statusCalls()).toBe(before + 1);
    slowStatus.resolve({ ok: true, status: 200, data: status });
    await waitFor(() => expect((refresh as HTMLButtonElement).disabled).toBe(false));
  });

  it('disables the login button while the key is being checked', async () => {
    const slow = deferred();
    callAdmin.mockImplementation(async () => slow.promise);
    renderAdmin();
    fireEvent.change(screen.getByLabelText('Clave de administrador'), { target: { value: 'buena' } });
    const enter = screen.getByRole('button', { name: 'Entrar' });
    fireEvent.click(enter);
    fireEvent.click(enter);
    expect((enter as HTMLButtonElement).disabled).toBe(true);
    expect(callAdmin).toHaveBeenCalledTimes(1);
    slow.resolve({ ok: true, status: 200, data: status });
    await screen.findByText('Usuarios');
  });
});

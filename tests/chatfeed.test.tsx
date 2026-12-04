// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatFeed } from '../src/components/ChatFeed';
import type { ActivityDoc } from '../shared/types';

const entries: ActivityDoc[] = [
  { kind: 'chat', at: 1, login: 'ana', displayName: 'Ana', follower: true, totalPoints: 726, gained: 3, emotes: 2, text: 'o7 miau' },
  { kind: 'chat', at: 2, login: 'dan', displayName: 'Dan', follower: false, totalPoints: 93, gained: 1, emotes: 0, text: 'bona nit' },
  { kind: 'chat', at: 3, login: 'cy', displayName: 'Cy', follower: true, totalPoints: 12, gained: 0, emotes: 0, text: 'spam' },
  { kind: 'follow', at: 4, login: 'bea', displayName: 'Bea', follower: true, totalPoints: 100, gained: 100, emotes: 0 },
];

const getActivity = vi.fn(async () => entries);
vi.mock('../src/lib/api', () => ({ getActivity: () => getActivity() }));

afterEach(() => {
  cleanup();
  getActivity.mockClear();
  getActivity.mockImplementation(async () => entries);
});

describe('ChatFeed', () => {
  it('shows each message with name, total points, text and what it earned', async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText('o7 miau')).closest('li')!;
    expect(within(row).getByText('Ana')).toBeTruthy();
    expect(within(row).getByText('726 PTS')).toBeTruthy();
    expect(within(row).getByText('+3 (MSG + 2E)')).toBeTruthy();
  });

  it('marks followers with a heart badge and nobody else', async () => {
    render(<ChatFeed />);
    await screen.findByText('o7 miau');
    const ana = screen.getByText('o7 miau').closest('li')!;
    const dan = screen.getByText('bona nit').closest('li')!;
    expect(within(ana).getByLabelText('Follower')).toBeTruthy();
    expect(within(dan).queryByLabelText('Follower')).toBeNull();
  });

  it('shows a plain +1 (MSG) for a message without emotes', async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText('bona nit')).closest('li')!;
    expect(within(row).getByText('+1 (MSG)')).toBeTruthy();
  });

  it('shows no points for a message that did not score', async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText('spam')).closest('li')!;
    expect(within(row).queryByText(/^\+/)).toBeNull();
  });

  it('announces a new follow with its 100 points', async () => {
    render(<ChatFeed />);
    const row = (await screen.findByText(/ha empezado a seguir el canal/)).closest('li')!;
    expect(within(row).getByText('Bea')).toBeTruthy();
    expect(within(row).getByText('+100 (FOLLOW)')).toBeTruthy();
  });

  it('invites to chat while there is nothing yet', async () => {
    getActivity.mockImplementation(async () => []);
    render(<ChatFeed />);
    expect(await screen.findByText(/Aún no hay mensajes/)).toBeTruthy();
  });

  it('says so when the feed cannot be loaded', async () => {
    getActivity.mockImplementation(async () => {
      throw new Error('boom');
    });
    render(<ChatFeed />);
    expect(await screen.findByText(/No se pudo cargar el chat/)).toBeTruthy();
  });

  it('is a polite live log for screen readers', async () => {
    render(<ChatFeed />);
    await screen.findByText('o7 miau');
    expect(screen.getByRole('log').getAttribute('aria-live')).toBe('polite');
  });
});

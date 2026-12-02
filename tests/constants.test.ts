import { describe, expect, it } from 'vitest';
import { ECONOMY, MILESTONES, POINTS_PER_POKEMON } from '../shared/constants';

describe('shared constants', () => {
  it('uses the approved follower milestones', () => {
    expect(MILESTONES).toEqual([5, 15, 25, 40, 55, 75, 100]);
  });

  it('gives 100 points for a follow', () => {
    expect(ECONOMY.follow).toBe(100);
  });

  it('gives 50 points for a battle win', () => {
    expect(ECONOMY.battleWin).toBe(50);
  });

  it('awards a pokemon every 500 points', () => {
    expect(POINTS_PER_POKEMON).toBe(500);
  });
});

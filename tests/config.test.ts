import { describe, expect, it } from 'vitest';
import { addBotLogin, defaultConfig } from '../netlify/functions/_lib/config';
import { MILESTONES } from '../shared/constants';

describe('defaultConfig', () => {
  it('starts without affiliate features and with the 100-follower goal', () => {
    const config = defaultConfig();
    expect(config.affiliate).toBe(false);
    expect(config.followerGoal).toBe(100);
  });

  it('has one placeholder reward per approved milestone', () => {
    const config = defaultConfig();
    expect(config.milestones.map((m) => m.at)).toEqual(MILESTONES);
    expect(config.milestones.every((m) => m.reward.length > 0)).toBe(true);
  });
});

describe('addBotLogin', () => {
  it('adds the bot login in lowercase and keeps the existing ones', () => {
    expect(addBotLogin(['nightbot'], 'MiBot')).toEqual(['nightbot', 'mibot']);
  });

  it('does not duplicate a login that is already there', () => {
    expect(addBotLogin(['nightbot', 'mibot'], 'MIBOT')).toEqual(['nightbot', 'mibot']);
  });

  it('does not mutate the original list', () => {
    const original = ['nightbot'];
    addBotLogin(original, 'x');
    expect(original).toEqual(['nightbot']);
  });
});

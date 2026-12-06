import { describe, expect, it } from 'vitest';
import { addBotLogin, defaultConfig, normalizeLogin, removeBotLogin } from '../netlify/functions/_lib/config';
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

describe('removeBotLogin and normalizeLogin', () => {
  it('removes a bot, ignoring case, without touching the original list', () => {
    const original = ['nightbot', 'mibot'];
    expect(removeBotLogin(original, 'MiBot')).toEqual(['nightbot']);
    expect(original).toEqual(['nightbot', 'mibot']);
  });

  it('leaves the list alone when the login is not there', () => {
    expect(removeBotLogin(['nightbot'], 'otro')).toEqual(['nightbot']);
  });

  it('accepts a valid Twitch login with or without @ and any case', () => {
    expect(normalizeLogin(' @MiBot_1 ')).toBe('mibot_1');
  });

  it.each(['', '  ', 'con espacio', 'a'.repeat(26), 'ñandú', '@@x'])('rejects %j', (raw) => {
    expect(normalizeLogin(raw)).toBeNull();
  });
});

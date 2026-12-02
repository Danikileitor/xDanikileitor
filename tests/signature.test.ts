import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyTwitchSignature } from '../netlify/functions/_lib/twitchSignature';

const secret = 'test-secret';
const now = Date.parse('2026-12-02T12:00:00Z');
const sign = (messageId: string, timestamp: string, body: string) =>
  'sha256=' + createHmac('sha256', secret).update(messageId + timestamp + body).digest('hex');

describe('verifyTwitchSignature', () => {
  const messageId = 'msg-1';
  const timestamp = '2026-12-02T11:59:50Z';
  const body = '{"hello":"world"}';

  it('accepts a correct signature', () => {
    const signature = sign(messageId, timestamp, body);
    expect(verifyTwitchSignature({ secret, messageId, timestamp, body, signature, now })).toBe(true);
  });

  it('rejects a tampered body', () => {
    const signature = sign(messageId, timestamp, body);
    expect(verifyTwitchSignature({ secret, messageId, timestamp, body: body + ' ', signature, now })).toBe(false);
  });

  it('rejects a timestamp older than 10 minutes even with a valid signature', () => {
    const oldTimestamp = '2026-12-02T11:49:00Z';
    const signature = sign(messageId, oldTimestamp, body);
    expect(verifyTwitchSignature({ secret, messageId, timestamp: oldTimestamp, body, signature, now })).toBe(false);
  });

  it('rejects a malformed signature without throwing', () => {
    expect(verifyTwitchSignature({ secret, messageId, timestamp, body, signature: 'nope', now })).toBe(false);
  });
});

import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_AGE_MS = 10 * 60_000;

export function verifyTwitchSignature(input: {
  secret: string;
  messageId: string;
  timestamp: string;
  body: string;
  signature: string;
  now: number;
}): boolean {
  const sentAt = Date.parse(input.timestamp);
  if (Number.isNaN(sentAt) || Math.abs(input.now - sentAt) > MAX_AGE_MS) return false;

  const expected =
    'sha256=' + createHmac('sha256', input.secret).update(input.messageId + input.timestamp + input.body).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(input.signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

import { describe, expect, it } from 'vitest';
import { parseCommand } from '../netlify/functions/_lib/commands';

describe('parseCommand', () => {
  it('parses !combate with @ and mixed case', () => {
    expect(parseCommand('!combate @UserA')).toEqual({ name: 'combate', target: 'usera' });
  });

  it('tolerates extra spaces, uppercase command and no @', () => {
    expect(parseCommand('  !COMBATE   usera ')).toEqual({ name: 'combate', target: 'usera' });
  });

  it('parses !acepto', () => {
    expect(parseCommand('!acepto @Retador')).toEqual({ name: 'acepto', target: 'retador' });
  });

  it('returns null when the target is missing', () => {
    expect(parseCommand('!combate')).toBeNull();
    expect(parseCommand('!combate @')).toBeNull();
  });

  it('returns null for ordinary chat', () => {
    expect(parseCommand('hola')).toBeNull();
    expect(parseCommand('!otro @user')).toBeNull();
  });
});

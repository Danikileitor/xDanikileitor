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

  it('parses !equipo with no target, meaning your own team', () => {
    expect(parseCommand('!equipo')).toEqual({ name: 'equipo', target: '' });
    expect(parseCommand('  !EQUIPO  ')).toEqual({ name: 'equipo', target: '' });
  });

  it('parses !equipo with someone else as target', () => {
    expect(parseCommand('!equipo @Bea')).toEqual({ name: 'equipo', target: 'bea' });
    expect(parseCommand('!equipo bea')).toEqual({ name: 'equipo', target: 'bea' });
  });

  it('does not take !equipo inside other words or with junk', () => {
    expect(parseCommand('!equipos')).toBeNull();
    expect(parseCommand('!equipo @a b')).toBeNull();
    expect(parseCommand('mi !equipo')).toBeNull();
  });
});

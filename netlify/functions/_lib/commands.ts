export interface ParsedCommand {
  name: 'combate' | 'acepto';
  target: string;
}

const COMMAND = /^\s*!(combate|acepto)\s+@?([a-z0-9_]{1,25})\s*$/i;

export function parseCommand(text: string): ParsedCommand | null {
  const match = COMMAND.exec(text);
  if (!match) return null;
  return { name: match[1].toLowerCase() as ParsedCommand['name'], target: match[2].toLowerCase() };
}

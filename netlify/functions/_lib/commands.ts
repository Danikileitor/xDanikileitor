export interface ParsedCommand {
  name: "combate" | "acepto" | "equipo";
  /** Usuario al que va dirigido, en minúsculas. En `!equipo` va vacío cuando se pregunta por el propio equipo. */
  target: string;
}

const COMMAND = /^\s*!(combate|acepto)\s+@?([a-z0-9_]{1,25})\s*$/i;
const TEAM_COMMAND = /^\s*!equipo(?:\s+@?([a-z0-9_]{1,25}))?\s*$/i;

export function parseCommand(text: string): ParsedCommand | null {
  const team = TEAM_COMMAND.exec(text);
  if (team) return { name: "equipo", target: (team[1] ?? "").toLowerCase() };
  const match = COMMAND.exec(text);
  if (!match) return null;
  return {
    name: match[1].toLowerCase() as ParsedCommand["name"],
    target: match[2].toLowerCase(),
  };
}

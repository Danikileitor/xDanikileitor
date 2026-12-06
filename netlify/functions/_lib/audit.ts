import type { Db } from 'mongodb';

export interface AuditEntry {
  at: number;
  /** Qué se hizo: regalo, puntos, bots, usuario, backfill, eventsub… */
  action: string;
  /** Frase legible para el panel. */
  summary: string;
}

export interface AuditStore {
  insert(entry: AuditEntry): Promise<void>;
  list(limit: number): Promise<AuditEntry[]>;
}

/** Apunta una acción del panel. Si falla no pasa nada: la acción ya se hizo y no debe romperse por el registro. */
export async function recordAudit(
  store: AuditStore,
  entry: Omit<AuditEntry, 'at'>,
  now: () => number = Date.now,
): Promise<void> {
  try {
    await store.insert({ at: now(), ...entry });
  } catch (err) {
    console.error('recordAudit failed', err);
  }
}

export function createMongoAuditStore(db: Db): AuditStore {
  const audit = db.collection<AuditEntry>('audit');
  return {
    async insert(entry) {
      await audit.insertOne({ ...entry });
    },
    async list(limit) {
      return (await audit
        .find({}, { projection: { _id: 0 } })
        .sort({ at: -1 })
        .limit(limit)
        .toArray()) as AuditEntry[];
    },
  };
}

/** Atajo para los endpoints: apunta la acción en la base de datos. */
export const auditTo = (db: Db, action: string, summary: string) =>
  recordAudit(createMongoAuditStore(db), { action, summary });

import { describe, expect, it, vi } from 'vitest';
import { recordAudit, type AuditEntry, type AuditStore } from '../netlify/functions/_lib/audit';

const memory = (): AuditStore & { rows: AuditEntry[] } => {
  const rows: AuditEntry[] = [];
  return {
    rows,
    insert: async (e) => void rows.push(e),
    list: async (n) => [...rows].sort((a, b) => b.at - a.at).slice(0, n),
  };
};

describe('recordAudit', () => {
  it('stores the action with its time and a readable summary', async () => {
    const store = memory();
    await recordAudit(store, { action: 'puntos', summary: '+50 a @ana (motivo: sorteo)' }, () => 1234);
    expect(store.rows).toEqual([{ at: 1234, action: 'puntos', summary: '+50 a @ana (motivo: sorteo)' }]);
  });

  it('never breaks the action it is recording when the store fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store: AuditStore = { insert: async () => Promise.reject(new Error('mongo caído')), list: async () => [] };
    await expect(recordAudit(store, { action: 'regalo', summary: 'x' })).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

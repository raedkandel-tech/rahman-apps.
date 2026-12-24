// Which center's data this device has open. Each center has its own database on this device
// (its own key in IndexedDB) and its own store on the server, so nothing of one center
// reaches a device that does not work in it.
// Kept apart from cloudStore.ts so db.ts can read the key without a circular import.

export type Space = { id: string; name: string; center_id?: number | null; db?: string; secret?: string; head?: number; fin?: boolean; section?: "male" | "female" | null };
export type Pending = { op: "join" | "create"; space: Space; secret: string; login?: boolean };

const CUR = "academy:cloud";
const MAP = "academy:spaces";
const PEND = "academy:pending";
export const SYNC_KEY = "rsync:academy"; // the sync engine's own key (lib/sync.ts)
export const DEFAULT_DB = "academy";

const read = <T,>(k: string): T | null => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
};
const write = (k: string, v: unknown) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} };

/** the center open on this device (null: not linked to the server) */
export const cloudSpace = (): Space | null => read<Space>(CUR);
export const setCurrent = (s: Space | null) => write(CUR, s ? { id: s.id, name: s.name, center_id: s.center_id ?? null, db: s.db ?? DEFAULT_DB } : null);

/** centers already downloaded on this device: id → its local database and key */
export const joined = (): Record<string, Space> => read<Record<string, Space>>(MAP) ?? {};
export function remember(s: Space) {
  const m = joined();
  m[s.id] = { ...m[s.id], ...s, db: s.db ?? m[s.id]?.db ?? DEFAULT_DB };
  write(MAP, m);
}
export function forget(id: string) { const m = joined(); delete m[id]; write(MAP, m); }

export const pending = (): Pending | null => read<Pending>(PEND);
export const setPending = (p: Pending | null) => write(PEND, p);

/** the local database to open now */
export const dbKey = () => pending()?.space.db ?? cloudSpace()?.db ?? DEFAULT_DB;

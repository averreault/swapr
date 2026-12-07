/**
 * Where the app saves what people do: bottle edits, swipes and trades.
 *
 * - "supabase": the server has Supabase keys, so everything goes through the
 *   Next.js API routes in app/api/* to Postgres. Shared by everyone using the app.
 * - "browser": no keys configured. Saved in this browser's localStorage so the
 *   demo still remembers things across reloads. Nobody else sees it.
 *
 * The store only talks to the `Backend` interface, so it doesn't care which.
 * Each category (fragrance, wine) saves separately: its own localStorage key,
 * or its own Supabase tables (the API routes pick them from a request header).
 */
import type { SwipeRecord, Trade, TradeProposal } from "@qzips/core";
import { rowIdOf, ui, withRowId, type InventoryRow } from "./category";
import { CATEGORY_HEADER } from "./db-schema";
import { LOCAL_KEYS } from "./local-keys";

export interface StoredSwipe extends SwipeRecord {
  /** Kept for "yes" swipes so pending likes can be shown after a reload. */
  proposal?: TradeProposal;
}

export interface StoredTrade {
  trade: Trade;
  proposal: TradeProposal;
  /** Key of the like that opened it (the proposal's key changes if a bottle is swapped). */
  originKey?: string;
}

export interface SavedState {
  /** null = nothing saved yet, use the seed collection. */
  inventory: InventoryRow[] | null;
  swipes: StoredSwipe[];
  trades: StoredTrade[];
  /** Browser only: the highest bottle id ever given out, so a removed bottle's id is never reused. */
  lastId?: number;
}

export interface Backend {
  kind: "supabase" | "browser";
  load(): Promise<SavedState>;
  /** Insert or update an inventory row. A row with an empty id gets a new one. */
  saveBottle(row: InventoryRow): Promise<InventoryRow>;
  deleteBottle(bottleId: string): Promise<void>;
  saveSwipe(s: StoredSwipe): Promise<void>;
  deleteSwipe(userId: string, proposalKey: string): Promise<void>;
  saveTrade(t: StoredTrade): Promise<void>;
  /** Browser only: forget everything saved locally. */
  reset?(): Promise<void>;
}

// ---------------------------------------------------------------------------
// Browser (localStorage)
// ---------------------------------------------------------------------------

const KEY = LOCAL_KEYS.state;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const isTradeRecord = (x: unknown): x is StoredTrade =>
  isObj(x) && isObj(x.trade) && isObj(x.proposal) && typeof x.trade.id === "string" && Array.isArray(x.trade.history) && isObj(x.proposal.me) && isObj(x.proposal.them);
const isSwipe = (x: unknown): x is StoredSwipe => isObj(x) && typeof x.userId === "string" && typeof x.proposalKey === "string" && (x.decision === "yes" || x.decision === "no");

function readLocal(): SavedState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      // Anything malformed (an old version, a hand edit) is dropped, not trusted.
      const s = JSON.parse(raw) as unknown;
      if (isObj(s))
        return {
          inventory: Array.isArray(s.inventory) ? (s.inventory.filter(isObj) as unknown as InventoryRow[]) : null,
          swipes: Array.isArray(s.swipes) ? s.swipes.filter(isSwipe) : [],
          trades: Array.isArray(s.trades) ? s.trades.filter(isTradeRecord) : [],
          lastId: typeof s.lastId === "number" ? s.lastId : undefined,
        };
    }
  } catch {
    // Private window or blocked storage: start fresh.
  }
  return { inventory: null, swipes: [], trades: [] };
}

function writeLocal(s: SavedState) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    throw new Error("This browser's storage is full or blocked, so the change wasn't saved");
  }
}

export function browserBackend(seedRows: readonly InventoryRow[]): Backend {
  const update = (f: (s: SavedState) => SavedState) => writeLocal(f(readLocal()));
  return {
    kind: "browser",
    async load() {
      return readLocal();
    },
    async saveBottle(row) {
      let saved!: InventoryRow;
      update((s) => {
        const inv = s.inventory ?? [...seedRows];
        // New ids only ever go up (never a removed bottle's id: its checks,
        // reviews and likes must not attach to the new one).
        const top = Math.max(s.lastId ?? 0, ...seedRows.map((r) => Number(rowIdOf(r)) || 0), ...inv.map((r) => Number(rowIdOf(r)) || 0));
        const id = rowIdOf(row) || String(top + 1);
        saved = withRowId(row, id);
        const i = inv.findIndex((r) => rowIdOf(r) === id);
        return { ...s, lastId: Math.max(top, Number(id) || 0), inventory: i >= 0 ? inv.map((r, j) => (j === i ? saved : r)) : [...inv, saved] };
      });
      return saved;
    },
    async deleteBottle(id) {
      update((s) => ({ ...s, inventory: (s.inventory ?? [...seedRows]).filter((r) => rowIdOf(r) !== id) }));
    },
    async saveSwipe(sw) {
      update((s) => ({
        ...s,
        swipes: [...s.swipes.filter((x) => !(x.userId === sw.userId && x.proposalKey === sw.proposalKey)), sw],
      }));
    },
    async deleteSwipe(userId, key) {
      update((s) => ({ ...s, swipes: s.swipes.filter((x) => !(x.userId === userId && x.proposalKey === key)) }));
    },
    async saveTrade(t) {
      update((s) => ({ ...s, trades: [t, ...s.trades.filter((x) => x.trade.id !== t.trade.id)] }));
    },
    async reset() {
      try {
        for (const k of [LOCAL_KEYS.state, LOCAL_KEYS.checks, LOCAL_KEYS.reviews, LOCAL_KEYS.requests]) window.localStorage.removeItem(k);
      } catch {
        // ignore
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Supabase (through the Next.js API routes)
// ---------------------------------------------------------------------------

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", [CATEGORY_HEADER]: ui.id, ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${path} failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

function apiBackend(): Backend {
  return {
    kind: "supabase",
    async load() {
      const s = await call<SavedState & { configured: true }>("/api/state");
      return { inventory: s.inventory, swipes: s.swipes, trades: s.trades };
    },
    async saveBottle(row) {
      return call<InventoryRow>("/api/bottles", { method: "POST", body: JSON.stringify(row) });
    },
    async deleteBottle(id) {
      await call(`/api/bottles?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    async saveSwipe(s) {
      await call("/api/swipes", { method: "POST", body: JSON.stringify(s) });
    },
    async deleteSwipe(userId, key) {
      await call(`/api/swipes?user=${encodeURIComponent(userId)}&key=${encodeURIComponent(key)}`, { method: "DELETE" });
    },
    async saveTrade(t) {
      await call("/api/trades", { method: "POST", body: JSON.stringify(t) });
    },
  };
}

/**
 * Picks the backend: Supabase when the server says it's configured, else the
 * browser. Also returns the first load so the store doesn't fetch twice.
 */
export async function connect(seedRows: readonly InventoryRow[]): Promise<{ backend: Backend; state: SavedState }> {
  try {
    const res = await fetch("/api/state", { headers: { [CATEGORY_HEADER]: ui.id } });
    if (res.ok) {
      const body = (await res.json()) as { configured: boolean } & Partial<SavedState>;
      if (body.configured)
        return {
          backend: apiBackend(),
          state: { inventory: body.inventory ?? null, swipes: body.swipes ?? [], trades: body.trades ?? [] },
        };
    }
  } catch {
    // No API (e.g. static export) or offline: fall back to the browser.
  }
  const backend = browserBackend(seedRows);
  return { backend, state: await backend.load() };
}

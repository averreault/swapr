/**
 * Ports: interfaces the core depends on, implemented by adapters (in-memory
 * for the demo, Postgres / carrier / payment processor in production).
 */
import type { CatalogEntry, OwnedItem, PriceComp, User } from "./types";

export interface CatalogRepository {
  all(): Promise<CatalogEntry[]>;
  get(id: string): Promise<CatalogEntry | undefined>;
  /** Fuzzy name/brand lookup for intake (module 1). */
  search(query: string, limit?: number): Promise<CatalogEntry[]>;
}

export interface CollectionRepository {
  forUser(userId: string): Promise<OwnedItem[]>;
  allTradeable(): Promise<OwnedItem[]>;
  upsert(item: OwnedItem): Promise<void>;
}

export interface UserRepository {
  get(id: string): Promise<User | undefined>;
}

export interface PriceHistoryRepository {
  comps(catalogId: string): Promise<PriceComp[]>;
}

/** Module 6. */
export interface ShippingProvider {
  createLabel(input: { fromUserId: string; toHub: string; itemId: string }): Promise<{
    labelUrl: string;
    tracking: string;
  }>;
}

/** Module 8. Escrow: hold on agreement, release only after both checks pass. */
export interface PaymentProvider {
  hold(input: { tradeId: string; payerId: string; amount: number }): Promise<{ holdId: string }>;
  release(holdId: string): Promise<void>;
  refund(holdId: string): Promise<void>;
}

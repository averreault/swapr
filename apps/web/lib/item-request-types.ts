/**
 * Requests for items that aren't in the catalog yet. A collector who can't
 * find their fragrance or wine sends what it is (and photos, if they have
 * them); our team adds it to the catalog or declines. Plain types, shared by
 * the API route and the screens.
 */
import type { CategoryId } from "./categories";

export type ItemRequestStatus = "pending" | "added" | "declined";

export interface ItemRequest {
  id: string;
  category: CategoryId;
  /** Who asked. */
  userId: string;
  brand: string;
  name: string;
  /** Concentration (fragrance) or vintage (wine). */
  detail?: string;
  /** Bottle size in ml, if they know it. */
  sizeMl?: number;
  note?: string;
  /** JPEG photos, base64 (scaled down). Optional. */
  photos: string[];
  status: ItemRequestStatus;
  createdAt: string;
  decidedAt?: string;
  /** What the team told the collector. */
  teamNote?: string;
}

export const MAX_REQUEST_PHOTOS = 4;
export const MAX_REQUEST_PHOTO_CHARS = 1_500_000;

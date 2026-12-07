/**
 * Manual verification by our team. When a seller's photo scan can't verify a
 * listing on its own (or there's no scan), the photos and what the seller
 * listed go to a review queue, and a person on the team approves or rejects
 * it. Plain types, shared by the API route and the screens.
 */
import type { PhotoCheck } from "@qzips/core";
import type { CategoryId } from "./categories";

export type ReviewStatus = "pending" | "approved" | "rejected";

export interface BottleReview {
  id: string;
  category: CategoryId;
  itemId: string;
  ownerId: string;
  /** "Brand — Name", for the queue and notifications. */
  title: string;
  /** What the seller listed when they sent it. A later edit needs a new review. */
  listing: { catalogId: string; size: number; fill: number };
  /** Why it couldn't be verified automatically. */
  reasons: string[];
  /** The photo check, when one ran. */
  check?: PhotoCheck;
  /** JPEG photos, base64 (scaled down to keep them small). */
  photos: string[];
  sellerNote?: string;
  status: ReviewStatus;
  createdAt: string;
  decidedAt?: string;
  /** What the team told the seller (shown on a rejection). */
  teamNote?: string;
}

export const MAX_REVIEW_PHOTOS = 4;
export const MAX_REVIEW_PHOTO_CHARS = 1_500_000;

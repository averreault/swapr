"use client";
/**
 * Browser side of the photo check: shrink the photos, send them to
 * /api/vision, and remember each bottle's listing check.
 *
 * Listing checks are kept in this browser (per category) for the demo. Only
 * the findings are kept, never the photos.
 */
import type { PhotoCheck } from "@qzips/core";
import { useCallback, useEffect, useState } from "react";
import { ui } from "./category";

export interface Photo {
  mediaType: "image/jpeg";
  data: string;
  /** Object URL for a thumbnail. */
  preview: string;
}

/** Longest side sent to the model; larger photos are scaled down first. */
const MAX_SIDE = 1568;

export async function readPhoto(file: File): Promise<Photo> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that photo"))), "image/jpeg", 0.88));
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = () => rej(new Error("Couldn't read that photo"));
    r.readAsDataURL(blob);
  });
  return { mediaType: "image/jpeg", data, preview: URL.createObjectURL(blob) };
}

export type CheckRequest =
  | { mode: "identify"; photos: Photo[] }
  | { mode: "inspect"; stage: "listing" | "hub"; catalogId: string; declared: { size: number; fill: number }; photos: Photo[] };

export class PhotoCheckError extends Error {
  constructor(message: string, readonly notConfigured: boolean) {
    super(message);
  }
}

export async function runPhotoCheck(req: CheckRequest): Promise<PhotoCheck> {
  // The hosted static build has no server to ask: enter everything by hand.
  if (process.env.NEXT_PUBLIC_STATIC_EXPORT === "1")
    throw new PhotoCheckError("Photo checks need the server version of the app.", true);
  const res = await fetch("/api/vision", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...req, category: ui.id, photos: req.photos.map(({ mediaType, data }) => ({ mediaType, data })) }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PhotoCheckError(json.error ?? `Photo check failed (${res.status})`, res.status === 503);
  return json as PhotoCheck;
}

const KEY = ui.id === "fragrance" ? "swapr:checks" : `swapr:${ui.id}:checks`;

function readChecks(): Record<string, PhotoCheck> {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

/** Listing photo checks, by bottle id. */
export function useListingChecks() {
  const [checks, setChecks] = useState<Record<string, PhotoCheck>>({});
  useEffect(() => setChecks(readChecks()), []);
  const save = useCallback((itemId: string, check: PhotoCheck) => {
    const next = { ...readChecks(), [itemId]: check };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: keep it for this visit only.
    }
    setChecks(next);
  }, []);
  return { checks, save };
}

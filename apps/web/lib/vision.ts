"use client";
/**
 * Browser side of the photo check: shrink the photos, send them to
 * /api/vision, and remember each bottle's listing check.
 *
 * Listing checks are saved on the server when Supabase is set up (/api/checks),
 * else in this browser (per category). Only the findings are kept, never the photos.
 */
import type { PhotoCheck } from "@qzips/core";
import { useEffect, useSyncExternalStore } from "react";
import { ui } from "./category";
import { CATEGORY_HEADER } from "./db-schema";
import { LOCAL_KEYS } from "./local-keys";

export interface Photo {
  mediaType: "image/jpeg";
  data: string;
  /** Object URL for a thumbnail. */
  preview: string;
}

/** Longest side sent to the model; larger photos are scaled down first. */
const MAX_SIDE = 1568;

/** Decode a photo the browser can show; HEIC (iPhone) often isn't one of them. */
async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === "function") {
    const b = await createImageBitmap(file);
    return { source: b, width: b.width, height: b.height, done: () => b.close() };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
}

export async function readPhoto(file: File): Promise<Photo> {
  let pic;
  try {
    pic = await decode(file);
  } catch {
    throw new Error(`Couldn't open ${file.name || "that photo"}. If it's a HEIC photo, choose "Most Compatible" (JPEG) in your camera settings or share it as JPEG.`);
  }
  if (!pic.width || !pic.height) throw new Error(`Couldn't open ${file.name || "that photo"}`);
  const scale = Math.min(1, MAX_SIDE / Math.max(pic.width, pic.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(pic.width * scale));
  canvas.height = Math.max(1, Math.round(pic.height * scale));
  canvas.getContext("2d")!.drawImage(pic.source, 0, 0, canvas.width, canvas.height);
  pic.done();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that photo"))), "image/jpeg", 0.8));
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

const CODE_KEY = "swapr:access-code";
const storedCode = () => {
  try {
    return window.localStorage.getItem(CODE_KEY) ?? "";
  } catch {
    return "";
  }
};

export async function runPhotoCheck(req: CheckRequest): Promise<PhotoCheck> {
  const send = (code: string) =>
    fetch("/api/vision", {
      method: "POST",
      headers: { "content-type": "application/json", "x-access-code": code },
      body: JSON.stringify({ ...req, category: ui.id, photos: req.photos.map(({ mediaType, data }) => ({ mediaType, data })) }),
    });
  let res = await send(storedCode());
  if (res.status === 401) {
    // The server has VISION_ACCESS_CODE set: ask once, remember it in this browser.
    const code = window.prompt("Photo checks need the access code (ask the team):")?.trim();
    if (!code) throw new PhotoCheckError("Photo checks need the access code", false);
    res = await send(code);
    if (res.ok) {
      try {
        window.localStorage.setItem(CODE_KEY, code);
      } catch {
        // Storage blocked: they'll be asked again next time.
      }
    }
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new PhotoCheckError(json.error ?? `Photo check failed (${res.status})`, res.status === 503);
  return json as PhotoCheck;
}

const KEY = LOCAL_KEYS.checks;
const isCheck = (c: unknown): c is PhotoCheck =>
  !!c && typeof c === "object" && Array.isArray((c as PhotoCheck).flags) && Array.isArray((c as PhotoCheck).photoIssues) && typeof (c as PhotoCheck).authenticity === "string";

function readLocal(): Record<string, PhotoCheck> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter(([, c]) => isCheck(c))) as Record<string, PhotoCheck>;
  } catch {
    return {};
  }
}
function writeLocal(checks: Record<string, PhotoCheck>): string | null {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(checks));
    return null;
  } catch {
    return "This browser couldn't save the photo check; it's kept until you reload.";
  }
}

// One shared store, so every screen sees the same checks.
interface ChecksState {
  storage: "loading" | "supabase" | "browser";
  checks: Record<string, PhotoCheck>;
  error: string | null;
}
let state: ChecksState = { storage: "loading", checks: {}, error: null };
let started = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<ChecksState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const headers = { "content-type": "application/json", [CATEGORY_HEADER]: ui.id };

async function load() {
  let res: Response;
  try {
    res = await fetch("/api/checks", { headers });
  } catch {
    return set({ storage: "browser", checks: readLocal() });
  }
  const body = (await res.json().catch(() => ({}))) as { configured?: boolean; checks?: Record<string, PhotoCheck>; error?: string };
  if (res.ok && body.configured) return set({ storage: "supabase", checks: body.checks ?? {} });
  if (res.ok) return set({ storage: "browser", checks: readLocal() });
  // The server has Supabase but failed: don't quietly switch to this browser.
  set({ storage: "supabase", error: body.error ?? `Couldn't load photo checks (${res.status})` });
}

/** Attach a listing check to a bottle. Throws if the server refuses. */
async function save(itemId: string, check: PhotoCheck) {
  if (state.storage === "supabase") {
    if (!check.id) throw new Error("This photo check wasn't saved on the server; scan again");
    const res = await fetch("/api/checks", { method: "POST", headers, body: JSON.stringify({ checkId: check.id, itemId }) });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Couldn't save the photo check (${res.status})`);
    return set({ checks: { ...state.checks, [itemId]: check }, error: null });
  }
  const checks = { ...readLocal(), [itemId]: check };
  set({ checks, error: writeLocal(checks) });
}

/** Forget a removed bottle's check (browser only; the server keeps its history). */
export function forgetCheck(itemId: string) {
  if (!(itemId in state.checks)) return;
  const { [itemId]: _gone, ...rest } = state.checks;
  set({ checks: rest });
  if (state.storage === "browser") writeLocal(rest);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER_STATE: ChecksState = { storage: "loading", checks: {}, error: null };

/** Listing photo checks, by bottle id. */
export function useListingChecks() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  useEffect(() => {
    if (started) return;
    started = true;
    void load();
  }, []);
  return { checks: s.checks, error: s.error, loaded: s.storage !== "loading", save };
}

/** Longest side of photos sent to the team review queue (kept small to store). */
const REVIEW_SIDE = 900;

/** A smaller JPEG copy of a photo for the review queue, as base64. */
export async function shrinkForReview(photo: Photo): Promise<string> {
  const img = new Image();
  img.src = `data:${photo.mediaType};base64,${photo.data}`;
  await img.decode();
  const scale = Math.min(1, REVIEW_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1] ?? "";
}

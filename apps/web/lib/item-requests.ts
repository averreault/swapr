"use client";
/**
 * Browser side of "request a new item": send a request, list them (yours on
 * My shelf, all of them for the team). Saved through /api/item-requests to
 * Supabase when it's set up, else in this browser.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { ui } from "./category";
import { CATEGORY_HEADER } from "./db-schema";
import type { ItemRequest, ItemRequestStatus } from "./item-request-types";
import { LOCAL_KEYS } from "./local-keys";

interface State {
  storage: "loading" | "supabase" | "browser";
  requests: ItemRequest[];
  error: string | null;
}

const KEY = LOCAL_KEYS.requests;
let state: State = { storage: "loading", requests: [], error: null };
let started = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const headers = { "content-type": "application/json", [CATEGORY_HEADER]: ui.id };

function readLocal(): ItemRequest[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (r): r is ItemRequest => !!r && typeof r === "object" && typeof r.id === "string" && typeof r.brand === "string" && typeof r.name === "string" && Array.isArray(r.photos) && typeof r.createdAt === "string",
    );
  } catch {
    return [];
  }
}
function writeLocal(requests: ItemRequest[]): string | null {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(requests));
    return null;
  } catch {
    return "This browser couldn't store the request's photos; it's kept until you reload.";
  }
}

async function load() {
  let res: Response;
  try {
    res = await fetch("/api/item-requests", { headers });
  } catch {
    return set({ storage: "browser", requests: readLocal() });
  }
  const body = (await res.json().catch(() => ({}))) as { configured?: boolean; requests?: ItemRequest[]; error?: string };
  if (res.ok && body.configured) return set({ storage: "supabase", requests: body.requests ?? [] });
  if (res.ok) return set({ storage: "browser", requests: readLocal() });
  set({ storage: "supabase", error: body.error ?? `Couldn't load requests (${res.status})` });
}

export type NewItemRequest = Pick<ItemRequest, "userId" | "brand" | "name" | "detail" | "sizeMl" | "note" | "photos">;

const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");

async function submit(input: NewItemRequest): Promise<{ notified: boolean }> {
  const dup = state.requests.find(
    (r) => r.userId === input.userId && r.status === "pending" && norm(r.brand) === norm(input.brand) && norm(r.name) === norm(input.name) && norm(r.detail ?? "") === norm(input.detail ?? ""),
  );
  if (dup) throw new Error("You've already asked for this one. We'll let you know when it's added.");
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `q${Date.now()}${Math.random().toString(36).slice(2)}`;
  const res = await fetch("/api/item-requests", { method: "POST", headers, body: JSON.stringify({ ...input, id }) });
  const body = (await res.json().catch(() => ({}))) as { saved?: boolean; notified?: boolean; request?: ItemRequest; error?: string };
  if (!res.ok || !body.request) throw new Error(body.error ?? `Couldn't send the request (${res.status})`);
  const requests = [body.request, ...state.requests];
  set({ requests, error: body.saved ? null : writeLocal(requests) });
  return { notified: !!body.notified };
}

async function decide(id: string, status: Exclude<ItemRequestStatus, "pending">, teamNote?: string) {
  if (state.requests.find((r) => r.id === id)?.status !== "pending") throw new Error("Already answered");
  let decidedAt = new Date().toISOString();
  if (state.storage === "supabase") {
    const res = await fetch("/api/item-requests", { method: "PATCH", headers, body: JSON.stringify({ id, status, teamNote: teamNote || undefined }) });
    const body = (await res.json().catch(() => ({}))) as { decidedAt?: string; error?: string };
    if (!res.ok) throw new Error(body.error ?? `Couldn't save the answer (${res.status})`);
    decidedAt = body.decidedAt ?? decidedAt;
  }
  const requests = state.requests.map((r) => (r.id === id ? { ...r, status, teamNote: teamNote || undefined, decidedAt } : r));
  set({ requests, error: state.storage === "browser" ? writeLocal(requests) : null });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const SERVER_STATE: State = { storage: "loading", requests: [], error: null };

export function useItemRequests() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  useEffect(() => {
    if (started) return;
    started = true;
    void load();
  }, []);
  return { ...s, submit: useCallback(submit, []), decide: useCallback(decide, []) };
}

/**
 * Server-only Supabase client for the API routes. Uses the service role key,
 * which must never reach the browser: it is read from SUPABASE_SERVICE_ROLE_KEY
 * (no NEXT_PUBLIC_ prefix), so Next.js keeps it on the server.
 *
 * Returns null when the keys aren't set; the app then saves in the browser.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

export function supabaseServer(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return client;
}

/** The DB uses integer ids (data/catalog.sql); the app uses strings. */
export const toDbId = (id: string) => {
  const n = Number(id);
  if (!/^\d+$/.test(String(id)) || !Number.isSafeInteger(n) || n < 1) throw new Error(`not a valid id: ${id}`);
  return n;
};
export const fromDbId = (id: number | string | null) => (id == null ? "" : String(id));

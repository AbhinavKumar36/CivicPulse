import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variables.");
}

export const supabase = createClient(
  SUPABASE_URL || "https://uoxpniephylmhaunpvsz.supabase.co",
  SUPABASE_ANON_KEY || "sb_publishable_xXh3ccC01EGjGrYISHogCg_oaEZlwtS",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  }
);

const SESSION_STORAGE_KEY = "civiclens_demo_session_key";

export function getBrowserSessionKey(): string {
  try {
    let key = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!key) {
      key = `demo_${crypto.randomUUID()}`;
      localStorage.setItem(SESSION_STORAGE_KEY, key);
    }
    return key;
  } catch {
    return "demo_ephemeral";
  }
}

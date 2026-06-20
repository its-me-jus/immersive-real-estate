import { createClient } from "@supabase/supabase-js";
import { DYMONDSPACES_APP_ID } from "@/lib/constants";

/** Optional: cookie→DB slot migration in /api/auth/me. Never import from client code. */
export function createSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function upsertDymondspacesSlotBalance(userId: string, balance: number): Promise<boolean> {
  const admin = createSupabaseAdmin();
  if (!admin) return false;
  const { error } = await admin.from("credits").upsert(
    {
      user_id: userId,
      app_id: DYMONDSPACES_APP_ID,
      balance: Math.max(0, Math.floor(balance)),
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id,app_id" }
  );
  return !error;
}

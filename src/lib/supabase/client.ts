import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import type { AppDatabase } from "@/lib/supabase/database-types";

export { MissingSupabaseEnvError } from "@/lib/supabase/env";

/**
 * 浏览器端 Supabase 客户端（Publishable key）。
 */
export function createClient() {
  const { url, publishableKey } = getSupabasePublicEnv();
  return createBrowserClient<AppDatabase>(url, publishableKey);
}

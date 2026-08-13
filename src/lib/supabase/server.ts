import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import type { AppDatabase } from "@/lib/supabase/database-types";

/**
 * 服务器端 Supabase 客户端（Publishable key + Cookie Session）。
 * 使用 React cache 做请求级去重，避免同一次渲染重复创建客户端。
 */
export const createClient = cache(async function createClient() {
  const { url, publishableKey } = getSupabasePublicEnv();
  const cookieStore = await cookies();

  return createServerClient<AppDatabase>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component 中可能无法写入 Cookie；由 Proxy 负责刷新。
        }
      },
    },
  });
});

/** @deprecated 使用 createClient；保留别名以兼容旧调用。 */
export async function createSupabaseServerClient() {
  return createClient();
}

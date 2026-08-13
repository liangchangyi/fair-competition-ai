export class MissingSupabaseEnvError extends Error {
  readonly variableName: string;

  constructor(variableName: string) {
    super(`缺少环境变量：${variableName}`);
    this.name = "MissingSupabaseEnvError";
    this.variableName = variableName;
  }
}

export type SupabasePublicEnv = {
  url: string;
  publishableKey: string;
};

export function getSupabasePublicEnv(): SupabasePublicEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url) {
    throw new MissingSupabaseEnvError("NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!publishableKey) {
    throw new MissingSupabaseEnvError("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }

  return { url, publishableKey };
}

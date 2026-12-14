import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import demo from "@/lib/demo-accounts.json";

process.loadEnvFile(".env.local");
export const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
export const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
export type User = { db: SupabaseClient; id: string; call: (path: string, method?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any }> }; // eslint-disable-line @typescript-eslint/no-explicit-any

export async function signIn(name: string): Promise<User> {
  const jar = new Map<string, string>();
  const account = demo.accounts.find((a) => a.name === name)!;
  const db = createServerClient(url, key, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)),
  } }) as unknown as SupabaseClient;
  const { data, error } = await db.auth.signInWithPassword({ email: account.email, password: demo.password });
  if (error) throw error;
  return { db, id: data.user.id, call: caller(() => [...jar].map(([k, v]) => `${k}=${v}`).join("; ")) };
}
export const caller = (cookie: () => string): User["call"] => async (path, method = "GET", body, headers) => {
  const response = await fetch(base + path, {
    method, redirect: "manual", body: body === undefined ? undefined : body instanceof FormData || body instanceof Blob ? body : JSON.stringify(body),
    headers: { cookie: cookie(), origin: base, ...headers },
  });
  return { status: response.status, body: await response.json().catch(() => null) };
};

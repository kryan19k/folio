import { requireActor } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

/** The signed-in user's own session token, for the live channel. Row-level security decides what it opens. */
export const GET = route(async () => {
  const { db } = await requireActor();
  const { data: { session } } = await db.auth.getSession();
  return json({
    url: `${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/^http/, "ws")}/realtime/v1`, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    token: session?.access_token ?? null, expiresAt: session?.expires_at ?? 0,
  });
});

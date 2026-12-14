import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Person } from "@/lib/types";
import { ApiError } from "./http";

/** The verified user for this request, or null. getUser() checks with the auth server. */
export const getActor = cache(async () => {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data, error } = await db.from("profiles").select("id, display_name, email").eq("id", user.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const person: Person = { id: data.id, name: data.display_name, email: data.email };
  return { db, person };
});

export async function requireActor() {
  const actor = await getActor();
  if (!actor) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
  return actor;
}

export async function requirePageActor() {
  return (await getActor()) ?? redirect("/login");
}

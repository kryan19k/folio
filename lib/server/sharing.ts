import "server-only";
import { idSchema } from "@/lib/validation";
import type { Person } from "@/lib/types";
import { requireActor } from "./auth";
import { requireOwned } from "./documents";
import { ApiError } from "./http";

type ProfileRow = { id: string; display_name: string; email: string };
const person = (p: ProfileRow): Person => ({ id: p.id, name: p.display_name, email: p.email });

/** Current viewers, plus demo accounts that could still be added. */
export async function listShares(documentId: string) {
  await requireOwned(documentId);
  const { db, person: actor } = await requireActor();
  const [shares, profiles] = await Promise.all([
    db.from("document_shares").select("user_id").eq("document_id", documentId),
    db.from("profiles").select("id, display_name, email").order("display_name"),
  ]);
  if (shares.error) throw shares.error;
  if (profiles.error) throw profiles.error;
  const ids = new Set(shares.data.map((s) => s.user_id));
  const others = profiles.data.filter((p) => p.id !== actor.id);
  return { viewers: others.filter((p) => ids.has(p.id)).map(person), available: others.filter((p) => !ids.has(p.id)).map(person) };
}

export async function grantViewer(documentId: string, email: string) {
  await requireOwned(documentId);
  const { db, person: actor } = await requireActor();
  if (email === actor.email) throw new ApiError(400, "self_share", "You already own this document.");
  const { data, error } = await db.from("profiles").select("id, display_name, email").eq("email", email).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(400, "unknown_user", "No Folio account uses that email.");
  const grant = await db.from("document_shares")
    .upsert({ document_id: documentId, user_id: data.id, role: "viewer" }, { onConflict: "document_id,user_id", ignoreDuplicates: true });
  if (grant.error) throw grant.error;
  return person(data);
}

export async function revokeViewer(documentId: string, userId: string) {
  await requireOwned(documentId);
  if (!idSchema.safeParse(userId).success) throw new ApiError(400, "invalid_request", "Invalid user.");
  const { db } = await requireActor();
  const { error } = await db.from("document_shares").delete().eq("document_id", documentId).eq("user_id", userId);
  if (error) throw error;
}

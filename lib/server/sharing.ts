import "server-only";
import { idSchema } from "@/lib/validation";
import type { Member, Person, Role } from "@/lib/types";
import { requireActor } from "./auth";
import { requireAccess } from "./documents";
import { ApiError } from "./http";

type ProfileRow = { id: string; display_name: string; email: string };
const person = (p: ProfileRow): Person => ({ id: p.id, name: p.display_name, email: p.email });

/** Current members, plus demo accounts that could still be added. */
export async function listShares(documentId: string) {
  await requireAccess(documentId, "owner");
  const { db, person: actor } = await requireActor();
  const [shares, profiles] = await Promise.all([
    db.from("document_shares").select("user_id, role").eq("document_id", documentId),
    db.from("profiles").select("id, display_name, email").order("display_name"),
  ]);
  if (shares.error) throw shares.error;
  if (profiles.error) throw profiles.error;
  const roles = new Map(shares.data.map((s) => [s.user_id, s.role as Role]));
  const others = profiles.data.filter((p) => p.id !== actor.id).map(person);
  return {
    members: others.flatMap((p): Member[] => { const role = roles.get(p.id); return role ? [{ ...p, role }] : []; }),
    available: others.filter((p) => !roles.has(p.id)),
  };
}

export async function grantAccess(documentId: string, email: string, role: Role): Promise<Member> {
  await requireAccess(documentId, "owner");
  const { db, person: actor } = await requireActor();
  if (email === actor.email) throw new ApiError(400, "self_share", "You already own this document.");
  const { data, error } = await db.from("profiles").select("id, display_name, email").eq("email", email).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(400, "unknown_user", "No Folio account uses that email.");
  const grant = await db.from("document_shares")
    .upsert({ document_id: documentId, user_id: data.id, role }, { onConflict: "document_id,user_id", ignoreDuplicates: true });
  if (grant.error) throw grant.error;
  await changeRole(documentId, data.id, role);
  return { ...person(data), role };
}

export async function changeRole(documentId: string, userId: string, role: Role) {
  await requireAccess(documentId, "owner");
  if (!idSchema.safeParse(userId).success) throw new ApiError(400, "invalid_request", "Invalid user.");
  const { db } = await requireActor();
  const { error } = await db.from("document_shares").update({ role }).eq("document_id", documentId).eq("user_id", userId);
  if (error) throw error;
}

export async function revokeAccess(documentId: string, userId: string) {
  await requireAccess(documentId, "owner");
  if (!idSchema.safeParse(userId).success) throw new ApiError(400, "invalid_request", "Invalid user.");
  const { db } = await requireActor();
  const { error } = await db.from("document_shares").delete().eq("document_id", documentId).eq("user_id", userId);
  if (error) throw error;
}

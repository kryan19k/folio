import "server-only";
import type { Comment, Live, PageSetup, Role } from "@/lib/types";
import { idSchema } from "@/lib/validation";
import { requireActor } from "./auth";
import { accessOf, requireAccess } from "./documents";
import { ApiError } from "./http";

const COLUMNS = "id, parent_id, author_id, body, quote, position, resolved_at, created_at, author:profiles(display_name)";
type Row = {
  id: string; parent_id: string | null; author_id: string; body: string; quote: string | null; position: number | null;
  resolved_at: string | null; created_at: string; author: { display_name: string };
};
const comment = (r: Row): Comment => ({
  id: r.id, parentId: r.parent_id, authorId: r.author_id, authorName: r.author.display_name, body: r.body,
  quote: r.quote, position: r.position, resolved: !!r.resolved_at, createdAt: r.created_at,
});

export async function listComments(documentId: string) {
  await requireAccess(documentId);
  const { db } = await requireActor();
  const { data, error } = await db.from("document_comments").select(COLUMNS).eq("document_id", documentId).order("created_at").overrideTypes<Row[], { merge: false }>();
  if (error) throw error;
  return data.map(comment);
}

export async function addComment(documentId: string, input: { body: string; parentId?: string; quote?: string; position?: number }) {
  await requireAccess(documentId);
  const { db } = await requireActor();
  const { data, error } = await db.from("document_comments")
    .insert({ document_id: documentId, body: input.body, parent_id: input.parentId ?? null, quote: input.quote ?? null, position: input.position ?? null })
    .select(COLUMNS).single().overrideTypes<Row, { merge: false }>();
  if (error?.code === "23503") throw new ApiError(400, "invalid_thread", "That comment was removed.");
  if (error) throw error;
  return comment(data);
}

/** RLS decides: editors and the author may resolve; the owner and the author may delete. */
export async function changeComment(documentId: string, commentId: string, change: { resolved: boolean } | "delete") {
  await requireAccess(documentId);
  if (!idSchema.safeParse(commentId).success) throw new ApiError(404, "not_found", "Comment not found.");
  const { db } = await requireActor();
  const table = db.from("document_comments");
  const { data, error } = await (change === "delete" ? table.delete() : table.update({ resolved_at: change.resolved ? new Date().toISOString() : null }))
    .eq("id", commentId).eq("document_id", documentId).select("id");
  if (error) throw error;
  if (!data.length) throw new ApiError(403, "forbidden", "You cannot change that comment.");
}

/** Heartbeat from an open editor: records who is here and reports what changed. */
export async function heartbeat(documentId: string): Promise<Live> {
  const { db, person } = await requireActor();
  if (!idSchema.safeParse(documentId).success) throw new ApiError(404, "not_found", "Document not found.");
  const [document, , present, comments] = await Promise.all([
    db.from("documents").select("owner_id, revision, collab_epoch, live_key, page, document_shares(user_id, role)").eq("id", documentId).maybeSingle()
      .overrideTypes<{ owner_id: string; document_shares: { user_id: string; role: Role }[]; revision: number; collab_epoch: number; live_key: string; page: PageSetup | null }, { merge: false }>(),
    db.from("document_presence").upsert({ document_id: documentId, seen_at: new Date().toISOString() }, { onConflict: "document_id,user_id" }),
    db.from("document_presence").select("user_id, profiles(display_name)").eq("document_id", documentId)
      .gt("seen_at", new Date(Date.now() - 20_000).toISOString()).overrideTypes<{ user_id: string; profiles: { display_name: string } }[], { merge: false }>(),
    db.from("document_comments").select("created_at, resolved_at").eq("document_id", documentId),
  ]);
  if (document.error) throw document.error;
  if (!document.data) throw new ApiError(404, "not_found", "You no longer have access to this document.");
  if (present.error) throw present.error;
  if (comments.error) throw comments.error;
  return {
    access: accessOf(document.data, person.id), revision: document.data.revision, epoch: document.data.collab_epoch, liveKey: document.data.live_key, page: document.data.page,
    people: present.data.map((p) => ({ id: p.user_id, name: p.profiles.display_name })),
    comments: `${comments.data.length}:${comments.data.map((c) => `${c.created_at}${c.resolved_at ?? ""}`).sort().at(-1) ?? ""}:${comments.data.filter((c) => c.resolved_at).length}`,
  };
}

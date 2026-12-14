import { deleteDocument, getDocument, updateDocument } from "@/lib/server/documents";
import { json, noContent, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { MAX_CONTENT_BYTES } from "@/lib/editor-schema";
import { MAX_COLLAB_STATE, patchSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };
export const GET = route(async (_request, { params }: Context) => json(await getDocument((await params).id)));
export const PATCH = route(async (request, { params }: Context) => {
  await requireActor();
  const body = patchSchema.parse(await readJson(request, MAX_CONTENT_BYTES + MAX_COLLAB_STATE + 16 * 1024));
  return json(await updateDocument((await params).id, body));
});
export const DELETE = route(async (_request, { params }: Context) => {
  await deleteDocument((await params).id);
  return noContent();
});

import { changeComment } from "@/lib/server/comments";
import { noContent, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { resolveSchema } from "@/lib/validation";
type Context = { params: Promise<{ id: string; commentId: string }> };
export const PATCH = route(async (request, { params }: Context) => {
  await requireActor();
  const { id, commentId } = await params;
  await changeComment(id, commentId, resolveSchema.parse(await readJson(request)));
  return noContent();
});
export const DELETE = route(async (_request, { params }: Context) => {
  const { id, commentId } = await params;
  await changeComment(id, commentId, "delete");
  return noContent();
});

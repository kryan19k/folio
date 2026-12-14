import { addComment, listComments } from "@/lib/server/comments";
import { json, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { commentSchema } from "@/lib/validation";
type Context = { params: Promise<{ id: string }> };
export const GET = route(async (_request, { params }: Context) => json(await listComments((await params).id)));
export const POST = route(async (request, { params }: Context) => {
  await requireActor();
  return json(await addComment((await params).id, commentSchema.parse(await readJson(request))), 201);
});

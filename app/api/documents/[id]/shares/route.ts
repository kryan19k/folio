import { grantViewer, listShares } from "@/lib/server/sharing";
import { json, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { shareSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };
export const GET = route(async (_request, { params }: Context) => json(await listShares((await params).id)));
export const POST = route(async (request, { params }: Context) => {
  await requireActor();
  const { email } = shareSchema.parse(await readJson(request));
  return json(await grantViewer((await params).id, email), 201);
});

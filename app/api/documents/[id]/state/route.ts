import { setDocumentState } from "@/lib/server/documents";
import { json, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { stateSchema } from "@/lib/validation";
export const PATCH = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  await requireActor();
  return json(await setDocumentState((await params).id, stateSchema.parse(await readJson(request))));
});

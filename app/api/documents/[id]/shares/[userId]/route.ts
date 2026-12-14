import { z } from "zod";
import { changeRole, revokeAccess } from "@/lib/server/sharing";
import { noContent, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { roleSchema } from "@/lib/validation";
type Context = { params: Promise<{ id: string; userId: string }> };
export const PATCH = route(async (request, { params }: Context) => {
  await requireActor();
  const { id, userId } = await params;
  await changeRole(id, userId, z.strictObject({ role: roleSchema }).parse(await readJson(request)).role);
  return noContent();
});
export const DELETE = route(async (_request, { params }: Context) => {
  const { id, userId } = await params;
  await revokeAccess(id, userId);
  return noContent();
});

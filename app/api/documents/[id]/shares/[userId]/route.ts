import { revokeViewer } from "@/lib/server/sharing";
import { noContent, route } from "@/lib/server/http";

type Context = { params: Promise<{ id: string; userId: string }> };
export const DELETE = route(async (_request, { params }: Context) => {
  const { id, userId } = await params;
  await revokeViewer(id, userId);
  return noContent();
});

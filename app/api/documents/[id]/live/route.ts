import { heartbeat } from "@/lib/server/comments";
import { json, route } from "@/lib/server/http";
export const POST = route(async (_request, { params }: { params: Promise<{ id: string }> }) => json(await heartbeat((await params).id)));

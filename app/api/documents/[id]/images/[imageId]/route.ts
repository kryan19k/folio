import { getImage } from "@/lib/server/documents";
import { route } from "@/lib/server/http";
export const GET = route(async (_request, { params }: { params: Promise<{ id: string; imageId: string }> }) => {
  const { id, imageId } = await params;
  const image = await getImage(id, imageId);
  return new Response(Buffer.from(image.data, "base64"), { headers: {
    "Content-Type": image.mime, "Cache-Control": "private, max-age=3600", "Content-Security-Policy": "default-src 'none'", Vary: "Cookie",
  } });
});

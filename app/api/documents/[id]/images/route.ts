import { addImage } from "@/lib/server/documents";
import { ApiError, json, readBytes, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";

// The type comes from the bytes, never from what the client claims.
function sniff(b: Buffer) {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (/^GIF8[79]a/.test(b.toString("latin1", 0, 6))) return "image/gif";
  throw new ApiError(415, "unsupported_image", "Use a PNG, JPEG, WebP or GIF image.");
}
export const POST = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  await requireActor();
  const bytes = await readBytes(request, 2_000_000);
  return json({ src: await addImage((await params).id, sniff(bytes), bytes.toString("base64")) }, 201);
});

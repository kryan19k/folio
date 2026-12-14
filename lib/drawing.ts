/** A drawing is a short list of plain shapes. The SVG is always generated from it, never stored. */
export type Shape = { color: string; width: number } & (
  | { type: "pen"; points: number[] }
  | { type: "line" | "arrow" | "rect" | "ellipse"; x1: number; y1: number; x2: number; y2: number }
  | { type: "text"; x1: number; y1: number; text: string }
);
export const DRAWING_WIDTH = 640;
export const DRAWING_HEIGHT = 360;
export const MAX_DRAWING_CHARS = 200_000;

const number = (v: unknown) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 10_000;

export function parseDrawing(data: unknown): Shape[] | null {
  if (typeof data !== "string" || data.length > MAX_DRAWING_CHARS) return null;
  let shapes: unknown;
  try { shapes = JSON.parse(data); } catch { return null; }
  if (!Array.isArray(shapes) || shapes.length > 2000) return null;
  const valid = shapes.every((s) => s && typeof s === "object" && /^#[0-9a-f]{6}$/i.test(s.color) && number(s.width) && (
    s.type === "pen" ? Array.isArray(s.points) && s.points.length % 2 === 0 && s.points.every(number)
    : s.type === "text" ? number(s.x1) && number(s.y1) && typeof s.text === "string" && s.text.length <= 500
    : ["line", "arrow", "rect", "ellipse"].includes(s.type) && [s.x1, s.y1, s.x2, s.y2].every(number)));
  return valid ? shapes as Shape[] : null;
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function shapeSvg(s: Shape): string {
  const stroke = `fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"`;
  if (s.type === "pen") {
    const [x, y, ...rest] = s.points;
    return `<path d="M${x} ${y}${rest.length ? ` L${rest.join(" ")}` : " l0 .01"}" ${stroke}/>`;
  }
  if (s.type === "text") return `<text x="${s.x1}" y="${s.y1}" fill="${s.color}" font-family="sans-serif" font-size="${12 + s.width * 3}">${escape(s.text)}</text>`;
  const { x1, y1, x2, y2 } = s;
  if (s.type === "rect") return `<rect x="${Math.min(x1, x2)}" y="${Math.min(y1, y2)}" width="${Math.abs(x2 - x1)}" height="${Math.abs(y2 - y1)}" rx="4" ${stroke}/>`;
  if (s.type === "ellipse") return `<ellipse cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" rx="${Math.abs(x2 - x1) / 2}" ry="${Math.abs(y2 - y1) / 2}" ${stroke}/>`;
  if (s.type === "line") return `<path d="M${x1} ${y1} L${x2} ${y2}" ${stroke}/>`;
  const angle = Math.atan2(y2 - y1, x2 - x1), head = 8 + s.width * 2;
  const tip = (turn: number) => `${(x2 - head * Math.cos(angle + turn)).toFixed(1)} ${(y2 - head * Math.sin(angle + turn)).toFixed(1)}`;
  return `<path d="M${x1} ${y1} L${x2} ${y2} M${tip(0.45)} L${x2} ${y2} L${tip(-0.45)}" ${stroke}/>`;
}

export const drawingSvg = (shapes: Shape[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${DRAWING_WIDTH}" height="${DRAWING_HEIGHT}" viewBox="0 0 ${DRAWING_WIDTH} ${DRAWING_HEIGHT}"><rect width="100%" height="100%" fill="#ffffff"/>${shapes.map(shapeSvg).join("")}</svg>`;
export const drawingUrl = (data: unknown) => `data:image/svg+xml,${encodeURIComponent(drawingSvg(parseDrawing(data) ?? []))}`;

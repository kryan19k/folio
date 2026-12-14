import { describe, expect, it } from "vitest";
import { drawingSvg, parseDrawing } from "@/lib/drawing";
import { DEFAULT_PAGE, paginate, printCss } from "@/lib/pagination";

const piece = (pos: number, top: number, bottom: number, forced = false) => ({ pos, top, bottom, forced });
describe("page breaks", () => {
  it("moves a block that does not fit to the next page", () => {
    expect(paginate([piece(0, 0, 60), piece(5, 65, 95), piece(9, 100, 130)], 100)).toEqual({ breaks: [{ pos: 9, fill: 5, page: 1 }], pages: 2, fill: 65 });
  });
  it("lets a block taller than a page run on, and counts its pages", () => {
    expect(paginate([piece(0, 0, 250), piece(5, 250, 300)], 100)).toEqual({ breaks: [], pages: 3, fill: 0 });
  });
  it("honours manual breaks", () => {
    expect(paginate([piece(0, 0, 20), piece(5, 20, 40, true)], 100)).toMatchObject({ breaks: [{ pos: 5, fill: 80, page: 1 }], pages: 2 });
  });
  it("keeps header text from escaping the print stylesheet", () => {
    expect(printCss({ ...DEFAULT_PAGE, header: '"; } </style><script>' })).not.toMatch(/<|"; }\s*\\3c/);
  });
});
describe("drawings", () => {
  it("accepts only plain shapes and escapes text", () => {
    const text = { type: "text", x1: 1, y1: 2, text: "<script>&", color: "#112233", width: 3 };
    expect(drawingSvg(parseDrawing(JSON.stringify([text]))!)).toContain("&lt;script&gt;&amp;");
    expect(parseDrawing(JSON.stringify([{ ...text, color: 'red" onload="x' }]))).toBeNull();
    expect(parseDrawing(JSON.stringify([{ type: "pen", points: [1, "2"], color: "#112233", width: 1 }]))).toBeNull();
    expect(parseDrawing('{"a":1}')).toBeNull();
  });
});

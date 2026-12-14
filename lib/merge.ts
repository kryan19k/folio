import type { JSONContent } from "@tiptap/core";

/** Pairs of equal items, in order (longest common subsequence). */
function align(a: string[], b: string[]) {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const pairs = new Map<number, number>();
  for (let i = 0; i < start; i++) pairs.set(i, i);
  const n = endA - start, m = endB - start;
  if (n * m > 4_000_000) return null;
  const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    table[i][j] = a[start + i] === b[start + j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[start + i] === b[start + j]) pairs.set(start + i++, start + j++);
    else if (table[i + 1][j] >= table[i][j + 1]) i++; else j++;
  }
  for (let i = endA; i < a.length; i++) pairs.set(i, i - a.length + b.length);
  return pairs;
}

/**
 * Three-way merge by top-level block. Edits to different blocks combine;
 * returns null when both sides changed the same block.
 * Inputs must come from the same schema so equal blocks serialize identically.
 */
export function mergeDocuments(base: JSONContent, mine: JSONContent, theirs: JSONContent): JSONContent | null {
  const key = (d: JSONContent) => (d.content ?? []).map((block) => JSON.stringify(block));
  const [b, m, t] = [key(base), key(mine), key(theirs)];
  const toMine = align(b, m), toTheirs = align(b, t);
  if (!toMine || !toTheirs) return null;
  const out: string[] = [];
  let bi = 0, mi = 0, ti = 0;
  for (let next = 0; next <= b.length; next++) {
    const last = next === b.length;
    if (!last && !(toMine.has(next) && toTheirs.has(next))) continue;
    const mEnd = last ? m.length : toMine.get(next)!, tEnd = last ? t.length : toTheirs.get(next)!;
    const [bs, ms, ts] = [b.slice(bi, next), m.slice(mi, mEnd), t.slice(ti, tEnd)];
    const same = (x: string[], y: string[]) => x.length === y.length && x.every((v, i) => v === y[i]);
    if (same(ms, bs)) out.push(...ts);
    else if (same(ts, bs) || same(ms, ts)) out.push(...ms);
    else return null;
    if (!last) out.push(b[next]);
    bi = next + 1; mi = mEnd + 1; ti = tEnd + 1;
  }
  return { type: "doc", content: out.length ? out.map((s) => JSON.parse(s)) : [{ type: "paragraph" }] };
}

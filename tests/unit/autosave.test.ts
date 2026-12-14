import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Autosave, type SaveResult } from "@/lib/autosave";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup() {
  const pending: ((r: SaveResult) => void)[] = [];
  const save = vi.fn((snapshot: string, revision: number) => { void snapshot; void revision; return new Promise<SaveResult>((r) => pending.push(r)); });
  const states: string[] = [];
  return { pending, save, states, autosave: new Autosave<string>({ revision: 0, save, onState: (s) => states.push(s) }) };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

it("debounces rapid typing into one save", async () => {
  const { autosave, save } = setup();
  for (const s of ["a", "ab", "abc"]) { autosave.change(s); await vi.advanceTimersByTimeAsync(300); }
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(700);
  expect(save.mock.calls).toEqual([["abc", 0]]);
});

it("U06 edits during a slow save are sent next with the new revision", async () => {
  const { autosave, save, pending, states } = setup();
  autosave.change("a");
  const done = autosave.flush();
  autosave.change("ab");
  await vi.advanceTimersByTimeAsync(5000);
  expect(save).toHaveBeenCalledTimes(1); // never two in flight
  pending[0]({ ok: true, revision: 1 });
  await settle();
  expect(save.mock.calls[1]).toEqual(["ab", 1]);
  expect(states).not.toContain("saved");
  pending[1]({ ok: true, revision: 2 });
  expect(await done).toBe(true);
  expect(autosave.state).toBe("saved");
  await vi.advanceTimersByTimeAsync(5000);
  expect(save).toHaveBeenCalledTimes(2);
});

it("U07 keeps the draft after a network error and saves it on retry", async () => {
  const { autosave, save, pending } = setup();
  save.mockRejectedValueOnce(new Error("offline"));
  autosave.change("a");
  expect(await autosave.flush()).toBe(false);
  expect(autosave.state).toBe("error");
  expect(autosave.dirty).toBe(true);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(save).toHaveBeenCalledTimes(1); // no blind retry
  const retry = autosave.flush();
  pending[0]({ ok: true, revision: 1 });
  expect(await retry).toBe(true);
  expect(save.mock.calls[1]).toEqual(["a", 0]);
});

it("U07 a conflict stops autosave and never overwrites", async () => {
  const { autosave, save, pending } = setup();
  autosave.change("a");
  const done = autosave.flush();
  pending[0]({ ok: false, conflict: true, message: "stale" });
  expect(await done).toBe(false);
  autosave.change("ab");
  await vi.advanceTimersByTimeAsync(5000);
  expect(await autosave.flush()).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
  expect(autosave.state).toBe("conflict");
  expect(autosave.dirty).toBe(true);
});

it("sends merged work again with the newer revision", async () => {
  const { autosave, save, pending } = setup();
  autosave.change("a");
  const done = autosave.flush();
  pending[0]({ ok: false, rebased: 4 });
  await settle();
  expect(save.mock.calls[1]).toEqual(["a", 4]);
  pending[1]({ ok: true, revision: 5 });
  expect(await done).toBe(true);
  expect(autosave.revision).toBe(5);
});

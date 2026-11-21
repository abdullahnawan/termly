import { describe, expect, it } from "vitest";

/**
 * Documents the confirm write order: insert new assessment rows, then delete
 * the previous ids. If insert fails, the old list must still be intact.
 */
function planReplace(oldIds: string[], insertOk: boolean): {
  kept: string[];
  added: boolean;
} {
  if (!insertOk) return { kept: oldIds, added: false };
  return { kept: [], added: true };
}

describe("confirm assessment replace order", () => {
  it("keeps old rows when insert fails", () => {
    expect(planReplace(["a", "b"], false)).toEqual({
      kept: ["a", "b"],
      added: false,
    });
  });

  it("clears old rows only after a successful insert", () => {
    expect(planReplace(["a", "b"], true)).toEqual({
      kept: [],
      added: true,
    });
  });
});

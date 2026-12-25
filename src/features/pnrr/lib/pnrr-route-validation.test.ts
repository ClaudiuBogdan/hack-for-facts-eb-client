import { describe, expect, it } from "vitest";

import { normalizePnrrCui } from "./pnrr-route-validation";

describe("normalizePnrrCui", () => {
  it.each([
    ["12345678", "12345678"],
    ["RO12345678", "12345678"],
    [" ro12345678 ", "12345678"],
  ])("accepts documented public CUI forms", (input, expected) => {
    expect(normalizePnrrCui(input)).toBe(expected);
  });

  it.each(["evil123", "RO 123", "12-34", "1", "12345678901"])(
    "rejects arbitrary embedded or malformed digits: %s",
    (input) => {
      expect(normalizePnrrCui(input)).toBeNull();
    },
  );
});

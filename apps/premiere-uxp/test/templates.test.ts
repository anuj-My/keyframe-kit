import { describe, expect, it } from "vitest";
import { LEGACY_TEMPLATE_NAMES, TEMPLATE_NAMES, isTemplateName } from "../src/pproAdapter";

describe("Premiere template item names", () => {
  it("uses the Keyframe Kit names", () => {
    expect(TEMPLATE_NAMES).toEqual({ adjustment: "Keyframe Kit Adjustment", text: "Keyframe Kit Text" });
  });

  it("still accepts the CacheKit names from v0.1", () => {
    expect(isTemplateName("adjustment", LEGACY_TEMPLATE_NAMES.adjustment)).toBe(true);
    expect(isTemplateName("text", "CacheKit Text")).toBe(true);
  });

  it("matches exactly, per kind", () => {
    expect(isTemplateName("adjustment", "Keyframe Kit Adjustment")).toBe(true);
    expect(isTemplateName("adjustment", "Keyframe Kit Text")).toBe(false);
    expect(isTemplateName("text", "keyframe kit text")).toBe(false);
    expect(isTemplateName("text", undefined)).toBe(false);
  });

  it("SETUP.txt tells people the same names", async () => {
    const { readFileSync } = await import("node:fs");
    const setup = readFileSync(new URL("../../../installers/SETUP.txt", import.meta.url), "utf8");
    expect(setup).toContain(TEMPLATE_NAMES.adjustment);
    expect(setup).toContain(TEMPLATE_NAMES.text);
  });
});

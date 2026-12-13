import { describe, expect, test } from "vite-plus/test";

import { roleIconPath, roleIconSvg } from "./roleIcons";

describe("role icons", () => {
  test("draws each role, whatever the case of its name", () => {
    for (const role of ["tank", "damage", "support"]) {
      expect(roleIconPath(role)).toMatch(/^M/);
      expect(roleIconPath(role.toUpperCase())).toBe(roleIconPath(role));
    }
    expect(new Set(["tank", "damage", "support"].map(roleIconPath)).size).toBe(
      3,
    );
  });

  test("draws nothing for a role it does not know", () => {
    expect(roleIconPath("flex")).toBeUndefined();
    expect(roleIconSvg("flex", "c", "FLEX")).toBe("");
  });

  test("is inline markup, with nothing to fetch", () => {
    const svg = roleIconSvg("TANK", "c-icon", "TANK");
    expect(svg).toMatch(/^<svg role="img" aria-label="TANK" class="c-icon"/);
    expect(svg).toContain('preserveAspectRatio="none"');
    expect(svg).not.toMatch(/url\(|href|\.webp/);
  });

  test("is hidden from assistive tech without a label", () => {
    const svg = roleIconSvg("support", "c", "");
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).not.toContain("role=");
  });
});

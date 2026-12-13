import { describe, expect, test } from "vite-plus/test";

import { escapeHtml, overlayCardHtml, overlayErrorHtml } from "./overlayCard";
import { heroPortraitSrc } from "./portraits";

const classes = new Proxy({} as Record<string, string>, {
  get: (_, name) => `c-${String(name)}`,
});

const hero = { key: "lucio", name: "Lúcio", role: "SUPPORT" } as const;

describe("overlayCardHtml", () => {
  test("draws the portrait, label, role icon and name", () => {
    const html = overlayCardHtml(
      { hero, perks: null, showPortrait: true, refresh: false },
      classes,
    );
    expect(html).toContain('class="c-card" data-hero="lucio"');
    expect(html).toContain(`src="${heroPortraitSrc("lucio")}"`);
    expect(html).toContain('alt="Lúcio portrait"');
    expect(html).toContain(
      'role="img" aria-label="SUPPORT" class="c-roleIcon"',
    );
    expect(html).toContain("Lúcio</span>");
    expect(html).not.toContain("c-perks");
    // The role icon is drawn inline: the portrait is the card's one fetch.
    expect(html).toContain("<svg");
    expect(html).not.toContain("url(");
  });

  test("leaves the portrait out when the link says so", () => {
    const html = overlayCardHtml(
      { hero, perks: null, showPortrait: false, refresh: false },
      classes,
    );
    expect(html).not.toContain("<img");
  });

  test("shows perks colour-coded on the classic card and named on the new one", () => {
    const perks = { minor: "Minor <b>", major: "Major & co" };
    const classic = overlayCardHtml(
      { hero, perks, showPortrait: true, refresh: false },
      classes,
    );
    expect(classic).toContain(
      '<span class="c-minorPerk">Minor &lt;b&gt;</span>',
    );
    expect(classic).toContain(
      '<span class="c-majorPerk">Major &amp; co</span>',
    );

    const refresh = overlayCardHtml(
      { hero, perks, showPortrait: true, refresh: true },
      classes,
    );
    expect(refresh).toContain(
      "<dt>Minor</dt><dd>Minor &lt;b&gt;</dd><dt>Major</dt><dd>Major &amp; co</dd>",
    );
  });

  test("escapes everything it interpolates", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });

  test("has an error card for links it cannot read", () => {
    expect(overlayErrorHtml(classes)).toContain('class="c-card c-error"');
  });
});

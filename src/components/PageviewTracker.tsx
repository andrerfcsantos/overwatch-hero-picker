"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { notePageview } from "@/lib/analytics";

/** How long to wait for the new route's title before keeping whatever is there. */
const TITLE_WAIT_MS = 1000;

/**
 * PostHog watches route changes itself, but only once it has started, which
 * is after the page has loaded and gone idle (instrumentation-client). A
 * route the visitor moves to before then is held for it here, so the one
 * they left is still counted (see `notePageview`).
 */
export default function PageviewTracker() {
  const pathname = usePathname();
  const previousPathname = useRef<string | null>(null);

  useEffect(() => {
    const previous = previousPathname.current;
    previousPathname.current = pathname;
    // The first render is the page the visitor landed on, already held.
    if (previous === null || previous === pathname) return;
    const setTitle = notePageview();
    if (!setTitle) return;

    // The router sets the new title a little after the route changes. Only a
    // title seen while still on this route is this route's: by the time the
    // visitor has moved on again, the document may show the next one's.
    const initialTitle = document.title;
    let done = false;
    const finish = (title: string) => {
      if (done) return;
      done = true;
      observer.disconnect();
      clearTimeout(fallback);
      setTitle(title);
    };
    const observer = new MutationObserver(() => {
      if (document.title && document.title !== initialTitle) {
        finish(document.title);
      }
    });
    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    const fallback = setTimeout(() => finish(document.title), TITLE_WAIT_MS);
    // Moving on again before a new title arrived keeps the one there was.
    return () => finish(initialTitle);
  }, [pathname]);

  return null;
}

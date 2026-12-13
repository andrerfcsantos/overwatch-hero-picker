/**
 * True in a browser whose page the boot script (see `DESIGN_BOOT_SCRIPT`)
 * stamped with the classic design. It runs in <head>, before any module, so
 * a module can read this as it loads to start fetching the classic design's
 * code before React has even hydrated. Always false on the server.
 */
export function isClassicAtBoot(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.design === "classic"
  );
}

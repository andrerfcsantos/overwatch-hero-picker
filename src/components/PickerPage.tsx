"use client";

import dynamic from "next/dynamic";
import { useDesign } from "@/context/DesignContext";
import { usePicker } from "@/hooks/usePicker";
import PickerSkeleton from "@/components/PickerSkeleton";
import { isClassicAtBoot } from "@/lib/bootDesign";
import PickerRefresh from "@/components/refresh/PickerRefresh";

// The classic design is no longer the default, so it is only loaded for the
// visitors on it. Those are known before React is: the boot script has
// stamped the saved design on <html>, so their download starts now.
const PickerClassic = dynamic(() => import("@/components/PickerClassic"), {
  loading: () => <PickerSkeleton />,
});
if (isClassicAtBoot()) void import("@/components/PickerClassic");

/**
 * The random hero page, in whichever design the visitor is on.
 *
 * The page's behaviour lives here, above the choice of design, so switching
 * only swaps the view: the hero on screen, the options and a shared link's
 * undo all carry over.
 */
export default function PickerPage() {
  const { design, ready } = useDesign();
  const picker = usePicker();
  // The saved design and options are only known after mount. Rendering the
  // defaults first would show one design and then swap it for the other, so
  // until then the page is its skeleton, which is also its static HTML.
  if (!ready || !picker.mounted) return <PickerSkeleton />;
  if (design === "refresh") return <PickerRefresh picker={picker} />;
  return <PickerClassic picker={picker} />;
}

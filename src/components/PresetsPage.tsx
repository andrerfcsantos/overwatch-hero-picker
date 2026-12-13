"use client";

import dynamic from "next/dynamic";
import { useDesign } from "@/context/DesignContext";
import PresetsSkeleton from "@/components/PresetsSkeleton";
import { isClassicAtBoot } from "@/lib/bootDesign";
import PresetsRefresh from "@/components/refresh/PresetsRefresh";

// Only loaded for visitors on the classic design; see PickerPage.
const PresetsContent = dynamic(() => import("@/components/PresetsContent"), {
  loading: () => <PresetsSkeleton />,
});
if (isClassicAtBoot()) void import("@/components/PresetsContent");

/** The manage presets page, in whichever design the visitor is on. */
export default function PresetsPage() {
  const { design, ready } = useDesign();
  // The saved design is only known after mount. Rendering the default first
  // would show one design and then swap it for the other, so until then the
  // page is its skeleton, which is also its static HTML.
  if (!ready) return <PresetsSkeleton />;
  return design === "refresh" ? <PresetsRefresh /> : <PresetsContent />;
}

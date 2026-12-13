"use client";

import dynamic from "next/dynamic";
import { useDesign } from "@/context/DesignContext";
import { useSquad } from "@/hooks/useSquad";
import SquadSkeleton from "@/components/SquadSkeleton";
import { isClassicAtBoot } from "@/lib/bootDesign";
import SquadRefresh from "@/components/refresh/SquadRefresh";

// Only loaded for visitors on the classic design; see PickerPage.
const SquadClassic = dynamic(() => import("@/components/SquadClassic"), {
  loading: () => <SquadSkeleton />,
});
if (isClassicAtBoot()) void import("@/components/SquadClassic");

/**
 * The squad generator, in whichever design the visitor is on.
 *
 * The page's behaviour lives here, above the choice of design, so switching
 * only swaps the view: the squad on screen, the setup and a shared link's
 * undo all carry over.
 */
export default function SquadPage() {
  const { design, ready } = useDesign();
  const squad = useSquad();
  // The saved design and setup are only known after mount. Rendering the
  // defaults first would show one design and then swap it for the other, so
  // until then the page is its skeleton, which is also its static HTML.
  if (!ready || !squad.mounted) return <SquadSkeleton />;
  if (design === "refresh") return <SquadRefresh squad={squad} />;
  return <SquadClassic squad={squad} />;
}

"use client";

import type { Squad } from "@/hooks/useSquad";
import ClassicDesignNotice from "@/components/ClassicDesignNotice";
import SquadContent from "@/components/SquadContent";
// The classic design's global styles, fetched with this view only.
import "@/components/classic.css";

/**
 * The squad generator in the classic design. Its own module so the page can
 * load it only for the visitors still on that design.
 */
export default function SquadClassic({ squad }: { squad: Squad }) {
  return (
    <>
      <ClassicDesignNotice />
      <SquadContent squad={squad} />
    </>
  );
}

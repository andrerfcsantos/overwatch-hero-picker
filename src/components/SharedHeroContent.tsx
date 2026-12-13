"use client";

import dynamic from "next/dynamic";
import { useDesign } from "@/context/DesignContext";
import { useSharedHero } from "@/hooks/useSharedHero";
import { isClassicAtBoot } from "@/lib/bootDesign";
import SharedHeroRefresh from "./refresh/SharedHeroRefresh";
import styles from "./SharedContent.module.css";

// Only loaded for visitors on the classic design; see PickerPage.
const SharedHeroClassic = dynamic(() => import("./SharedHeroClassic"), {
  loading: () => <div className={styles.container} />,
});
if (isClassicAtBoot()) void import("./SharedHeroClassic");

/**
 * The page a "Share this roll" link opens, in whichever design the visitor is
 * on. Its behaviour is `useSharedHero`, called here so that switching design
 * keeps the roll.
 */
export default function SharedHeroContent() {
  const { design, ready } = useDesign();
  const shared = useSharedHero();
  // The saved design is only known after mount; see PickerPage.
  if (!ready) return null;
  if (design === "refresh") return <SharedHeroRefresh shared={shared} />;
  return <SharedHeroClassic shared={shared} />;
}

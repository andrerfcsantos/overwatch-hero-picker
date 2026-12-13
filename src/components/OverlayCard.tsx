import { type OverlayCardData, overlayCardHtml } from "@/lib/overlayCard";
import styles from "./OverlayContent.module.css";

/**
 * The card the stream overlay draws, for the setup panel's preview. Its sizes
 * are multiples of `--u`, so it has to sit inside an element that sets it
 * (`scaled`). The markup comes from lib/overlayCard, which the overlay page
 * itself renders too, so the preview cannot drift from what OBS will show.
 */
export default function OverlayCard(props: OverlayCardData) {
  return (
    <div
      className={styles.slot}
      // Static hero data and perk names, escaped by overlayCardHtml.
      dangerouslySetInnerHTML={{ __html: overlayCardHtml(props, styles) }}
    />
  );
}

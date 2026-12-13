import { PresetIntro } from "@/components/refresh/PresetManager";
import presets from "@/components/refresh/PresetsRefresh.module.css";
import ui from "@/components/refresh/ui.module.css";
import sk from "./PageSkeleton.module.css";

/*
 * What the page puts in its static HTML, and shows until the visitor's saved
 * design and settings have been read: the page's layout with the content left
 * out. The same boxes, in the same classes, so the real page replaces it
 * without moving, and the window is not blank while the scripts load.
 *
 * Both designs are written out and CSS shows the visitor's (`only-refresh`,
 * `only-classic`, keyed on the attribute the boot script stamps on <html>),
 * because the design is only known in the browser. Nothing here reads state,
 * so the server and the first client render are the same. `inert`: it looks
 * like the page, but there is nothing to press yet.
 *
 * Placeholder styles are in PageSkeleton.module.css, shared by the three
 * pages' skeletons.
 */

export default function PresetsSkeleton() {
  return (
    <>
      <main
        className={`only-refresh ${ui.page} ${presets.app}`}
        inert
        aria-busy="true"
      >
        <section className={presets.rail}>
          <h1 className={presets.heading}>Manage presets</h1>
          <PresetIntro className={presets.intro} />
          <span className={`${ui.btn} ${presets.back}`}>
            Back to the picker
          </span>
        </section>
        <div className={presets.main}>
          <div className={presets.manager}>
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className={`${sk.block} ${sk.row}`} />
            ))}
          </div>
        </div>
      </main>

      <div
        className="only-classic w-full bg-[var(--site-bg)] text-white min-h-[85vh] px-[3%] py-4"
        inert
        aria-busy="true"
      >
        <h1 className="text-white">Manage presets</h1>
      </div>
    </>
  );
}

import { PoolEditorSkeleton } from "@/components/refresh/PoolEditor";
import heroPool from "@/components/refresh/HeroPool.module.css";
import picker from "@/components/refresh/PickerRefresh.module.css";
import presetToolbar from "@/components/refresh/PresetToolbar.module.css";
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

const placeholder = { block: sk.block, line: sk.line, tile: sk.tile };

export default function PickerSkeleton() {
  return (
    <>
      <main
        className={`only-refresh ${ui.page} ${picker.app}`}
        inert
        aria-busy="true"
      >
        <section className={picker.rail}>
          <h1 className={picker.lead}>You should play</h1>
          <div className={picker.portraitFrame}>
            <div className={`${picker.portrait} ${sk.block}`} />
          </div>
          <p className={picker.name}>
            <span className={`${sk.line} ${sk.wide}`} />
          </p>
          <div className={picker.role}>
            <span className={sk.line} />
          </div>
          <dl className={`${ui.perks} ${picker.perks}`}>
            <div>
              <dt>Minor perk</dt>
              <dd>
                <span className={sk.line} />
              </dd>
            </div>
            <div>
              <dt>Major perk</dt>
              <dd>
                <span className={sk.line} />
              </dd>
            </div>
          </dl>
          <div className={picker.actions}>
            <button type="button" className={ui.btn}>
              Reroll perks
            </button>
            <button type="button" className={ui.btn}>
              Share this roll
            </button>
          </div>
          <div className={ui.rollBar} data-roll-bar>
            <button type="button" className={ui.roll}>
              Roll a hero
              <kbd className={ui.kbd} aria-hidden="true">
                R
              </kbd>
            </button>
          </div>
          <details className={picker.settings}>
            <summary>Roll settings</summary>
          </details>
        </section>

        <div className={picker.side}>
          <section className={heroPool.pool}>
            <div className={heroPool.head}>
              <h2 className={heroPool.heading}>Hero selection</h2>
              {/* The count and the link after it, which share a line or
                  take one each as the real summary does. */}
              <div className={heroPool.summary}>
                {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- matches the live count's layout rule; inert, so never announced */}
                <span role="status">
                  <span className={sk.line} />
                </span>
                <span className={ui.link}>
                  <span className={sk.line} />
                </span>
              </div>
              <div className={heroPool.tools}>
                <button type="button" className={ui.btn}>
                  Share selection
                </button>
                <button type="button" className={ui.btn}>
                  Stream overlay
                </button>
              </div>
            </div>
            <div className={presetToolbar.dock}>
              <div className={presetToolbar.bar} />
            </div>
            <PoolEditorSkeleton rail placeholder={placeholder} />
          </section>
        </div>
      </main>

      <div
        className="only-classic w-full overflow-x-hidden bg-[#2c3e50] text-white min-h-[85vh] mb-4"
        inert
        aria-busy="true"
      >
        <div className="flex flex-col lg:flex-row w-full">
          <div className="w-full lg:w-1/4 flex flex-col px-[3%] text-center">
            <h1 className="text-white">You should play</h1>
            <button type="button" className="options-toggle">
              ⚙ Options ▸
            </button>
            <div className="result-card">
              <div className={`hero-portrait mx-auto ${sk.classicBlock}`} />
            </div>
            <button type="button" className="random-hero-button btn-orange">
              Randomize Hero
            </button>
          </div>
          <div className="w-full lg:w-3/4">
            <div className="block text-start max-[991.98px]:text-center max-[991.98px]:px-[3%] pr-[3%]">
              <h1 className="text-white max-[991.98px]:mt-[5%]">
                Filter Heroes
              </h1>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

import squad from "@/components/refresh/SquadRefresh.module.css";
import slot from "@/components/refresh/SquadSlotRefresh.module.css";
import ui from "@/components/refresh/ui.module.css";
import classicSquad from "@/components/SquadContent.module.css";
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

const SQUAD_SIZES = [1, 2, 3, 4, 5, 6];
/** The squad's size until the saved one is read. */
const DEFAULT_SQUAD_SIZE = 5;

export default function SquadSkeleton() {
  return (
    <>
      <main
        className={`only-refresh ${ui.page} ${squad.app}`}
        inert
        aria-busy="true"
      >
        <section className={squad.rail}>
          <h1 className={squad.heading}>Squad generator</h1>
          <fieldset className={squad.sizes}>
            <legend className={squad.legend}>Players</legend>
            <div className={squad.sizeRow}>
              {SQUAD_SIZES.map((size) => (
                <span key={size} className={squad.size}>
                  <span>{size}</span>
                </span>
              ))}
            </div>
          </fieldset>
          <div className={squad.options}>
            {[0, 1].map((option) => (
              <span key={option} className={ui.option}>
                <span className={`${ui.check} ${sk.block}`} />
                <span className={`${sk.line} ${sk.wide}`} />
              </span>
            ))}
          </div>
          <div className={ui.rollBar} data-roll-bar>
            <button type="button" className={ui.roll}>
              Roll the squad
              <kbd className={ui.kbd} aria-hidden="true">
                R
              </kbd>
            </button>
          </div>
        </section>

        <section className={squad.main}>
          <div className={squad.head}>
            <h2 className={squad.title}>Your squad</h2>
            <button type="button" className={ui.btn}>
              Share this squad
            </button>
            <button type="button" className={ui.btn}>
              Share this setup
            </button>
            <button type="button" className={ui.btn}>
              Copy as text
            </button>
          </div>
          <ol className={squad.slots}>
            {Array.from({ length: DEFAULT_SQUAD_SIZE }, (_, index) => (
              <li key={index} className={slot.slot}>
                <div className={slot.row}>
                  <span className={`${slot.face} ${sk.block}`} />
                  <div className={slot.who}>
                    <div className={slot.nameInput}>
                      <span className={sk.line} />
                    </div>
                    <div className={slot.result}>
                      <span className={slot.heroName}>
                        <span className={sk.line} />
                      </span>
                    </div>
                  </div>
                  <div className={slot.actions}>
                    <button type="button" className={ui.btn}>
                      Reroll
                    </button>
                    <button type="button" className={`${ui.btn} ${ui.caret}`}>
                      Selected: <span className={`${sk.line} ${sk.short}`} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <div
        className={`only-classic ${classicSquad.container}`}
        inert
        aria-busy="true"
      >
        <h1 className={classicSquad.title}>Build Your Squad</h1>
      </div>
    </>
  );
}

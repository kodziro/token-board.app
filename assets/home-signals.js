/*
  Two counts for the home page below the board (index.html). ES module, no build. Not needed by the page: if this
  file fails or is missing, everything else works the same.

  THE SWITCH: SIGNALS_ON. ON since the deploy of the new home page. OFF = no listener is added and nothing is sent.

  - board-link {from}: a press on a "Use the free board" link. from = how | pricing | features.
  - section-view {section}: the headline of a section was in view for 1 second; once per page load and section.
    section = how | ready | fullscreen | extras | faq | app | guides | tool-pages. Not for pricing (pro-view does that).

  Only these fixed words are sent, never text of the page or of the board. The address of the import below must be
  exactly the one tool.js uses: then both share one copy of the sender, and so one random ID per page load.
*/
import { send } from './tool-signals.js?v=20261121a';

const SIGNALS_ON = true;

const LINK_PLACES = ['how', 'pricing', 'features'];
const SECTIONS = ['how', 'ready', 'fullscreen', 'extras', 'faq', 'app', 'guides', 'tool-pages'];
const TICK_MS = 250, TICKS = 4; // 4 x 250 ms = 1 second in view, without a break

function countBoardLinks() {
  document.addEventListener('click', ev => {
    const link = ev.target && ev.target.closest ? ev.target.closest('a[href="#board"]') : null;
    const from = link && LINK_PLACES.find(id => link.closest('#' + id));
    if (from) send('board-link', { from });
  });
}

/** Nobody can see the page now: another tab, the board in fullscreen, or an open dialog. */
function covered() {
  return document.visibilityState === 'hidden' || !!document.fullscreenElement || !!document.webkitFullscreenElement ||
    !!document.querySelector('.tb-stage.is-expanded, dialog[open]');
}

function countSections() {
  if (typeof IntersectionObserver !== 'function') return;
  const names = new Map(), timers = new Map();
  const stop = h2 => { clearInterval(timers.get(h2)); timers.delete(h2); };
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      const h2 = e.target;
      stop(h2);
      if (!names.has(h2) || !e.isIntersecting || e.intersectionRatio < 0.49) continue;
      let seen = 0;
      timers.set(h2, setInterval(() => {
        seen = covered() ? 0 : seen + 1;
        if (seen < TICKS) return;
        stop(h2);
        io.unobserve(h2);
        send('section-view', { section: names.get(h2) });
        names.delete(h2);
      }, TICK_MS));
    }
  }, { rootMargin: '-59px 0px 0px 0px', threshold: 0.5 }); // 59 px = the header; half of the headline is enough
  for (const id of SECTIONS) {
    const el = document.getElementById(id);
    const h2 = el && (el.tagName === 'H2' ? el : el.querySelector('h2'));
    if (h2) { names.set(h2, id); io.observe(h2); }
  }
}

if (SIGNALS_ON) { countBoardLinks(); countSections(); }

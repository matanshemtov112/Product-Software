import type { Map as LeafletMap } from "leaflet";

/**
 * מפה שלא "תופסת" את הגלילה של הדף:
 * - במחשב: גלגלת רגילה גוללת את הדף. Ctrl (או ⌘) + גלגלת מגדילה את המפה, ומופיע רמז.
 * - בטלפון: גרירה באצבע אחת גוללת את הדף. הקשה על המפה מפעילה אותה (הזזה), ושתי אצבעות מגדילות תמיד.
 *   ההקשה הראשונה רק מפעילה, בלי להוסיף נקודה או עיגול.
 */
export function gentleMap(m: LeafletMap, box: HTMLElement): void {
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  m.scrollWheelZoom.disable();

  const hint = document.createElement("div");
  hint.dir = "rtl";
  hint.style.cssText =
    "position:absolute;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;" +
    "background:rgba(43,33,24,.45);color:#fff;font:500 15px Rubik,system-ui,sans-serif;text-align:center;" +
    "padding:16px;pointer-events:none;opacity:0;transition:opacity .2s";
  box.appendChild(hint);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (text: string) => {
    hint.textContent = text;
    hint.style.opacity = "1";
    clearTimeout(timer);
    timer = setTimeout(() => (hint.style.opacity = "0"), 1400);
  };

  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  box.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        // Ctrl + גלגלת: הגדלה של המפה (ולא של כל הדף), סביב מיקום העכבר
        e.preventDefault();
        const point = m.mouseEventToContainerPoint(e);
        const zoom = m.getZoom() + (e.deltaY < 0 ? 1 : -1);
        m.setZoomAround(point, Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), zoom)));
      } else {
        show(isMac ? "כדי להגדיל את המפה: ⌘ + גלילה" : "כדי להגדיל את המפה: Ctrl + גלילה");
      }
    },
    { passive: false },
  );

  if (!touch) return;

  // בטלפון: המפה נעולה לגרירה עד הקשה, כדי שאפשר יהיה לגלול את הדף מעליה
  m.dragging.disable();
  box.style.touchAction = "pan-y pinch-zoom";
  let active = false;
  const lock = () => {
    active = false;
    m.dragging.disable();
    box.style.touchAction = "pan-y pinch-zoom";
  };
  box.addEventListener(
    "touchmove",
    (e) => {
      if (!active && e.touches.length === 1) show("הקישו על המפה כדי להזיז אותה");
    },
    { passive: true },
  );
  // הקשה מחוץ למפה נועלת אותה שוב, והדף נגלל כרגיל
  document.addEventListener(
    "touchstart",
    (e) => {
      if (active && !box.contains(e.target as Node)) lock();
    },
    { passive: true },
  );
  // ההקשה הראשונה רק מפעילה את המפה: נעצרת לפני שמגיעה לאזור או למפה, כך שלא נוסף עיגול או נקודה
  box.addEventListener(
    "click",
    (e) => {
      if (active) return;
      e.stopPropagation();
      active = true;
      m.dragging.enable();
      box.style.touchAction = "none";
      show("המפה פעילה: אפשר להזיז ולסמן");
    },
    { capture: true },
  );
}

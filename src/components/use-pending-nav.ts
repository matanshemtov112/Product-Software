"use client";

import { type MouseEvent, useEffect, useRef } from "react";

/**
 * סימון מיידי בתפריט הצד: העמוד הפעיל מסומן לפי הכתובת, ולכן הסימון עובר רק כשהעמוד החדש נטען
 * (במחשב מקומי זה יכול לקחת כמה שניות). כאן הקישור שנלחץ מקבל את הסימון כבר בלחיצה,
 * והסימון הישן יורד, עד שהכתובת מתחלפת. העיצוב ב-globals.css ([data-navigating], [data-pending]).
 * location: הכתובת הנוכחית (נתיב + פרמטרים) כדי לנקות את הסימון הזמני כשהעמוד מתחלף.
 */
export function usePendingNav(location: string) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    nav.removeAttribute("data-navigating");
    nav.querySelectorAll("[data-pending]").forEach((a) => a.removeAttribute("data-pending"));
  }, [location]);

  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    // לחיצה לפתיחה בלשונית חדשה לא מחליפה את העמוד הנוכחי
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as HTMLElement).closest("a");
    const nav = ref.current;
    if (!link || !nav || link.target === "_blank") return;
    const url = new URL(link.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname + url.search === window.location.pathname + window.location.search) return;
    nav.querySelectorAll("[data-pending]").forEach((a) => a.removeAttribute("data-pending"));
    link.setAttribute("data-pending", "");
    nav.setAttribute("data-navigating", "");
  };

  return { ref, onClickCapture };
}

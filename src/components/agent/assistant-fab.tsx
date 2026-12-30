"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { setSaliHidden } from "@/lib/agent/sali-actions";
import { Sali, SALI_NAME } from "./sali";

const SEEN_KEY = "sali:hello";
const POS_KEY = "sali:pos";
/** גודל הכפתור העגול ומרווח מהקצה */
const SIZE = 64;
const EDGE = 12;
/** מכמה פיקסלים של תזוזה זו גרירה ולא לחיצה */
const DRAG_PX = 6;

/** המיקום נשמר כחלק מהמסך (0 עד 1), כדי שיישאר במקום הגיוני גם כשהחלון משנה גודל */
interface Pos {
  x: number;
  y: number;
}

function readPos(): Pos | null {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Pos;
    return typeof p.x === "number" && typeof p.y === "number" ? clampPos(p) : null;
  } catch {
    return null;
  }
}

function clampPos(p: Pos): Pos {
  return { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
}

function toPixels(p: Pos) {
  const w = window.innerWidth - SIZE - EDGE * 2;
  const h = window.innerHeight - SIZE - EDGE * 2;
  return {
    left: EDGE + p.x * Math.max(0, w),
    top: EDGE + p.y * Math.max(0, h),
  };
}

function fromPixels(left: number, top: number): Pos {
  const w = Math.max(1, window.innerWidth - SIZE - EDGE * 2);
  const h = Math.max(1, window.innerHeight - SIZE - EDGE * 2);
  return clampPos({ x: (left - EDGE) / w, y: (top - EDGE) / h });
}

/**
 * סלי, הכפתור הצף של העוזר החכם. לחיצה פותחת את העוזר; גרירה (עכבר או אצבע) מזיזה אותו לכל מקום במסך,
 * והמיקום נשמר בדפדפן. גם מהמקלדת: מיקוד על סלי וחיצים מזיזים אותו. כפתור ✕ קטן מכבה אותו (אפשר להחזיר בהגדרות).
 */
export function AssistantFab({
  href,
  hello,
  settingsHref,
  off = false,
}: {
  href: string;
  hello: string;
  settingsHref: string;
  /** המשתמש כיבה את סלי בהגדרות */
  off?: boolean;
}) {
  const pathname = usePathname();
  const [greet, setGreet] = useState(false);
  // ברירת מחדל: הפינה השמאלית התחתונה
  const [pos, setPos] = useState<Pos>({ x: 0, y: 1 });
  const [px, setPx] = useState<{ left: number; top: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [toast, setToast] = useState(false);
  const justDragged = useRef(false);

  const place = useCallback((p: Pos) => setPx(toPixels(p)), []);

  useEffect(() => {
    const saved = readPos();
    const start = saved ?? { x: 0, y: 1 };
    setPos(start);
    place(start);
    const onResize = () => setPx(toPixels(readPos() ?? start));
    window.addEventListener("resize", onResize);

    let t: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!sessionStorage.getItem(SEEN_KEY)) {
        sessionStorage.setItem(SEEN_KEY, "1");
        setGreet(true);
        t = setTimeout(() => setGreet(false), 6000);
      }
    } catch {
      // אחסון חסום: בלי ברכת פתיחה
    }
    return () => {
      window.removeEventListener("resize", onResize);
      if (t) clearTimeout(t);
    };
  }, [place]);

  const savePos = (p: Pos) => {
    setPos(p);
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(p));
    } catch {
      // לא נשמר: יחזור לפינה ברענון הבא
    }
  };

  const pxRef = useRef(px);
  pxRef.current = px;

  // הגרירה מקשיבה לחלון כולו, כדי שתזוזה מהירה של העכבר או האצבע לא "תאבד" את סלי
  const onPointerDown = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || !pxRef.current) return;
    const start = pxRef.current;
    const d = {
      dx: e.clientX - start.left,
      dy: e.clientY - start.top,
      sx: e.clientX,
      sy: e.clientY,
      moved: false,
    };
    const move = (ev: globalThis.PointerEvent) => {
      if (!d.moved) {
        if (Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) < DRAG_PX) return;
        d.moved = true;
        setDragging(true);
        setGreet(false);
      }
      ev.preventDefault();
      const left = Math.min(window.innerWidth - SIZE - EDGE, Math.max(EDGE, ev.clientX - d.dx));
      const top = Math.min(window.innerHeight - SIZE - EDGE, Math.max(EDGE, ev.clientY - d.dy));
      setPx({ left, top });
      pxRef.current = { left, top };
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!d.moved) return;
      justDragged.current = true;
      setDragging(false);
      const now = pxRef.current;
      if (now) savePos(fromPixels(now.left, now.top));
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLAnchorElement>) => {
    const step = e.shiftKey ? 0.15 : 0.04;
    const moves: Record<string, Pos> = {
      ArrowLeft: { x: pos.x - step, y: pos.y },
      ArrowRight: { x: pos.x + step, y: pos.y },
      ArrowUp: { x: pos.x, y: pos.y - step },
      ArrowDown: { x: pos.x, y: pos.y + step },
    };
    const next = moves[e.key];
    if (!next) return;
    e.preventDefault();
    const p = clampPos(next);
    savePos(p);
    place(p);
  };

  const hide = async () => {
    setHidden(true);
    setToast(true);
    setTimeout(() => setToast(false), 7000);
    await setSaliHidden(true);
  };

  // בעמוד העוזר עצמו אין צורך בכפתור, ובבדיקת חשבונית יש שורת פעולות דביקה בתחתית
  const offPage = pathname === href || /^\/customer\/invoices\/[^/]+$/.test(pathname);

  if (toast) {
    return (
      <p
        role="status"
        className="fixed bottom-4 left-4 z-30 max-w-xs rounded-2xl border border-border bg-surface px-4 py-3 text-sm shadow-sm print:hidden"
      >
        {SALI_NAME} הוסתר. העוזר עדיין בתפריט, ואפשר להחזיר את {SALI_NAME} ב
        <Link href={settingsHref} className="font-medium text-accent-text underline">
          הגדרות
        </Link>
        .
      </p>
    );
  }
  if (off || hidden || offPage || !px) return null;

  // הבועה נפתחת לצד שיש בו מקום
  const bubbleOnRight = pos.x < 0.5;
  const bubbleUp = pos.y > 0.15;

  return (
    <div
      className="group fixed z-30 print:hidden"
      style={{ left: px.left, top: px.top, width: SIZE, height: SIZE }}
      data-assistant-fab
    >
      <Link
        href={href}
        aria-label={`${SALI_NAME}, העוזר החכם: ${hello}. אפשר לגרור, או להזיז עם החיצים`}
        onClick={(e) => {
          if (justDragged.current) {
            e.preventDefault();
            justDragged.current = false;
          }
        }}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onDragStart={(e) => e.preventDefault()}
        style={{ touchAction: "none" }}
        className={`sali-bob flex h-16 w-16 items-center justify-center rounded-full bg-ink shadow-[0_6px_16px_rgba(13,43,47,0.28)] ring-4 ring-background transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-accent ${dragging ? "scale-110 cursor-grabbing" : "cursor-grab"}`}
      >
        <Sali mood={greet || dragging ? "happy" : "normal"} size={52} />
      </Link>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute w-max max-w-[60vw] rounded-2xl border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground shadow-sm transition-opacity ${bubbleOnRight ? "left-[72px]" : "right-[72px]"} ${bubbleUp ? "bottom-2" : "top-2"} ${greet && !dragging ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"} ${dragging ? "!opacity-0" : ""}`}
      >
        {hello}
      </span>
      <button
        type="button"
        onClick={hide}
        aria-label={`להסתיר את ${SALI_NAME} מהמסך`}
        title={`להסתיר את ${SALI_NAME}`}
        className={`absolute -top-1 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface text-xs text-muted shadow-sm opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 ${bubbleOnRight ? "-right-1" : "-left-1"} ${dragging ? "hidden" : ""} [@media(hover:none)]:hidden`}
      >
        ✕
      </button>
    </div>
  );
}

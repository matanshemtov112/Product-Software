"use client";

import "leaflet/dist/leaflet.css";
import { gentleMap } from "@/components/map/gentle-map";
import type { Layer, Map as LeafletMap } from "leaflet";
import { useActionState, useEffect, useRef, useState } from "react";
import { FormError, Input, SubmitButton } from "@/components/form";
import { PlaceSearch, type PlaceHit } from "@/components/map/place-search";
import { pinIcon } from "@/components/map/pin-icon";
import {
  DEFAULT_RADIUS_KM,
  ISRAEL_CENTER,
  MAX_POLYGON_POINTS,
  MAX_RADIUS_KM,
  MIN_POLYGON_POINTS,
  MIN_RADIUS_KM,
  polygonBounds,
  type Circle,
  type Point,
} from "@/lib/geo";
import { areaTermsText, WEEK_DAYS } from "@/lib/terms";
import { saveDeliveryAreas } from "./actions";

export interface Area extends Circle {
  label: string;
  shape?: "CIRCLE" | "POLYGON";
  /** קודקודי אזור משורטט: [[lat, lng], ...] */
  polygon?: [number, number][] | null;
  deliveryDays?: string | null;
  orderCutoff?: string | null;
  deliveryNote?: string | null;
}

const AREA = "#3f6212";
/** כמו בשרת (actions.ts) */
const MAX_AREAS = 30;
const SELECTED = "#ff7a59";

type Mode = "circle" | "draw";

/**
 * מפת אזורי החלוקה של הספק. הספק בוחר איך לסמן כל אזור:
 * עיגול: לחיצה על המפה (או חיפוש עיר) מוסיפה עיגול, והרדיוס נקבע לכל עיגול בנפרד.
 * שרטוט בקווים: כל לחיצה מוסיפה נקודה, ו"סיום השרטוט" סוגר את האזור.
 */
export function AreaMap({
  initial,
  canEdit,
  home,
}: {
  initial: Area[];
  canEdit: boolean;
  /** מיקום הספק עצמו, מוצג כסיכה לעזרה בסימון */
  home?: Point | null;
}) {
  const [areas, setAreas] = useState<Area[]>(initial);
  const [selected, setSelected] = useState<number | null>(initial.length ? 0 : null);
  const [mode, setMode] = useState<Mode>("circle");
  const [draft, setDraft] = useState<[number, number][]>([]);
  // מחיקה עם אישור בתוך הדף; השינוי נשמר רק בלחיצה על "שמירת האזורים"
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => setConfirmDelete(false), [selected]);
  const [state, action, pending] = useActionState(saveDeliveryAreas, {});
  const [dirty, setDirty] = useState(false);
  // "יש שינויים שלא נשמרו" נעלם רק אחרי שמירה שהצליחה
  useEffect(() => {
    if (state.saved) setDirty(false);
  }, [state]);

  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const shapes = useRef<Layer[]>([]);
  const draftLayers = useRef<Layer[]>([]);
  // ה-handler של לחיצה על המפה נוצר פעם אחת, ולכן קורא את הערכים העדכניים דרך ref
  const canEditRef = useRef(canEdit);
  const modeRef = useRef<Mode>("circle");
  modeRef.current = mode;

  const update = (next: Area[], select: number | null = selected) => {
    setAreas(next);
    setSelected(select);
    setDirty(true);
  };

  const add = (area: Area) => {
    setAreas((current) => {
      if (current.length >= MAX_AREAS) return current;
      setSelected(current.length);
      return [...current, area];
    });
    setDirty(true);
  };

  // יצירת המפה פעם אחת (Leaflet עובד רק בדפדפן)
  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      leaflet.current = L;
      // בלי אזורים: המפה נפתחת סביב המיקום של הספק, ואם אין, על כל הארץ
      const start = home ?? ISRAEL_CENTER;
      const m = L.map(box.current, { center: [start.lat, start.lng], zoom: home ? 10 : 7 });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      gentleMap(m, box.current);
      m.on("click", (e) => {
        if (!canEditRef.current) return;
        if (modeRef.current === "draw") {
          setDraft((d) => (d.length >= MAX_POLYGON_POINTS ? d : [...d, [e.latlng.lat, e.latlng.lng]]));
          return;
        }
        add({ label: "אזור על המפה", lat: e.latlng.lat, lng: e.latlng.lng, radiusKm: DEFAULT_RADIUS_KM });
      });
      if (home) {
        L.marker([home.lat, home.lng], { icon: pinIcon(L, "#0d2b2f"), interactive: false, keyboard: false })
          .addTo(m)
          .bindTooltip("המיקום שלכם");
      }
      map.current = m;
      // סיבוב טלפון או שינוי גודל חלון: המפה מתאימה את עצמה, בלי אזורים אפורים
      new ResizeObserver(() => m.invalidateSize()).observe(box.current);
      setAreas((a) => [...a]); // ציור ראשון של העיגולים הקיימים
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ציור העיגולים מחדש בכל שינוי
  useEffect(() => {
    const L = leaflet.current;
    const m = map.current;
    if (!L || !m) return;
    for (const s of shapes.current) s.remove();
    shapes.current = areas.map((a, i) => {
      const color = i === selected ? SELECTED : AREA;
      const style = { color, weight: 2, fillOpacity: 0.15 };
      const c = (
        a.shape === "POLYGON" && a.polygon
          ? L.polygon(a.polygon, style)
          : L.circle([a.lat, a.lng], { ...style, radius: a.radiusKm * 1000 })
      )
        .addTo(m)
        .bindTooltip(areaLabel(a));
      c.on("click", (e) => {
        // בזמן שרטוט, לחיצה בתוך אזור קיים מוסיפה נקודה ולא בוחרת אותו
        if (modeRef.current === "draw") return;
        L.DomEvent.stopPropagation(e);
        setSelected(i);
      });
      return c;
    });
  }, [areas, selected]);

  // כשהעיגולים נטענים בפעם הראשונה, המפה מתמקדת בהם
  // מתמקדים רק באזורים שנטענו מהשרת; אזור חדש שנוסף לא מזיז את המפה
  const fitted = useRef(initial.length === 0);
  useEffect(() => {
    const L = leaflet.current;
    if (fitted.current || !L || !map.current || shapes.current.length === 0) return;
    fitted.current = true;
    map.current.fitBounds(L.featureGroup(shapes.current).getBounds(), { padding: [20, 20] });
  }, [areas]);

  // השרטוט שבתהליך: קווים בין הנקודות ונקודה בכל קודקוד
  useEffect(() => {
    const L = leaflet.current;
    const m = map.current;
    if (!L || !m) return;
    for (const l of draftLayers.current) l.remove();
    draftLayers.current = [];
    if (draft.length === 0) return;
    const line = L.polyline(draft, { color: SELECTED, weight: 2, dashArray: "6 6" }).addTo(m);
    const dots = draft.map((p, i) =>
      L.circleMarker(p, { radius: i === 0 ? 7 : 5, color: SELECTED, weight: 2, fillColor: "#fff", fillOpacity: 1 })
        .addTo(m)
        .on("click", (e) => {
          // לחיצה על הנקודה הראשונה סוגרת את האזור
          L.DomEvent.stopPropagation(e);
          if (i === 0) finishDraw();
        }),
    );
    draftLayers.current = [line, ...dots];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const finishDraw = () => {
    if (draft.length < MIN_POLYGON_POINTS) return;
    const bounds = polygonBounds(draft.map(([lat, lng]) => ({ lat, lng })));
    add({ label: "אזור משורטט", shape: "POLYGON", polygon: draft, ...bounds });
    setDraft([]);
    setMode("circle");
  };

  const switchMode = (next: Mode) => {
    setDraft([]);
    setMode(next);
  };

  const choose = (hit: PlaceHit) => {
    map.current?.setView([hit.lat, hit.lng], mode === "draw" ? 12 : 11);
    // בשרטוט, החיפוש רק מקרב את המפה; בעיגול הוא גם מוסיף אזור סביב המקום
    if (canEdit && mode === "circle")
      add({ label: hit.label, lat: hit.lat, lng: hit.lng, radiusKm: DEFAULT_RADIUS_KM });
  };

  const current = selected !== null ? areas[selected] : null;
  const setField = (field: "deliveryDays" | "orderCutoff" | "deliveryNote", value: string | null) =>
    update(areas.map((a, i) => (i === selected ? { ...a, [field]: value } : a)));

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex flex-col gap-2">
          <div role="radiogroup" aria-label="איך לסמן אזור" className="flex flex-wrap gap-2 text-sm">
            {(
              [
                ["circle", "◯ עיגול לפי רדיוס"],
                ["draw", "✎ שרטוט בקווים"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={mode === key}
                onClick={() => switchMode(key)}
                className={`rounded-full border px-4 py-1.5 ${mode === key ? "border-ink bg-ink text-ink-foreground" : "border-border hover:bg-sand"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === "draw" && (
            <div className="flex flex-wrap items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm">
              <span>
                {/* טקסט באורך קבוע, כדי שהמפה לא תזוז באמצע השרטוט */}
                לחצו על המפה נקודה אחרי נקודה מסביב לאזור ({draft.length} נקודות, לפחות {MIN_POLYGON_POINTS}). לסיום:
                הנקודה הראשונה או הכפתור.
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  onClick={finishDraw}
                  disabled={draft.length < MIN_POLYGON_POINTS}
                  className="rounded-full bg-accent px-3 py-1 font-medium text-accent-ink disabled:opacity-50"
                >
                  סיום השרטוט
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => d.slice(0, -1))}
                  disabled={draft.length === 0}
                  className="rounded-full border border-border bg-surface px-3 py-1 disabled:opacity-50"
                >
                  ביטול נקודה אחרונה
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("circle")}
                  className="rounded-full border border-border bg-surface px-3 py-1"
                >
                  ביטול
                </button>
              </span>
            </div>
          )}
        </div>
      )}
      <PlaceSearch
        onChoose={choose}
        placeholder={mode === "draw" ? "חיפוש מקום כדי לקרב את המפה" : "חיפוש עיר או יישוב, למשל: רמת גן"}
      />

      <div ref={box} className="h-[28rem] w-full overflow-hidden rounded-lg border border-border" dir="ltr" />
      <p className="-mt-2 text-xs text-muted">
        {canEdit
          ? mode === "draw"
            ? "כל לחיצה על המפה מוסיפה נקודה לאזור. אפשר לקרב ולהזיז את המפה בזמן השרטוט."
            : "לחיצה על המפה מוסיפה עיגול במקום שלחצתם. חיפוש עיר מוסיף עיגול סביב העיר. לחיצה על אזור בוחרת אותו לעריכה."
          : "רק מנהל יכול לשנות את אזורי החלוקה."}
      </p>

      {current && selected !== null && (
        <div className="flex flex-col gap-3 rounded-md border border-border p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
              <span className="text-muted">שם האזור</span>
              <Input
                value={current.label}
                maxLength={60}
                disabled={!canEdit}
                onChange={(e) => update(areas.map((a, i) => (i === selected ? { ...a, label: e.target.value } : a)))}
              />
            </label>
            {canEdit &&
              (confirmDelete ? (
                <span className="flex items-center gap-2 text-sm">
                  <span>למחוק את האזור?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      update(
                        areas.filter((_, i) => i !== selected),
                        null,
                      );
                    }}
                    className="rounded-full bg-danger px-3 py-1 font-medium text-white"
                  >
                    כן, למחוק
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-full border border-border px-3 py-1"
                  >
                    ביטול
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="rounded-md px-3 py-2 text-sm text-danger hover:bg-accent-soft"
                >
                  מחיקת האזור
                </button>
              ))}
          </div>
          {current.shape === "POLYGON" ? (
            <p className="text-sm text-muted">
              אזור משורטט ({current.polygon?.length ?? 0} נקודות). כדי לשנות את הצורה, מחקו אותו ושרטטו מחדש.
            </p>
          ) : (
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted">רדיוס: {current.radiusKm} ק״מ סביב הנקודה</span>
              <input
                type="range"
                min={MIN_RADIUS_KM}
                max={MAX_RADIUS_KM}
                step={1}
                value={current.radiusKm}
                disabled={!canEdit}
                onChange={(e) =>
                  update(areas.map((a, i) => (i === selected ? { ...a, radiusKm: Number(e.target.value) } : a)))
                }
                className="accent-accent"
                dir="ltr"
              />
            </label>
          )}
          <fieldset className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
            <legend className="font-semibold">תנאי אספקה באזור הזה (לא חובה)</legend>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-muted">ימי אספקה:</span>
              {WEEK_DAYS.map((d) => {
                const days = current.deliveryDays ? current.deliveryDays.split(",") : [];
                const on = days.includes(d);
                return (
                  <label key={d} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!canEdit}
                      aria-label={`יום ${d}׳`}
                      onChange={() => {
                        const next = on ? days.filter((x) => x !== d) : [...days, d];
                        const ordered = WEEK_DAYS.filter((w) => next.includes(w)).join(",");
                        setField("deliveryDays", ordered || null);
                      }}
                    />
                    {d}׳
                  </label>
                );
              })}
            </div>
            <label className="flex flex-wrap items-center gap-2">
              <span className="text-muted">הזמנה עד השעה</span>
              <input
                type="time"
                value={current.orderCutoff ?? ""}
                disabled={!canEdit}
                onChange={(e) => setField("orderCutoff", e.target.value || null)}
                className="rounded-md border border-border bg-surface px-2 py-1"
                dir="ltr"
                aria-label="שעת סגירת הזמנות"
              />
              <span className="text-muted">מגיעה באספקה הבאה</span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-muted">הערה ללקוחות באזור (למשל: אספקה עד 12:00)</span>
              <input
                value={current.deliveryNote ?? ""}
                maxLength={120}
                disabled={!canEdit}
                onChange={(e) => setField("deliveryNote", e.target.value || null)}
                className="rounded-md border border-border bg-surface px-3 py-2"
                aria-label="הערת אספקה"
              />
            </label>
            <p className="text-xs text-muted">
              הלקוח באזור יראה: {areaTermsText(current) ?? "לא מולאו תנאים, אז יוצגו תנאי האספקה הכלליים מהפרופיל."}
            </p>
          </fieldset>
        </div>
      )}

      <div className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">
          האזורים שלכם ({areas.length}){areas.length >= MAX_AREAS && ` · הגעתם למקסימום של ${MAX_AREAS} אזורים`}
        </span>
        {areas.length === 0 ? (
          <p className="text-muted">עוד לא סימנתם אזורים. עד שתסמנו, ההשוואות משתמשות באזורים הכלליים של החשבון.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {areas.map((a, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(i);
                    const L = leaflet.current;
                    if (L && a.shape === "POLYGON" && a.polygon) map.current?.fitBounds(L.latLngBounds(a.polygon));
                    else map.current?.setView([a.lat, a.lng], 10);
                  }}
                  className={`rounded-md border px-3 py-1 ${i === selected ? "border-danger text-danger" : "border-border"}`}
                >
                  {areaLabel(a)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {canEdit && (
        <form action={action} className="flex items-center gap-4">
          <input type="hidden" name="areas" value={JSON.stringify(areas)} />
          <SubmitButton pending={pending}>שמירת האזורים</SubmitButton>
          {state.saved && !dirty && (
            <span className="text-sm text-good">נשמר. ההשוואות מתעדכנות לפי האזורים החדשים.</span>
          )}
          {dirty && <span className="text-sm text-muted">יש שינויים שלא נשמרו</span>}
        </form>
      )}
      <FormError message={state.error} />
    </div>
  );
}

function areaLabel(a: Area) {
  return a.shape === "POLYGON" ? `${a.label} · משורטט` : `${a.label} · ${a.radiusKm} ק״מ`;
}

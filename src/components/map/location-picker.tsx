"use client";

import "leaflet/dist/leaflet.css";
import { gentleMap } from "@/components/map/gentle-map";
import type { Map as LeafletMap, Marker } from "leaflet";
import { useActionState, useEffect, useRef, useState } from "react";
import { FormError, SubmitButton } from "@/components/form";
import { ISRAEL_CENTER, type Point } from "@/lib/geo";
import { PlaceSearch } from "./place-search";
import { pinIcon } from "./pin-icon";

export interface LocationState {
  error?: string;
  saved?: boolean;
}

/**
 * בחירת מיקום על המפה: חיפוש כתובת, לחיצה על המפה, גרירת הסיכה או "המיקום שלי".
 * נשמר דרך action שמקבל lat, lng ו-address.
 */
export function LocationPicker({
  initial,
  initialAddress,
  action: save,
  canEdit = true,
  hint,
}: {
  initial: Point | null;
  initialAddress?: string | null;
  action: (state: LocationState, form: FormData) => Promise<LocationState>;
  canEdit?: boolean;
  hint?: string;
}) {
  const [point, setPoint] = useState<Point | null>(initial);
  const [address, setAddress] = useState(initialAddress ?? "");
  const [dirty, setDirty] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [state, action, pending] = useActionState(save, {});
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const canEditRef = useRef(canEdit);
  useEffect(() => {
    if (state.saved) setDirty(false);
  }, [state]);

  const place = (p: Point, label?: string) => {
    setPoint(p);
    // סיכה שהוזזה ידנית: הכתובת מהחיפוש כבר לא נכונה
    setAddress(label ?? "");
    setDirty(true);
  };

  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      leaflet.current = L;
      const start = initial ?? ISRAEL_CENTER;
      const m = L.map(box.current, { center: [start.lat, start.lng], zoom: initial ? 15 : 7 });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      gentleMap(m, box.current);
      m.on("click", (e) => {
        if (canEditRef.current) place({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      map.current = m;
      new ResizeObserver(() => m.invalidateSize()).observe(box.current);
      setPoint((p) => (p ? { ...p } : p)); // ציור ראשון של הסיכה
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // הסיכה זזה אחרי כל שינוי
  useEffect(() => {
    const L = leaflet.current;
    const m = map.current;
    if (!L || !m || !point) return;
    if (!marker.current) {
      marker.current = L.marker([point.lat, point.lng], { icon: pinIcon(L), draggable: canEditRef.current }).addTo(m);
      marker.current.on("dragend", () => {
        const ll = marker.current!.getLatLng();
        place({ lat: ll.lat, lng: ll.lng });
      });
    } else marker.current.setLatLng([point.lat, point.lng]);
  }, [point]);

  const useMyLocation = () => {
    if (!navigator.geolocation) return setGeoError("הדפדפן לא תומך באיתור מיקום.");
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        place(p);
        map.current?.setView([p.lat, p.lng], 16);
      },
      () => {
        setLocating(false);
        setGeoError("לא הצלחנו לאתר את המיקום. אפשר לחפש כתובת או ללחוץ על המפה.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {canEdit && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <PlaceSearch
              onChoose={(h) => {
                place({ lat: h.lat, lng: h.lng }, h.full.split(",").slice(0, 3).join(",").trim());
                map.current?.setView([h.lat, h.lng], 16);
              }}
            />
          </div>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="shrink-0 rounded-md border border-border px-4 py-2 text-sm hover:bg-accent-soft"
          >
            {locating ? "מאתר..." : "📍 המיקום שלי עכשיו"}
          </button>
        </div>
      )}
      {geoError && <p className="text-sm text-danger">{geoError}</p>}
      <div ref={box} className="h-72 w-full overflow-hidden rounded-lg border border-border" dir="ltr" />
      <p className="-mt-1 text-xs text-muted">
        {hint ?? "אפשר לחפש כתובת, ללחוץ על המפה במקום המדויק, או לגרור את הסיכה."}
      </p>
      {canEdit && (
        <form action={action} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="lat" value={point?.lat ?? ""} />
          <input type="hidden" name="lng" value={point?.lng ?? ""} />
          <input type="hidden" name="address" value={address} />
          <SubmitButton pending={pending}>שמירת המיקום</SubmitButton>
          {state.saved && !dirty && <span className="text-sm text-good">המיקום נשמר.</span>}
          {dirty && point && <span className="text-sm text-muted">יש שינוי שלא נשמר</span>}
        </form>
      )}
      <FormError message={state.error} />
    </div>
  );
}

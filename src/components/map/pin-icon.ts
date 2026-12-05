import type * as Leaflet from "leaflet";

/** סיכה על המפה בצבעי האתר, בלי קבצי תמונה של Leaflet (שלא נטענים טוב אחרי בנייה) */
export function pinIcon(L: typeof Leaflet, color = "#c2410c") {
  return L.divIcon({
    className: "",
    iconSize: [28, 36],
    iconAnchor: [14, 34],
    html: `<svg width="28" height="36" viewBox="0 0 28 36" aria-hidden="true"><path d="M14 1C7 1 1.5 6.4 1.5 13.3 1.5 22.5 14 35 14 35s12.5-12.5 12.5-21.7C26.5 6.4 21 1 14 1z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="4.5" fill="#fff"/></svg>`,
  });
}

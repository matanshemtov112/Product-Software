"use client";

import { useState } from "react";
import { Input } from "@/components/form";

export interface PlaceHit {
  label: string;
  full: string;
  lat: number;
  lng: number;
}

/** חיפוש עיר או כתובת בישראל דרך השרת (/api/geocode). בחירה בתוצאה מעבירה אותה ל-onChoose */
export function PlaceSearch({
  onChoose,
  placeholder = "חיפוש עיר או כתובת, למשל: הרצל 10 חיפה",
}: {
  onChoose: (hit: PlaceHit) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const search = async () => {
    if (query.trim().length < 2) return;
    setSearching(true);
    setError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
      const data = (await res.json()) as { hits?: PlaceHit[]; error?: string };
      if (!res.ok) {
        setHits(null);
        setError(data.error ?? "החיפוש לא הצליח. נסו שוב.");
      } else setHits(data.hits ?? []);
    } catch {
      setHits(null);
      setError("החיפוש לא הצליח. בדקו את החיבור לאינטרנט.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="relative flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1 [&>input]:w-full">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                search();
              }
            }}
            placeholder={placeholder}
            aria-label="חיפוש כתובת"
          />
        </div>
        <button
          type="button"
          onClick={search}
          disabled={searching}
          className="shrink-0 rounded-md border border-border px-4 text-sm hover:bg-accent-soft"
        >
          {searching ? "מחפש..." : "חיפוש"}
        </button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {hits && (
        <ul className="absolute top-full z-[1000] mt-1 w-full rounded-md border border-border bg-surface text-sm shadow-lg">
          {hits.length === 0 ? (
            <li className="px-3 py-2 text-muted">לא נמצא. נסו לכתוב אחרת, למשל רק את שם העיר.</li>
          ) : (
            hits.map((h) => (
              <li key={`${h.lat},${h.lng}`}>
                <button
                  type="button"
                  onClick={() => {
                    setHits(null);
                    setQuery("");
                    onChoose(h);
                  }}
                  className="block w-full px-3 py-2 text-start hover:bg-accent-soft"
                >
                  <span className="font-medium">{h.label}</span>
                  <span className="block truncate text-xs text-muted">{h.full}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

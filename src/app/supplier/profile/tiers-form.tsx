"use client";

import { useActionState, useEffect, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { FormError, SubmitButton } from "@/components/form";
import { MAX_TIERS, PRESET_TIER_STARTS, TIER_STARTS, isRangeName, tierRangeLabel } from "@/lib/supplier/tiers";
import { saveTiers } from "../actions";

interface Row {
  key: string;
  id: string;
  name: string;
  min: string;
}

const input =
  "min-w-0 rounded-md border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft";

export function TiersForm({ initial }: { initial: { id: string; name: string; min: number }[] }) {
  const [state, action, pending] = useActionState(saveTiers, {});
  const [rows, setRows] = useState<Row[]>(() =>
    initial.length
      ? initial.map((t) => ({ key: t.id, id: t.id, name: isRangeName(t.name) ? "" : t.name, min: String(t.min) }))
      : [{ key: "new-0", id: "", name: "", min: "0" }],
  );
  // הטווח של כל שורה, לפי הספים כפי שהם עכשיו בטופס
  const starts = rows.map((r) => Number(r.min) || 0);
  const sortedStarts = [...new Set(starts)].sort((a, b) => a - b);
  const rangeOf = (min: number) => tierRangeLabel(sortedStarts, sortedStarts.indexOf(min));
  // הספים לבחירה: אותם טווחים שהמסעדות בוחרות, ועוד סף קיים שהוגדר פעם אחרת
  const options = [...new Set([...TIER_STARTS, ...starts])].sort((a, b) => a - b);
  const usePreset = () => {
    if (
      rows.length > 1 &&
      !window.confirm("להחליף את המדרגות בטופס במדרגות המוכנות? מחירים של מדרגות שיוסרו יימחקו כשתשמרו.")
    )
      return;
    setRows(
      PRESET_TIER_STARTS.map((min, i) => {
        const same = rows.find((r) => Number(r.min) === min);
        return same ?? { key: `preset-${i}-${Date.now()}`, id: "", name: "", min: String(min) };
      }),
    );
  };
  // אחרי שמירה הדף מקבל את המדרגות השמורות (עם המזהים החדשים): הטופס מתעדכן לפיהן
  const savedKey = initial.map((t) => `${t.id}:${t.min}:${t.name}`).join("|");
  useEffect(() => {
    if (!state.saved) return;
    setRows(initial.map((t) => ({ key: t.id, id: t.id, name: isRangeName(t.name) ? "" : t.name, min: String(t.min) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey, state.saved]);
  const removed = initial.filter((t) => !rows.some((r) => r.id === t.id));
  const update = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        המחיר יורד ככל שהמסעדה קונה אצלכם יותר בחודש. בוחרים מאיזה סכום קנייה חודשי (ללא מע״מ) כל מדרגה מתחילה, ובעריכת
        כל מוצר ממלאים מחיר לכל מדרגה, או מסמנים ״מחיר אחד לכולם״. המסעדות בוחרות את גודל הקנייה שלהן מאותם טווחים.
      </p>
      <div>
        <button type="button" onClick={usePreset} className="text-sm text-accent-text hover:underline">
          מילוי מדרגות מוכנות: עד ₪5,000 · ₪5,000–10,000 · ₪10,000–30,000 · ₪30,000–50,000 · מעל ₪50,000
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          >
            <input type="hidden" name="tierId" value={r.id} />
            {i === 0 ? (
              <>
                <input type="hidden" name="tierMin" value="0" />
                <span className="text-sm">מ-₪0</span>
              </>
            ) : (
              <label className="flex min-w-0 items-center gap-1 text-sm">
                <span className="shrink-0 text-muted">מ-</span>
                <select
                  name="tierMin"
                  value={r.min}
                  onChange={(e) => update(r.key, { min: e.target.value })}
                  aria-label={`מאיזה סכום קנייה בחודש, מדרגה ${i + 1}`}
                  className={`${input} w-full`}
                  required
                >
                  {r.min === "" && <option value="">בחירה</option>}
                  {options
                    .filter((m) => m > 0)
                    .map((m) => (
                      <option key={m} value={String(m)}>
                        ₪{m.toLocaleString("he-IL")}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <span className="text-sm font-medium" aria-live="polite">
              {r.min === "" && i > 0 ? "—" : rangeOf(Number(r.min) || 0)}
            </span>
            <input
              name="tierName"
              value={r.name}
              onChange={(e) => update(r.key, { name: e.target.value })}
              aria-label={`שם מדרגה ${i + 1} (לא חובה)`}
              placeholder="שם (לא חובה)"
              maxLength={30}
              className={`${input} col-span-2 sm:col-span-1`}
            />
            {i === 0 ? (
              <span className="w-14 text-xs text-muted">בסיס</span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("להסיר את המדרגה? המחירים שלה יימחקו כשתשמרו."))
                    setRows((rs) => rs.filter((x) => x.key !== r.key));
                }}
                className="w-14 text-sm text-danger hover:underline"
              >
                הסרה
              </button>
            )}
          </li>
        ))}
      </ul>
      {rows.length < MAX_TIERS && (
        <div>
          <button
            type="button"
            onClick={() => {
              // המדרגה הבאה מתחילה בסף הפנוי הבא אחרי הגבוה ביותר
              const top = Math.max(...starts);
              const next = options.find((m) => m > top) ?? "";
              setRows((rs) => [...rs, { key: `new-${Date.now()}`, id: "", name: "", min: String(next) }]);
            }}
            className="text-sm text-accent-text hover:underline"
          >
            + הוספת מדרגה
          </button>
        </div>
      )}
      {removed.length > 0 && (
        <p className="rounded-md bg-accent-soft px-3 py-2 text-sm">
          המחירים שהזנתם במדרגות {removed.map((t) => `"${t.name}"`).join(", ")} יימחקו בשמירה.
        </p>
      )}
      <FormError message={state.error} />
      {state.saved && !state.error && (
        <p role="status" className="text-sm text-good">
          המדרגות נשמרו.
        </p>
      )}
      <div>
        <SubmitButton pending={pending}>שמירת המדרגות</SubmitButton>
      </div>
    </ActionForm>
  );
}

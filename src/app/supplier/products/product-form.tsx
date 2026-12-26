"use client";

import { ActionForm } from "@/components/action-form";
import { listUrl } from "@/lib/supplier/list-return";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  Field,
  FormError,
  Input,
  Select,
  SubmitButton,
} from "@/components/form";
import { shekels } from "@/lib/format";
import {
  nominalPackSize,
  PACK_LABEL,
  packContent,
  type PackTypeKey,
} from "@/lib/pack";
import { saveOffer } from "../actions";
import { brandChangeNeedsDecision } from "@/lib/supplier/offer-changes";
import { ImageField } from "./image-field";
import { KOSHER_LABELS, KOSHER_LEVELS } from "@/lib/kosher";
import { isRangeName, tierRangeLabel } from "@/lib/supplier/tiers";
import {
  STORAGE_OPTIONS,
  frozenCategoryChoice,
  type CategoryPlace,
  type MarketProduct,
  suggestCategory,
  suggestStorage,
} from "@/lib/product-tags";

interface CatalogProduct {
  name: string;
  categoryId: string;
  unit: "KG" | "LITER" | "UNIT";
}

export interface OfferFormValues {
  offerId?: string;
  /** גרסת המחירים כשהטופס נפתח, כדי שטופס ישן לא ידרוס מחירים חדשים */
  priceVersion?: string;
  /** אריזה נוספת למוצר שכבר ברשימה: המוצר קבוע, ממלאים רק אריזה ומחיר */
  addPack?: boolean;
  productName: string;
  categoryId: string;
  unit: "KG" | "LITER" | "UNIT";
  brand: string;
  /** מותג חדש שממתין לאישור מנהל */
  pendingBrand?: string | null;
  barcode?: string;
  /** כשרות המוצר; ריק = כמו הכשרות הכללית של הספק */
  kosher?: "" | "NONE" | "KOSHER" | "MEHADRIN";
  kosherAuthority?: string;
  supplierSku: string;
  supplierProductName: string;
  packType: PackTypeKey | "";
  packSize: number;
  packSizeMax: number | null;
  minQuantity: number;
  minPacks: number | null;
  /** הספק מזין מחיר לאריזה ולא ליחידה */
  pricePerPack: boolean;
  available: boolean;
  /** מחיר בשקלים לפי מזהה מדרגה */
  prices: Record<string, string>;
  imageSrc: string | null;
  /** קרדיט לתמונה שנבחרה ממאגר פתוח */
  imageCredit?: string | null;
  /** סוג המחיר הרגיל הנוכחי: קבוע או עם תוקף */
  priceType?: "FIXED" | "UNTIL";
  /** היום האחרון שהמחיר הרגיל בתוקף, yyyy-mm-dd */
  validUntil?: string;
  /** מבצע בתוקף, בשקלים לפי מדרגה */
  promoPrices?: Record<string, string>;
  promoUntil?: string;
  /** מבצע כמות קיים */
  deal?: {
    min: string;
    minIn: "units" | "packs";
    type: "pct" | "price";
    value: string;
    until: string;
  } | null;
}

type PriceType = "FIXED" | "UNTIL" | "PROMOTION";

const PRICE_TYPES: { value: PriceType; label: string; hint: string }[] = [
  {
    value: "FIXED",
    label: "מחיר קבוע",
    hint: "בלי תאריך סיום. הלקוחות רואים מתי עדכנתם אותו.",
  },
  {
    value: "UNTIL",
    label: "מחיר עם תוקף",
    hint: "אתם מתחייבים למחיר עד תאריך. אחריו המוצר יוצא מההשוואות עד שתעדכנו מחיר.",
  },
  {
    value: "PROMOTION",
    label: "מבצע",
    hint: "מחיר מוזל עד תאריך. המחיר הרגיל נשאר שמור וחוזר אוטומטית כשהמבצע נגמר.",
  },
];

const dateInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const UNITS = [
  { value: "KG", label: "ק״ג" },
  { value: "LITER", label: "ליטר" },
  { value: "UNIT", label: "יחידה" },
] as const;

export function ProductForm({
  initial,
  categories,
  catalog,
  tiers,
  back,
  openDeal,
  imageSuggestions,
  kosherDefault,
  market,
  places,
}: {
  /** המוצרים של כל הספקים, להמלצה על סוג למוצר קפוא (רק בהוספת מוצר) */
  market?: MarketProduct[];
  /** כל הסוגים במערכת עם המחלקה שלהם, גם מחוץ לתחומים של הספק */
  places?: CategoryPlace[];
  /** הכשרות הכללית של הספק, כפי שתוצג ללקוח, למשל "כשר · רבנות חיפה"; null = לא סומנה */
  kosherDefault?: string | null;
  /** להציע תמונות ממאגרים פתוחים (לא ליצרנים) */
  imageSuggestions?: boolean;
  initial: OfferFormValues;
  /** נפתח מדף המבצעים: אזור מבצע הכמות פתוח */
  openDeal?: boolean;
  /** הרשימה שממנה הגיעו (חיפוש ותצוגה), כדי לחזור לאותו מקום אחרי שמירה */
  back?: string;
  /** סוגי מוצר לבחירה, מקובצים לפי תחום ראשי */
  categories: { group: string; options: { id: string; name: string }[] }[];
  catalog: CatalogProduct[];
  tiers: { id: string; name: string; minMonthlyAgorot: number }[];
}) {
  const [state, action, pending] = useActionState(saveOffer, {});
  const editing = Boolean(initial.offerId);
  const [brand, setBrand] = useState(initial.brand);
  const [kosher, setKosher] = useState(initial.kosher ?? "");
  // מותג אחר במוצר קיים: הספק צריך לבחור אם זה מוצר חלופי או אותו מוצר
  const brandChanged =
    editing && brandChangeNeedsDecision(initial.brand, brand);
  const productLocked = editing || Boolean(initial.addPack);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  // מוצר בשם חדש: המערכת מציעה סוג ואחסון לפי השם, כל עוד הספק לא בחר בעצמו
  const [isNew, setIsNew] = useState(false);
  const [suggested, setSuggested] = useState(false);
  const [frozenChoice, setFrozenChoice] = useState<ReturnType<
    typeof frozenCategoryChoice
  >>(null);
  const allowedIds = new Set(
    categories.flatMap((g) => g.options.map((o) => o.id)),
  );
  const [pickedCategory, setPickedCategory] = useState(false);
  const [storage, setStorage] = useState("");
  const [pickedStorage, setPickedStorage] = useState(false);
  const [askCategory, setAskCategory] = useState(false);
  const [unit, setUnit] = useState(initial.unit);
  const [packType, setPackType] = useState(initial.packType);
  const unitLabel = UNITS.find((u) => u.value === unit)?.label ?? "";
  const [packSize, setPackSize] = useState(String(initial.packSize));
  const [packSizeMax, setPackSizeMax] = useState(
    initial.packSizeMax ? String(initial.packSizeMax) : "",
  );
  const [pricePer, setPricePer] = useState<"unit" | "pack">(
    initial.pricePerPack ? "pack" : "unit",
  );
  const [priceType, setPriceType] = useState<PriceType>(
    initial.priceType ?? "FIXED",
  );
  const promotion = priceType === "PROMOTION";
  const [regularPrices, setRegularPrices] = useState(initial.prices);
  const [promoPrices, setPromoPrices] = useState(initial.promoPrices ?? {});
  const [validUntil, setValidUntil] = useState(initial.validUntil ?? "");
  const [promoUntil, setPromoUntil] = useState(initial.promoUntil ?? "");
  // מחיר אחד לכל הלקוחות, או מחיר לפי גודל הקנייה החודשית (מדרגות)
  const [tierMode, setTierMode] = useState<"single" | "tiers">(() =>
    tiers.slice(1).some((t) => initial.prices[t.id] || initial.promoPrices?.[t.id]) ? "tiers" : "single",
  );
  const tierStarts = tiers.map((t) => t.minMonthlyAgorot / 100);
  const shownTiers = (
    tiers.length ? tiers : [{ id: "new", name: "רגיל", minMonthlyAgorot: 0 }]
  ).slice(0, tierMode === "single" ? 1 : undefined);
  const prices = promotion ? promoPrices : regularPrices;
  const setPrices = promotion ? setPromoPrices : setRegularPrices;
  const [dealOn, setDealOn] = useState(
    Boolean(initial.deal) || Boolean(openDeal),
  );
  const [dealType, setDealType] = useState<"pct" | "price">(
    initial.deal?.type ?? "pct",
  );
  const today = new Date();
  const maxDate = new Date(
    today.getFullYear() + 1,
    today.getMonth(),
    today.getDate(),
  );
  const pack = {
    unit,
    packSize: Number(packSize) || 0,
    packSizeMax: Number(packSizeMax) || null,
  };
  const nominal = nominalPackSize(pack);
  // במשקל משתנה אין מחיר קבוע לאריזה: המחיר תמיד ליחידת המידה
  const variable = Boolean(
    pack.packSizeMax && pack.packSizeMax > pack.packSize,
  );
  const effectivePricePer = variable ? "unit" : pricePer;
  const packName = packType ? PACK_LABEL[packType] : "אריזה";
  const packText =
    pack.packSize > 0 ? `${packName} ${packContent(pack)}` : packName;
  // המחיר המקביל: ליחידה כשמזינים לאריזה, ולאריזה כשמזינים ליחידה
  const converted = (value: string | undefined) => {
    const n = Number(value);
    if (!value || !(n > 0) || !(nominal > 0)) return null;
    const agorot = Math.round(n * 100);
    return effectivePricePer === "pack"
      ? `= ${shekels(Math.round(agorot / nominal), 2)} ל${unitLabel}${pack.packSizeMax ? " (לפי משקל ממוצע)" : ""}`
      : `= ${shekels(Math.round(agorot * nominal), 2)} ל${packText}`;
  };

  // בחירת מוצר קיים מהקטלוג ממלאת את סוג המוצר והיחידה שלו
  const onProductName = (name: string) => {
    const match = catalog.find((p) => p.name === name);
    setIsNew(!match && name.trim().length >= 2);
    if (match) {
      setCategoryId(match.categoryId);
      setUnit(match.unit);
      setSuggested(false);
      return;
    }
    const choice =
      market && places ? frozenCategoryChoice(name, market, places) : null;
    setFrozenChoice(choice);
    if (!pickedCategory) {
      const options = categories.flatMap((g) => g.options);
      const rec = choice?.options.find((o) => o.recommended);
      const guess =
        rec && options.some((o) => o.id === rec.id)
          ? rec.id
          : suggestCategory(name, catalog, options);
      setSuggested(Boolean(guess));
      setCategoryId(guess ?? "");
    }
    if (!pickedStorage) setStorage(suggestStorage(name) ?? "");
  };

  return (
    <ActionForm action={action} className="flex flex-col gap-5">
      {initial.offerId && initial.priceVersion !== undefined && (
        <input type="hidden" name="priceVersion" value={initial.priceVersion} />
      )}
      {editing && (
        <input type="hidden" name="offerId" value={initial.offerId} />
      )}
      {back && <input type="hidden" name="back" value={back} />}
      {initial.addPack && (
        <>
          <input type="hidden" name="categoryId" value={initial.categoryId} />
          <input type="hidden" name="unit" value={initial.unit} />
        </>
      )}

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 font-semibold">המוצר</legend>
        <Field label="שם המוצר">
          <Input
            name="productName"
            list="catalog-products"
            defaultValue={initial.productName}
            readOnly={productLocked}
            onChange={(e) => onProductName(e.target.value)}
            required
          />
        </Field>
        <datalist id="catalog-products">
          {catalog.map((p) => (
            <option key={p.name} value={p.name} />
          ))}
        </datalist>
        {!productLocked && (
          <p className="-mt-2 text-xs text-muted">
            כדאי לבחור שם מהרשימה. מוצר בשם חדש ייבדק על ידי צוות הפלטפורמה כדי
            שיושווה נכון מול ספקים אחרים.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="סוג מוצר">
            <Select
              name="categoryId"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPickedCategory(true);
                setSuggested(false);
              }}
              disabled={productLocked}
              required
            >
              <option value="" disabled>
                בחירה
              </option>
              {categories.map((g) => (
                <optgroup key={g.group} label={g.group}>
                  {g.options.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          {!productLocked && isNew && (
            <Field label="איך שומרים את המוצר">
              <Select
                name="storage"
                value={storage}
                onChange={(e) => {
                  setStorage(e.target.value);
                  setPickedStorage(true);
                }}
              >
                <option value="">לא צוין</option>
                {STORAGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {!productLocked && isNew && (
            <div className="flex flex-col gap-1 text-xs text-muted sm:col-span-2 -mt-2">
              {frozenChoice ? (
                <FrozenChoiceBox
                  choice={frozenChoice}
                  selected={categoryId}
                  allowed={allowedIds}
                  onPick={(id) => {
                    setCategoryId(id);
                    setPickedCategory(true);
                    setSuggested(false);
                  }}
                />
              ) : (
                suggested && <p>הצענו סוג לפי שם המוצר. אפשר לשנות.</p>
              )}
              {askCategory ? (
                <Field label="בחרו למעלה את הסוג הכי קרוב, וכתבו כאן איזה סוג חסר">
                  <Input
                    name="categoryRequest"
                    maxLength={80}
                    placeholder="למשל: מוצרים ללא סוכר"
                  />
                </Field>
              ) : (
                <button
                  type="button"
                  onClick={() => setAskCategory(true)}
                  className="self-start text-accent-text underline"
                >
                  לא מצאתם סוג מתאים?
                </button>
              )}
            </div>
          )}
          <Field label="יחידת מכירה">
            <Select
              name="unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as typeof unit)}
              disabled={productLocked}
            >
              {UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </Select>
          </Field>
          {editing && (
            <>
              <input type="hidden" name="categoryId" value={categoryId} />
              <input type="hidden" name="unit" value={unit} />
            </>
          )}
          <Field label="השם שלכם למוצר, כמו בחשבונית (לא חובה)">
            <Input
              name="supplierProductName"
              defaultValue={initial.supplierProductName}
              maxLength={80}
              placeholder="למשל: קנולה פח 18 ל׳"
            />
          </Field>
          <Field label="מותג (לא חובה)">
            <Input
              name="brand"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </Field>
          <Field label='מק"ט אצלכם (לא חובה)'>
            <Input
              name="supplierSku"
              defaultValue={initial.supplierSku}
              dir="ltr"
            />
          </Field>
          <Field label="ברקוד (לא חובה)">
            <Input
              name="barcode"
              defaultValue={initial.barcode ?? ""}
              dir="ltr"
              inputMode="numeric"
              maxLength={32}
            />
          </Field>
          <Field label="כשרות">
            <Select
              name="kosher"
              value={kosher}
              onChange={(e) => setKosher(e.target.value as typeof kosher)}
              className="w-full min-w-0"
            >
              <option value="">
                {kosherDefault
                  ? `כמו הכשרות הכללית שלכם (${kosherDefault})`
                  : "כמו הכשרות הכללית (לא סומנה)"}
              </option>
              {KOSHER_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {KOSHER_LABELS[l]}
                </option>
              ))}
            </Select>
          </Field>
          {(kosher === "KOSHER" || kosher === "MEHADRIN") && (
            <Field label="מי נותן את הכשרות (אם שונה מהכללית)">
              <Input
                name="kosherAuthority"
                defaultValue={initial.kosherAuthority ?? ""}
                maxLength={80}
                placeholder="למשל בד״ץ בית יוסף"
              />
            </Field>
          )}
          {initial.pendingBrand && (
            <p className="rounded-md bg-background px-3 py-2 text-sm text-muted sm:col-span-2">
              ביקשתם לשנות את המותג ל-{initial.pendingBrand}. הבקשה ממתינה
              לאישור צוות הפלטפורמה, ועד אז המותג הקודם נשאר.
            </p>
          )}
          {brandChanged && (
            <fieldset className="flex flex-col gap-2 rounded-md border border-accent bg-accent-soft p-3 text-sm sm:col-span-2">
              <legend className="px-1 font-medium">
                שיניתם את המותג מ-{initial.brand} ל-{brand.trim() || "בלי מותג"}
                . מה קרה?
              </legend>
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  name="brandChange"
                  value="replacement"
                  required
                  className="mt-1 accent-accent"
                />
                <span>
                  <span className="font-medium">
                    מוצר חלופי: הבאתי מוצר אחר במקום הקודם
                  </span>
                  <span className="block text-xs text-muted">
                    נפתח מוצר חדש עם היסטוריית מחירים משלו. המוצר הקודם עובר
                    לארכיון עם ההיסטוריה שלו, והלקוחות יראו שזה תחליף ולא אותו
                    מוצר.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  name="brandChange"
                  value="same"
                  required
                  className="mt-1 accent-accent"
                />
                <span>
                  <span className="font-medium">
                    אותו מוצר בדיוק, רק שם המותג השתנה
                  </span>
                  <span className="block text-xs text-muted">
                    ההיסטוריה ממשיכה. השינוי נכנס לתוקף אחרי אישור של צוות
                    הפלטפורמה.
                  </span>
                </span>
              </label>
            </fieldset>
          )}
          <Field label="איך המוצר מגיע">
            <Select
              name="packType"
              value={packType}
              onChange={(e) => setPackType(e.target.value as PackTypeKey | "")}
            >
              <option value="">{`בתפזורת, לפי ${unitLabel}`}</option>
              {Object.entries(PACK_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted">
              {packType
                ? `כמה ${unitLabel} ב${PACK_LABEL[packType]}`
                : `גודל אריזה (${unitLabel})`}
            </span>
            <div className="flex items-center gap-2 [&_input]:w-full [&_input]:min-w-0">
              <Input
                name="packSize"
                type="number"
                step="any"
                min="0"
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                dir="ltr"
                required
                aria-label="גודל אריזה"
              />
              <span className="text-muted">עד</span>
              <Input
                name="packSizeMax"
                type="number"
                step="any"
                min="0"
                value={packSizeMax}
                onChange={(e) => setPackSizeMax(e.target.value)}
                dir="ltr"
                placeholder="משקל משתנה"
                aria-label="גודל אריזה מקסימלי"
              />
            </div>
            <span className="text-xs text-muted">
              במשקל משתנה, למשל קרטון של 15 עד 20 ק״ג. אחרת השאירו ריק.
            </span>
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted">כמות מינימלית להזמנה (לא חובה)</span>
            <div className="flex items-center gap-2 [&_input]:w-full [&_input]:min-w-0">
              <Input
                name="minAmount"
                type="number"
                step="any"
                min="0"
                defaultValue={initial.minPacks ?? (initial.minQuantity || "")}
                dir="ltr"
                aria-label="כמות מינימלית"
              />
              <Select
                name="minIn"
                defaultValue={initial.minPacks ? "packs" : "units"}
                aria-label="יחידת הכמות המינימלית"
              >
                <option value="units">{unitLabel}</option>
                <option value="packs">
                  {packType ? PACK_LABEL[packType] : "אריזות"}
                </option>
              </Select>
            </div>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="available"
            defaultChecked={initial.available}
            className="size-4 accent-accent"
          />
          זמין להזמנה
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">תמונה (לא חובה)</legend>
        <ImageField
          currentSrc={initial.imageSrc}
          currentCredit={initial.imageCredit}
          allowSuggestions={imageSuggestions && !initial.imageSrc}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">מחיר, ללא מע״מ</legend>
        <div
          role="radiogroup"
          aria-label="המחיר שאתם מזינים"
          className="flex flex-wrap gap-2 text-sm"
        >
          {(
            [
              ["unit", `מחיר ל${unitLabel}`],
              ["pack", `מחיר ל${packText}`],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 ${effectivePricePer === value ? "border-accent bg-good-soft text-good" : "border-border"}`}
            >
              <input
                type="radio"
                name="pricePer"
                value={value}
                checked={effectivePricePer === value}
                disabled={value === "pack" && variable}
                onChange={() => setPricePer(value)}
                className="accent-accent"
              />
              {label}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted">
          מוצר שקיל (כמו אנטריקוט) מתמחרים ל{unitLabel}, והלקוח יראה רק את המחיר
          ל{unitLabel}. מוצר במחיר קומפלט (כמו פח שמן) מתמחרים לאריזה, והלקוח
          יראה את המחיר לאריזה וגם את המחיר ל{unitLabel}.
          {variable && " במשקל משתנה המחיר הוא תמיד ל" + unitLabel + "."}
        </p>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">סוג המחיר</span>
          <div
            role="radiogroup"
            aria-label="סוג המחיר"
            className="flex flex-wrap gap-2 text-sm"
          >
            {PRICE_TYPES.filter((t) => t.value !== "PROMOTION" || editing).map(
              (t) => (
                <label
                  key={t.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 ${priceType === t.value ? "border-accent bg-good-soft text-good" : "border-border"}`}
                >
                  <input
                    type="radio"
                    name="priceType"
                    value={t.value}
                    checked={priceType === t.value}
                    onChange={() => setPriceType(t.value)}
                    className="accent-accent"
                  />
                  {t.label}
                </label>
              ),
            )}
          </div>
          <p className="text-xs text-muted">
            {PRICE_TYPES.find((t) => t.value === priceType)?.hint}
          </p>
          {priceType !== "FIXED" && (
            <Field
              label={
                promotion ? "המבצע בתוקף עד (כולל)" : "המחיר בתוקף עד (כולל)"
              }
            >
              <Input
                name="validUntil"
                type="date"
                value={promotion ? promoUntil : validUntil}
                onChange={(e) =>
                  (promotion ? setPromoUntil : setValidUntil)(e.target.value)
                }
                min={dateInput(today)}
                max={dateInput(maxDate)}
                required
                dir="ltr"
                className="sm:max-w-48"
              />
            </Field>
          )}
          {promotion && (
            <p className="text-xs text-muted">
              מלאו מחיר מבצע למדרגות שבהן יש מבצע. מדרגה שתשאירו ריקה תישאר
              במחיר הרגיל.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">מדרגות מחיר לפי גודל הקנייה בחודש</span>
          <input type="hidden" name="tierMode" value={tierMode} />
          <div
            role="radiogroup"
            aria-label="מדרגות מחיר"
            className="flex flex-wrap gap-2 text-sm"
          >
            {(
              [
                ["single", "ללא מדרגות: מחיר אחד לכל הלקוחות"],
                ["tiers", "מחיר לפי גודל הקנייה בחודש"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 ${tierMode === value ? "border-accent bg-good-soft text-good" : "border-border"}`}
              >
                <input
                  type="radio"
                  checked={tierMode === value}
                  onChange={() => setTierMode(value)}
                  className="accent-accent"
                />
                {label}
              </label>
            ))}
          </div>
          {tierMode === "tiers" && tiers.length <= 1 && (
            <p className="rounded-md bg-accent-soft px-3 py-2 text-sm">
              עדיין לא הגדרתם מדרגות (למשל עד ₪5,000, ₪5,000–10,000 וכן הלאה).{" "}
              <a href="/supplier/profile#tiers" className="text-accent-text underline">
                הגדרת מדרגות בפרופיל
              </a>{" "}
              (אפשר לשמור קודם את המוצר במחיר אחד).
            </p>
          )}
          {tierMode === "tiers" && tiers.length > 1 && (
            <p className="text-xs text-muted">
              הסכום הוא כל מה שהמסעדה קונה אצלכם בחודש, ללא מע״מ. מדרגה שתשאירו ריקה תקבל את המחיר של המדרגה שמתחתיה.
            </p>
          )}
          {tierMode === "single" && tiers.length > 1 && (
            <p className="text-xs text-muted">
              כל הלקוחות יקבלו את אותו מחיר, בלי קשר לגודל הקנייה. מחירי מדרגות שהיו למוצר יוסרו בשמירה.
            </p>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {shownTiers.map((t, i) => (
            <Field
              key={t.id}
              label={`${promotion ? "מבצע · " : ""}${
                tierMode === "single" || tiers.length <= 1
                  ? "מחיר לכל הלקוחות"
                  : `קנייה ${tierRangeLabel(tierStarts, i)} בחודש${isRangeName(t.name) ? "" : ` (${t.name})`}`
              }${i === 0 && !promotion ? " *" : ""}`}
            >
              <Input
                name={`price_${t.id}`}
                type="number"
                step="0.01"
                min="0"
                value={prices[t.id] ?? ""}
                onChange={(e) =>
                  setPrices((current) => ({
                    ...current,
                    [t.id]: e.target.value,
                  }))
                }
                dir="ltr"
                required={i === 0 && !promotion}
              />
              {promotion && regularPrices[t.id] && (
                <span className="text-xs text-muted">
                  מחיר רגיל: ₪{regularPrices[t.id]}
                </span>
              )}
              {converted(prices[t.id]) && (
                <span className="text-xs text-muted">
                  {converted(prices[t.id])}
                </span>
              )}
            </Field>
          ))}
        </div>
        <p className="text-xs text-muted">
          שינוי של יותר מ-30% ממחיר קיים ייכנס להשוואות רק אחרי אישור צוות
          הפלטפורמה.
        </p>
      </fieldset>

      <fieldset id="deal" className="flex scroll-mt-4 flex-col gap-3">
        <legend className="mb-2 font-semibold">מבצע כמות (לא חובה)</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="dealEnabled"
            checked={dealOn}
            onChange={(e) => setDealOn(e.target.checked)}
            className="size-4 accent-accent"
          />
          הנחה למי שמזמין כמות גדולה בהזמנה אחת
        </label>
        {dealOn && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-muted">מאיזו כמות בהזמנה</span>
              <div className="flex items-center gap-2 [&_input]:w-full [&_input]:min-w-0">
                <Input
                  name="dealMin"
                  type="number"
                  step="any"
                  min="0"
                  defaultValue={initial.deal?.min ?? ""}
                  dir="ltr"
                  required
                  aria-label="כמות מינימלית למבצע"
                />
                <Select
                  name="dealMinIn"
                  defaultValue={initial.deal?.minIn ?? "units"}
                  aria-label="יחידת הכמות"
                >
                  <option value="units">{unitLabel}</option>
                  <option value="packs">
                    {packType ? PACK_LABEL[packType] : "אריזות"}
                  </option>
                </Select>
              </div>
              <span className="text-xs text-muted">
                למשל 100 פחים, או משטח שלם.
              </span>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-muted">מה מקבלים</span>
              <div className="flex items-center gap-2 [&_input]:w-full [&_input]:min-w-0">
                <Select
                  name="dealType"
                  value={dealType}
                  onChange={(e) =>
                    setDealType(e.target.value as "pct" | "price")
                  }
                  aria-label="סוג ההנחה"
                >
                  <option value="pct">אחוז הנחה</option>
                  <option value="price">{`מחיר ל${effectivePricePer === "pack" ? packText : unitLabel}`}</option>
                </Select>
                <Input
                  name="dealValue"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={initial.deal?.value ?? ""}
                  dir="ltr"
                  required
                  aria-label={dealType === "pct" ? "אחוז הנחה" : "מחיר במבצע"}
                />
                <span className="text-muted">
                  {dealType === "pct" ? "%" : "₪"}
                </span>
              </div>
            </div>
            <Field label="בתוקף עד (לא חובה)">
              <Input
                name="dealUntil"
                type="date"
                defaultValue={initial.deal?.until ?? ""}
                min={dateInput(today)}
                max={dateInput(maxDate)}
                dir="ltr"
              />
            </Field>
            <p className="text-xs text-muted sm:col-span-2">
              הכמות נבדקת לכל הזמנה. לקוחות שמזמינים מספיק יקבלו את המחיר
              בהשוואה, וכל הלקוחות באזורי המשלוח שלכם יראו את המבצע בדף המבצעים
              ויוכלו לשלוח לכם פנייה.
            </p>
          </div>
        )}
      </fieldset>

      <FormError message={state.error} />
      <div className="flex items-center gap-4">
        <SubmitButton pending={pending}>
          {editing ? "שמירת שינויים" : "הוספת המוצר"}
        </SubmitButton>
        <Link
          href={editing ? listUrl(back, initial.offerId) : listUrl(back)}
          className="text-sm text-muted hover:text-foreground"
        >
          ביטול
        </Link>
      </div>
    </ActionForm>
  );
}

/** מוצר קפוא שמתאים לשני מקומות: מסמנים את המומלץ ומראים איפה ספקים אחרים שמו מוצרים דומים */
function FrozenChoiceBox({
  choice,
  selected,
  allowed,
  onPick,
}: {
  choice: NonNullable<ReturnType<typeof frozenCategoryChoice>>;
  selected: string;
  allowed: Set<string>;
  onPick: (id: string) => void;
}) {
  const single = choice.options.length === 1;
  const rec = choice.options.find((o) => o.recommended)!;
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-lg border border-[var(--cat-frozen)] bg-[var(--cat-frozen)]/40 p-3 text-sm text-foreground"
    >
      <p className="font-semibold">
        {single
          ? "מוצר קפוא: איפה הוא נמצא במערכת"
          : "המוצר הזה מתאים לשתי קטגוריות. סימנו את המומלצת"}
      </p>
      {single ? (
        <p className="text-muted">
          בשר, עוף ודגים קפואים נשארים במחלקה שלהם ({rec.department} ›{" "}
          {rec.name}) עם אחסון &quot;קפוא&quot;. לקוח שמחפש &quot;קפואים&quot;
          ימצא אותו גם שם.
          {rec.suppliers > 0 &&
            ` ${rec.suppliers === 1 ? "ספק אחד כבר מוכר" : `${rec.suppliers} ספקים כבר מוכרים`} מוצר קפוא דומה בסוג הזה.`}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {choice.options.map((o) => {
            const ok = allowed.has(o.id);
            const on = selected === o.id;
            return (
              <button
                key={o.id}
                type="button"
                disabled={!ok}
                onClick={() => onPick(o.id)}
                aria-pressed={on}
                className={`flex flex-col items-start gap-0.5 rounded-lg border p-2 text-start ${
                  on ? "border-ink bg-surface" : "border-border bg-surface/60"
                } disabled:opacity-60`}
              >
                <span className="font-medium">
                  {o.department} › {o.name}
                  {o.recommended && (
                    <span className="ms-2 rounded-full bg-good px-2 py-0.5 text-xs text-white">
                      מומלץ
                    </span>
                  )}
                </span>
                <span className="text-xs text-muted">
                  {o.suppliers === 0
                    ? "עוד אין ספקים עם מוצר קפוא דומה כאן"
                    : o.suppliers === 1
                      ? "ספק אחד כבר שם כאן מוצר קפוא דומה"
                      : `${o.suppliers} ספקים כבר שמים כאן מוצר קפוא דומה`}
                  {!ok && " · לא בתחומים של העסק שלכם (אפשר להוסיף בפרופיל)"}
                </span>
              </button>
            );
          })}
          <p className="text-xs text-muted">
            {choice.byData
              ? "המלצנו לפי רוב הספקים במערכת, ששמים מוצרים כאלה בקטגוריה הזו."
              : "לפי המבנה של המערכת: פירות, ירקות ומאפים קפואים נמצאים במחלקת קפואים, כדי שלקוח ימצא את כל הקפואים במקום אחד."}
          </p>
        </div>
      )}
    </div>
  );
}

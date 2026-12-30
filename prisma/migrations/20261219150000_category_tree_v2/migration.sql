-- עץ הקטגוריות החדש (2026-12-19): 11 מחלקות לפי מה שהמוצר הוא, ותתי-קטגוריות ברמה אחת.
-- "קפואים" יוצא מהעץ והופך לשדה אחסון במוצר. המיגרציה ממפה את הקטגוריות הקיימות לפי שם,
-- שומרת מזהים כשאפשר (כדי שתחומי הספקים ימשיכו לעבוד), ומעבירה מוצרים לפי מילים בשם.

-- CreateEnum
CREATE TYPE "Storage" AS ENUM ('DRY', 'CHILLED', 'FROZEN');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "categoryRequest" TEXT,
ADD COLUMN "storage" "Storage",
ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- כלי עזר זמניים
CREATE FUNCTION pg_temp.cat(n TEXT) RETURNS TEXT AS $$
  SELECT id FROM "Category" WHERE name = n
$$ LANGUAGE sql;

-- קטגוריה בשם n תחת האב p (NULL = ראשית): קיימת מקבלת את האב, אחרת נוצרת
CREATE FUNCTION pg_temp.ensure_cat(n TEXT, p TEXT) RETURNS TEXT AS $$
DECLARE cid TEXT; pid TEXT;
BEGIN
  pid := CASE WHEN p IS NULL THEN NULL ELSE pg_temp.cat(p) END;
  cid := pg_temp.cat(n);
  IF cid IS NULL THEN
    cid := 'cat' || substr(md5(random()::text || clock_timestamp()::text || n), 1, 22);
    INSERT INTO "Category" (id, name, "parentId") VALUES (cid, n, pid);
  ELSE
    UPDATE "Category" SET "parentId" = pid WHERE id = cid;
  END IF;
  RETURN cid;
END $$ LANGUAGE plpgsql;

-- איחוד: כל מה שב-src עובר ל-dst (מוצרים, תחומי ספקים, תתי-קטגוריות), ו-src נמחקת
CREATE FUNCTION pg_temp.merge_cat(src TEXT, dst TEXT) RETURNS VOID AS $$
DECLARE s TEXT := pg_temp.cat(src); d TEXT := pg_temp.cat(dst);
BEGIN
  IF s IS NULL OR d IS NULL OR s = d THEN RETURN; END IF;
  UPDATE "Product" SET "categoryId" = d WHERE "categoryId" = s;
  INSERT INTO "SupplierCategory" ("supplierId", "categoryId")
    SELECT "supplierId", d FROM "SupplierCategory" WHERE "categoryId" = s ON CONFLICT DO NOTHING;
  DELETE FROM "SupplierCategory" WHERE "categoryId" = s;
  UPDATE "Category" SET "parentId" = d WHERE "parentId" = s;
  DELETE FROM "Category" WHERE id = s;
END $$ LANGUAGE plpgsql;

-- שינוי שם: אם השם החדש כבר קיים, מאחדים לתוכו
CREATE FUNCTION pg_temp.rename_cat(src TEXT, dst TEXT) RETURNS VOID AS $$
BEGIN
  IF pg_temp.cat(src) IS NULL THEN RETURN; END IF;
  IF pg_temp.cat(dst) IS NULL THEN
    UPDATE "Category" SET name = dst WHERE name = src;
  ELSE
    PERFORM pg_temp.merge_cat(src, dst);
  END IF;
END $$ LANGUAGE plpgsql;

-- מעבר מוצרים מקטגוריה לקטגוריה לפי מילים בשם (ILIKE, אחת מהן מספיקה)
CREATE FUNCTION pg_temp.move_by_name(src TEXT, dst TEXT, words TEXT[]) RETURNS VOID AS $$
  UPDATE "Product" SET "categoryId" = pg_temp.cat(dst)
  WHERE "categoryId" = pg_temp.cat(src) AND pg_temp.cat(dst) IS NOT NULL
    AND EXISTS (SELECT 1 FROM unnest(words) w WHERE "Product".name ILIKE '%' || w || '%')
$$ LANGUAGE sql;

-- ספק שהתמחה בתת-קטגוריה שהתפצלה מקבל גם את החלק החדש
CREATE FUNCTION pg_temp.grant_also(had TEXT, extra TEXT) RETURNS VOID AS $$
  INSERT INTO "SupplierCategory" ("supplierId", "categoryId")
    SELECT "supplierId", pg_temp.cat(extra) FROM "SupplierCategory"
    WHERE "categoryId" = pg_temp.cat(had) AND pg_temp.cat(extra) IS NOT NULL
  ON CONFLICT DO NOTHING
$$ LANGUAGE sql;

DO $$
DECLARE frozen TEXT;
BEGIN
  -- מסד ריק (התקנה חדשה): את העץ יוצר ה-seed
  IF NOT EXISTS (SELECT 1 FROM "Category") THEN RETURN; END IF;

  -- מחלקות ראשיות: שינוי שם לקיימות, ואיחוד כפילויות
  PERFORM pg_temp.rename_cat('מוצרים יבשים', 'יבשים ושימורים');
  PERFORM pg_temp.rename_cat('תבלינים ורטבים', 'שמנים, רטבים ותבלינים');
  PERFORM pg_temp.rename_cat('מוצרי חלב', 'חלב, ביצים ותחליפים');
  PERFORM pg_temp.rename_cat('מאפים', 'מאפים ובצקים');
  PERFORM pg_temp.rename_cat('חד-פעמי', 'חד-פעמי ואריזות');
  PERFORM pg_temp.rename_cat('חומרי ניקוי', 'ניקיון והיגיינה');
  PERFORM pg_temp.rename_cat('ציוד מטבח', 'ציוד למטבח ולמסעדה');
  PERFORM pg_temp.ensure_cat('ציוד למטבח ולמסעדה', NULL);
  PERFORM pg_temp.merge_cat('ציוד למסעדות', 'ציוד למטבח ולמסעדה');
  PERFORM pg_temp.ensure_cat('פירות וירקות', NULL);
  PERFORM pg_temp.ensure_cat('בשר ועוף', NULL);
  PERFORM pg_temp.ensure_cat('דגים ופירות ים', NULL);
  PERFORM pg_temp.ensure_cat('חלב, ביצים ותחליפים', NULL);
  PERFORM pg_temp.ensure_cat('יבשים ושימורים', NULL);
  PERFORM pg_temp.ensure_cat('שמנים, רטבים ותבלינים', NULL);
  PERFORM pg_temp.ensure_cat('מאפים ובצקים', NULL);
  PERFORM pg_temp.ensure_cat('משקאות', NULL);
  PERFORM pg_temp.ensure_cat('חד-פעמי ואריזות', NULL);
  PERFORM pg_temp.ensure_cat('ניקיון והיגיינה', NULL);

  -- פירות וירקות
  PERFORM pg_temp.rename_cat('ירוקים, עשבי תיבול ופטריות', 'ירוקים ועשבי תיבול');
  PERFORM pg_temp.rename_cat('ירקות אדמה ושורש', 'ירקות שורש');
  PERFORM pg_temp.ensure_cat('ירקות פרי', 'פירות וירקות');
  PERFORM pg_temp.ensure_cat('ירוקים ועשבי תיבול', 'פירות וירקות');
  PERFORM pg_temp.ensure_cat('ירקות שורש', 'פירות וירקות');
  PERFORM pg_temp.ensure_cat('פטריות', 'פירות וירקות');
  PERFORM pg_temp.ensure_cat('פירות', 'פירות וירקות');
  PERFORM pg_temp.ensure_cat('ירקות חתוכים ומוכנים', 'פירות וירקות');
  PERFORM pg_temp.grant_also('ירוקים ועשבי תיבול', 'פטריות');
  PERFORM pg_temp.move_by_name('ירוקים ועשבי תיבול', 'פטריות', ARRAY['פטרי', 'שמפיניון', 'פורטובלו']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('ירקות פרי') WHERE "categoryId" = pg_temp.cat('פירות וירקות');

  -- בשר ועוף
  PERFORM pg_temp.rename_cat('בקר וטלה', 'בקר');
  PERFORM pg_temp.ensure_cat('בקר', 'בשר ועוף');
  PERFORM pg_temp.ensure_cat('עוף והודו', 'בשר ועוף');
  PERFORM pg_temp.ensure_cat('טלה', 'בשר ועוף');
  PERFORM pg_temp.ensure_cat('נקניקים ומעובדים', 'בשר ועוף');
  PERFORM pg_temp.grant_also('בקר', 'טלה');
  PERFORM pg_temp.move_by_name('בקר', 'טלה', ARRAY['טלה', 'כבש']);
  PERFORM pg_temp.move_by_name('בשר ועוף', 'עוף והודו', ARRAY['עוף', 'הודו', 'כנפ', 'שוקי']);
  PERFORM pg_temp.move_by_name('בשר ועוף', 'נקניקים ומעובדים', ARRAY['נקניק', 'פסטרמה', 'סלמי', 'קבב', 'המבורגר']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('בקר') WHERE "categoryId" = pg_temp.cat('בשר ועוף');

  -- דגים ופירות ים
  PERFORM pg_temp.ensure_cat('דגים', 'דגים ופירות ים');
  PERFORM pg_temp.ensure_cat('פירות ים', 'דגים ופירות ים');
  PERFORM pg_temp.ensure_cat('מעושנים ומלוחים', 'דגים ופירות ים');
  PERFORM pg_temp.move_by_name('דגים ופירות ים', 'פירות ים', ARRAY['שרימפ', 'קלמר', 'פירות ים', 'מולים']);
  PERFORM pg_temp.move_by_name('דגים ופירות ים', 'מעושנים ומלוחים', ARRAY['מעושן', 'מלוח', 'הרינג']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('דגים') WHERE "categoryId" = pg_temp.cat('דגים ופירות ים');

  -- חלב, ביצים ותחליפים
  PERFORM pg_temp.ensure_cat('חלב ושמנת', 'חלב, ביצים ותחליפים');
  PERFORM pg_temp.ensure_cat('גבינות', 'חלב, ביצים ותחליפים');
  PERFORM pg_temp.ensure_cat('חמאה ומרגרינה', 'חלב, ביצים ותחליפים');
  PERFORM pg_temp.ensure_cat('ביצים', 'חלב, ביצים ותחליפים');
  PERFORM pg_temp.ensure_cat('תחליפי חלב', 'חלב, ביצים ותחליפים');
  PERFORM pg_temp.move_by_name('חלב, ביצים ותחליפים', 'גבינות', ARRAY['גבינ', 'מוצרלה', 'פרמז', 'צפתית', 'בולגרית', 'קוטג', 'לבנה']);
  PERFORM pg_temp.move_by_name('חלב, ביצים ותחליפים', 'חמאה ומרגרינה', ARRAY['חמאה', 'מרגרינ']);
  PERFORM pg_temp.move_by_name('חלב, ביצים ותחליפים', 'תחליפי חלב', ARRAY['סויה', 'שקדים', 'שיבולת', 'צמחי']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('חלב ושמנת') WHERE "categoryId" = pg_temp.cat('חלב, ביצים ותחליפים');

  -- יבשים ושימורים
  PERFORM pg_temp.rename_cat('קמח, אורז וסוכר', 'קמח ואפייה');
  PERFORM pg_temp.rename_cat('שימורים ורטבים', 'שימורים וכבושים');
  PERFORM pg_temp.ensure_cat('קמח ואפייה', 'יבשים ושימורים');
  PERFORM pg_temp.ensure_cat('אורז, קטניות ודגנים', 'יבשים ושימורים');
  PERFORM pg_temp.ensure_cat('פסטה ואטריות', 'יבשים ושימורים');
  PERFORM pg_temp.ensure_cat('סוכר ומלח', 'יבשים ושימורים');
  PERFORM pg_temp.ensure_cat('אגוזים ופירות יבשים', 'יבשים ושימורים');
  PERFORM pg_temp.ensure_cat('שימורים וכבושים', 'יבשים ושימורים');
  -- שמנים ורטבים עוברים למחלקה משלהם
  PERFORM pg_temp.ensure_cat('שמנים', 'שמנים, רטבים ותבלינים');
  PERFORM pg_temp.ensure_cat('רטבים', 'שמנים, רטבים ותבלינים');
  PERFORM pg_temp.ensure_cat('ממרחים וטחינה', 'שמנים, רטבים ותבלינים');
  PERFORM pg_temp.ensure_cat('תבלינים', 'שמנים, רטבים ותבלינים');
  PERFORM pg_temp.ensure_cat('חומץ ומיץ לימון', 'שמנים, רטבים ותבלינים');
  PERFORM pg_temp.grant_also('קמח ואפייה', 'אורז, קטניות ודגנים');
  PERFORM pg_temp.grant_also('קמח ואפייה', 'סוכר ומלח');
  PERFORM pg_temp.grant_also('שימורים וכבושים', 'רטבים');
  PERFORM pg_temp.move_by_name('קמח ואפייה', 'אורז, קטניות ודגנים', ARRAY['אורז', 'קטני', 'עדשים', 'חומוס', 'בורגול', 'קוסקוס', 'פתיתים', 'שעועית', 'קינואה']);
  PERFORM pg_temp.move_by_name('קמח ואפייה', 'סוכר ומלח', ARRAY['סוכר', 'מלח']);
  PERFORM pg_temp.move_by_name('קמח ואפייה', 'פסטה ואטריות', ARRAY['פסטה', 'ספגטי', 'אטרי', 'פנה']);
  PERFORM pg_temp.move_by_name('שימורים וכבושים', 'רטבים', ARRAY['רוטב', 'קטשופ', 'מיונז', 'חרדל', 'סויה']);
  PERFORM pg_temp.move_by_name('שמנים, רטבים ותבלינים', 'ממרחים וטחינה', ARRAY['טחינה', 'ממרח', 'חמאת בוטנים', 'ריבה', 'דבש']);
  PERFORM pg_temp.move_by_name('שמנים, רטבים ותבלינים', 'תבלינים', ARRAY['תבלין', 'פפריקה', 'כמון', 'פלפל שחור']);
  PERFORM pg_temp.move_by_name('שמנים, רטבים ותבלינים', 'חומץ ומיץ לימון', ARRAY['חומץ', 'מיץ לימון']);
  PERFORM pg_temp.move_by_name('שמנים, רטבים ותבלינים', 'שמנים', ARRAY['שמן']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('רטבים') WHERE "categoryId" = pg_temp.cat('שמנים, רטבים ותבלינים');
  UPDATE "Product" SET "categoryId" = pg_temp.cat('שימורים וכבושים') WHERE "categoryId" = pg_temp.cat('יבשים ושימורים');

  -- מאפים ובצקים
  PERFORM pg_temp.ensure_cat('לחמים ולחמניות', 'מאפים ובצקים');
  PERFORM pg_temp.ensure_cat('בצקים', 'מאפים ובצקים');
  PERFORM pg_temp.ensure_cat('עוגות וקינוחים', 'מאפים ובצקים');
  PERFORM pg_temp.move_by_name('מאפים ובצקים', 'בצקים', ARRAY['בצק', 'בורקס']);
  PERFORM pg_temp.move_by_name('מאפים ובצקים', 'עוגות וקינוחים', ARRAY['עוג', 'קינוח', 'עוגי']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('לחמים ולחמניות') WHERE "categoryId" = pg_temp.cat('מאפים ובצקים');

  -- משקאות
  PERFORM pg_temp.rename_cat('קפה', 'קפה ותה');
  PERFORM pg_temp.ensure_cat('קרים', 'משקאות');
  PERFORM pg_temp.ensure_cat('קפה ותה', 'משקאות');
  PERFORM pg_temp.ensure_cat('אלכוהול', 'משקאות');
  UPDATE "Product" SET "categoryId" = pg_temp.cat('קרים') WHERE "categoryId" = pg_temp.cat('משקאות');

  -- חד-פעמי ואריזות
  PERFORM pg_temp.rename_cat('אריזות', 'קופסאות ואריזות');
  PERFORM pg_temp.ensure_cat('כלים חד-פעמיים', 'חד-פעמי ואריזות');
  PERFORM pg_temp.ensure_cat('קופסאות ואריזות', 'חד-פעמי ואריזות');
  PERFORM pg_temp.ensure_cat('נייר וניילון', 'חד-פעמי ואריזות');
  PERFORM pg_temp.move_by_name('חד-פעמי ואריזות', 'קופסאות ואריזות', ARRAY['קופס', 'מגש', 'שקית', 'אריז']);
  PERFORM pg_temp.move_by_name('חד-פעמי ואריזות', 'נייר וניילון', ARRAY['ניילון', 'נייר', 'רדיד', 'נצמד']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('כלים חד-פעמיים') WHERE "categoryId" = pg_temp.cat('חד-פעמי ואריזות');

  -- ניקיון והיגיינה
  PERFORM pg_temp.ensure_cat('חומרי ניקוי', 'ניקיון והיגיינה');
  PERFORM pg_temp.ensure_cat('כפפות והיגיינה', 'ניקיון והיגיינה');
  PERFORM pg_temp.ensure_cat('סבון ומגבות נייר', 'ניקיון והיגיינה');
  PERFORM pg_temp.move_by_name('ניקיון והיגיינה', 'כפפות והיגיינה', ARRAY['כפפ', 'כובע', 'סינר']);
  PERFORM pg_temp.move_by_name('ניקיון והיגיינה', 'סבון ומגבות נייר', ARRAY['סבון', 'מגבת', 'נייר']);
  UPDATE "Product" SET "categoryId" = pg_temp.cat('חומרי ניקוי') WHERE "categoryId" = pg_temp.cat('ניקיון והיגיינה');

  -- ציוד למטבח ולמסעדה
  PERFORM pg_temp.ensure_cat('כלי מטבח', 'ציוד למטבח ולמסעדה');
  PERFORM pg_temp.ensure_cat('ציוד הגשה', 'ציוד למטבח ולמסעדה');
  PERFORM pg_temp.ensure_cat('מכשירים', 'ציוד למטבח ולמסעדה');
  UPDATE "Product" SET "categoryId" = pg_temp.cat('כלי מטבח') WHERE "categoryId" = pg_temp.cat('ציוד למטבח ולמסעדה');

  -- קפואים: המוצרים מסומנים כקפואים ועוברים לפי מה שהם
  frozen := pg_temp.cat('קפואים');
  IF frozen IS NOT NULL THEN
    UPDATE "Product" SET storage = 'FROZEN' WHERE "categoryId" = frozen;
    PERFORM pg_temp.move_by_name('קפואים', 'עוף והודו', ARRAY['עוף', 'שניצל', 'נאגטס', 'הודו', 'כנפ']);
    PERFORM pg_temp.move_by_name('קפואים', 'בקר', ARRAY['בקר', 'המבורגר', 'קבב']);
    PERFORM pg_temp.move_by_name('קפואים', 'דגים', ARRAY['דג', 'סלמון', 'אמנון', 'פילה']);
    PERFORM pg_temp.move_by_name('קפואים', 'פירות ים', ARRAY['שרימפ', 'קלמר']);
    PERFORM pg_temp.move_by_name('קפואים', 'בצקים', ARRAY['בצק', 'בורקס', 'פיתה', 'מלאווח', 'ג׳חנון']);
    PERFORM pg_temp.move_by_name('קפואים', 'פירות', ARRAY['פירות', 'תות', 'מנגו']);
    UPDATE "Product" SET "categoryId" = pg_temp.cat('ירקות חתוכים ומוכנים') WHERE "categoryId" = frozen;
    -- ספק קפואים מקבל את הסוגים שאליהם עברו המוצרים שהוא מוכר
    INSERT INTO "SupplierCategory" ("supplierId", "categoryId")
      SELECT DISTINCT sc."supplierId", p."categoryId"
      FROM "SupplierCategory" sc
      JOIN "SupplierOffer" o ON o."supplierId" = sc."supplierId"
      JOIN "Product" p ON p.id = o."productId"
      WHERE sc."categoryId" = frozen AND p.storage = 'FROZEN'
    ON CONFLICT DO NOTHING;
    INSERT INTO "SupplierCategory" ("supplierId", "categoryId")
      SELECT "supplierId", pg_temp.cat('ירקות חתוכים ומוכנים') FROM "SupplierCategory" WHERE "categoryId" = frozen
    ON CONFLICT DO NOTHING;
    DELETE FROM "SupplierCategory" WHERE "categoryId" = frozen;
    DELETE FROM "Category" WHERE id = frozen;
  END IF;

  -- "אחר" נמחקת רק כשאין בה מוצרים
  IF pg_temp.cat('אחר') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "Product" WHERE "categoryId" = pg_temp.cat('אחר')) THEN
    DELETE FROM "SupplierCategory" WHERE "categoryId" = pg_temp.cat('אחר');
    DELETE FROM "Category" WHERE id = pg_temp.cat('אחר');
  END IF;

  -- אחסון ברירת מחדל: מוצר שבשמו "קפוא" קפוא; בשר, דגים וחלב מקוררים; יבשים ושמנים יבשים
  UPDATE "Product" SET storage = 'FROZEN' WHERE storage IS NULL AND name ILIKE '%קפוא%';
  UPDATE "Product" p SET storage = 'CHILLED'
    FROM "Category" c JOIN "Category" r ON r.id = c."parentId"
    WHERE p.storage IS NULL AND p."categoryId" = c.id
      AND r.name IN ('בשר ועוף', 'דגים ופירות ים', 'חלב, ביצים ותחליפים');
  UPDATE "Product" p SET storage = 'DRY'
    FROM "Category" c JOIN "Category" r ON r.id = c."parentId"
    WHERE p.storage IS NULL AND p."categoryId" = c.id
      AND r.name IN ('יבשים ושימורים', 'שמנים, רטבים ותבלינים');
END $$;

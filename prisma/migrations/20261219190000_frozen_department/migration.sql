-- מחלקת "קפואים" (2026-12-19, לבקשת בעל המוצר): ירקות, פירות, צ׳יפס ובצקים קפואים עוברים למחלקה משלהם.
-- בשר, עוף ודגים קפואים נשארים במחלקה שלהם. סימון האחסון (Product.storage) נשאר כמו שהוא.
DO $$
DECLARE
  root TEXT;
  veg TEXT; fruit TEXT; fries TEXT; dough TEXT;
BEGIN
  -- מסד ריק (התקנה חדשה): את העץ יוצר ה-seed
  IF NOT EXISTS (SELECT 1 FROM "Category") THEN RETURN; END IF;

  SELECT id INTO root FROM "Category" WHERE name = 'קפואים';
  IF root IS NULL THEN
    root := 'cat' || substr(md5(random()::text || clock_timestamp()::text || 'frozen'), 1, 22);
    INSERT INTO "Category" (id, name, "parentId") VALUES (root, 'קפואים', NULL);
  ELSE
    UPDATE "Category" SET "parentId" = NULL WHERE id = root;
  END IF;

  INSERT INTO "Category" (id, name, "parentId")
  SELECT 'cat' || substr(md5(random()::text || clock_timestamp()::text || n), 1, 22), n, root
  FROM unnest(ARRAY['ירקות קפואים', 'פירות קפואים', 'צ׳יפס ותפוחי אדמה', 'בצקים ומאפים קפואים']) AS n
  WHERE NOT EXISTS (SELECT 1 FROM "Category" c WHERE c.name = n);
  UPDATE "Category" SET "parentId" = root
  WHERE name IN ('ירקות קפואים', 'פירות קפואים', 'צ׳יפס ותפוחי אדמה', 'בצקים ומאפים קפואים');

  SELECT id INTO veg FROM "Category" WHERE name = 'ירקות קפואים';
  SELECT id INTO fruit FROM "Category" WHERE name = 'פירות קפואים';
  SELECT id INTO fries FROM "Category" WHERE name = 'צ׳יפס ותפוחי אדמה';
  SELECT id INTO dough FROM "Category" WHERE name = 'בצקים ומאפים קפואים';

  -- רק מוצרים קפואים מפירות וירקות או ממאפים ובצקים. הספקים שלהם מקבלים את מחלקת הקפואים כתחום
  CREATE TEMP TABLE frozen_moves AS
  SELECT p.id,
    CASE
      WHEN p.name ILIKE '%צ׳יפס%' OR p.name ILIKE '%צ''יפס%' OR p.name ILIKE '%ציפס%'
        OR p.name ILIKE '%פריט%' OR p.name ILIKE '%תפוחי אדמה%' THEN fries
      WHEN r.name = 'מאפים ובצקים' THEN dough
      WHEN c.name = 'פירות' THEN fruit
      ELSE veg
    END AS dst
  FROM "Product" p
  JOIN "Category" c ON c.id = p."categoryId"
  JOIN "Category" r ON r.id = c."parentId"
  WHERE p.storage = 'FROZEN' AND r.name IN ('פירות וירקות', 'מאפים ובצקים');

  INSERT INTO "SupplierCategory" ("supplierId", "categoryId")
  SELECT DISTINCT o."supplierId", root
  FROM "SupplierOffer" o JOIN frozen_moves m ON m.id = o."productId"
  JOIN "Supplier" s ON s.id = o."supplierId"
  WHERE NOT s."allCategories"
  ON CONFLICT DO NOTHING;

  UPDATE "Product" p SET "categoryId" = m.dst FROM frozen_moves m WHERE m.id = p.id;
  DROP TABLE frozen_moves;
END $$;

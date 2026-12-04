-- הגנה נוספת (Row Level Security) לכל הטבלאות.
-- האפליקציה ניגשת למסד רק מהשרת, כבעלת הטבלאות, ולכן RLS לא משנה לה דבר.
-- ב-Supabase זה חוסם גישה ישירה לטבלאות דרך ה-API הציבורי (anon / authenticated).
-- טבלה חדשה במיגרציה עתידית צריכה גם היא ENABLE ROW LEVEL SECURITY.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = current_schema() LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

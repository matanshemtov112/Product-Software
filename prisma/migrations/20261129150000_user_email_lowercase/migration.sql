-- אימייל נשמר תמיד באותיות קטנות ובלי רווחים, כך שהאינדקס הייחודי על email מונע גם כפילות כמו Dana@x.com מול dana@x.com.
-- NOT VALID: נאכף על כל רשומה חדשה או מעודכנת, בלי להכשיל עדכון של מסד קיים.
ALTER TABLE "User" ADD CONSTRAINT "User_email_lowercase" CHECK (email = lower(btrim(email))) NOT VALID;

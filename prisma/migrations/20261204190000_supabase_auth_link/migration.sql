-- קישור בין המשתמש במערכת לבין המשתמש שלו ב-Supabase Auth (כניסה עם Google או קוד SMS)
ALTER TABLE "User" ADD COLUMN "authUserId" TEXT;
CREATE UNIQUE INDEX "User_authUserId_key" ON "User"("authUserId");

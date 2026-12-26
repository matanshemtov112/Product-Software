-- סלי, הדמות של העוזר החכם: כל משתמש יכול לכבות אותה מפינת המסך
ALTER TABLE "User" ADD COLUMN "saliHidden" BOOLEAN NOT NULL DEFAULT false;

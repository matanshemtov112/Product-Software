import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * בדיקה סטטית: נכשלת אם מישהו מוסיף דף, layout, פעולה או נתיב API של ניהול בלי הגנה בצד השרת.
 * כל דף/layout תחת src/app/admin חייב להתחיל ב-await requireAdmin(), כל פעולה ב-await adminAction(),
 * וכל נתיב API של ניהול חייב לבדוק isVerifiedAdmin לפני שהוא ניגש למסד.
 */
const ROOT = join(__dirname, "..", "..", "..");
const APP = join(ROOT, "src", "app");
const ADMIN = join(APP, "admin");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const rel = (f: string) => relative(ROOT, f);
const source = (f: string) => readFileSync(f, "utf8");
const isClient = (s: string) => /^\s*["']use client["']/.test(s);
const isServerActions = (s: string) => /^\s*["']use server["']/.test(s);

/** גוף הפונקציה שמתחיל אחרי ההכרזה (עד הפונקציה הבאה שמיוצאת) */
function body(s: string, start: number): string {
  const rest = s.slice(start);
  const next = rest.slice(1).search(/\nexport\s/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

/** ה-await הראשון בגוף הפונקציה */
const firstAwait = (b: string) => /await\s+([\w.]+)\s*\(/.exec(b)?.[1] ?? null;

const adminFiles = walk(ADMIN).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));

/** קבצים של Next שלא טוענים מידע ואין צורך שיבדקו הרשאה */
const NO_DATA_SEGMENTS = new Set(["loading.tsx", "error.tsx", "not-found.tsx"]);

describe("admin area is locked on the server", () => {
  it("finds the admin area files", () => {
    expect(adminFiles.length).toBeGreaterThan(10);
  });

  it("every admin page, layout and template starts with await requireAdmin()", () => {
    const bad: string[] = [];
    for (const f of adminFiles) {
      const name = f.split(/[\\/]/).pop()!;
      if (!/^(page|layout|template|default)\.tsx?$/.test(name)) continue;
      const s = source(f);
      const at = s.search(/export\s+default\s+async\s+function/);
      if (at === -1 || firstAwait(body(s, at)) !== "requireAdmin") bad.push(rel(f));
    }
    expect(bad, "דפים בלי await requireAdmin() בתחילת הפונקציה").toEqual([]);
  });

  it("every exported admin server action starts with await adminAction()", () => {
    const bad: string[] = [];
    let count = 0;
    for (const f of adminFiles) {
      const s = source(f);
      if (!isServerActions(s)) continue;
      for (const m of s.matchAll(/export\s+(?:async\s+function\s+(\w+)|const\s+(\w+)\s*=)/g)) {
        count++;
        const name = m[1] ?? m[2];
        if (!m[1] || firstAwait(body(s, m.index!)) !== "adminAction") bad.push(`${rel(f)}: ${name}`);
      }
    }
    expect(count).toBeGreaterThan(10);
    expect(bad, "פעולות ניהול בלי await adminAction() בהתחלה").toEqual([]);
  });

  it("admin pages do not define inline server actions (they would skip adminAction)", () => {
    const bad = adminFiles.filter((f) => {
      const s = source(f);
      return !isServerActions(s) && /["']use server["']/.test(s);
    });
    expect(bad.map(rel)).toEqual([]);
  });

  it("no other admin server file reads the database without being a guarded page or action", () => {
    const bad = adminFiles.filter((f) => {
      const s = source(f);
      const name = f.split(/[\\/]/).pop()!;
      if (isClient(s) || isServerActions(s) || NO_DATA_SEGMENTS.has(name)) return false;
      if (/^(page|layout|template|default)\.tsx?$/.test(name)) return false;
      return /from\s+["']@\/lib\/db["']/.test(s) && !/await\s+requireAdmin\(/.test(s);
    });
    expect(bad.map(rel), "קבצים באזור הניהול שקוראים מהמסד בלי requireAdmin").toEqual([]);
  });

  it("route handlers in the admin area or under /api/admin check isVerifiedAdmin first", () => {
    const routes = [
      ...adminFiles.filter((f) => /[\\/]route\.ts$/.test(f)),
      ...walk(join(APP, "api")).filter((f) => /[\\/]api[\\/]admin[\\/].*route\.ts$/.test(f)),
    ];
    const bad = routes.filter((f) => {
      const s = source(f);
      const guard = s.search(/isVerifiedAdmin\(|requireAdmin\(/);
      const dbUse = s.search(/\bdb\./);
      return guard === -1 || (dbUse !== -1 && dbUse < guard);
    });
    expect(bad.map(rel)).toEqual([]);
  });

  it("API routes that give admins extra access use isVerifiedAdmin (role + 2FA), not just the cookie role", () => {
    const bad = walk(join(APP, "api"))
      .filter((f) => /route\.ts$/.test(f))
      .filter((f) => {
        const s = source(f);
        return /role\s*[!=]==?\s*["']ADMIN["']/.test(s) && !/isVerifiedAdmin\(/.test(s);
      });
    expect(bad.map(rel)).toEqual([]);
  });

  it("the middleware also sends /admin to the login page without an admin cookie", () => {
    const s = source(join(ROOT, "src", "middleware.ts"));
    expect(s).toMatch(/\{\s*prefix:\s*"\/admin",\s*role:\s*"ADMIN"\s*\}/);
  });

  it("requireRole('ADMIN') itself demands active 2FA", () => {
    const s = source(join(ROOT, "src", "lib", "auth", "current.ts"));
    expect(s).toMatch(/role === "ADMIN" && !\(await currentUser\(session\.userId\)\)\?\.totpEnabledAt\) redirect/);
  });
});

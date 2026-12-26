import type { Instrumentation } from "next";

/** כל שגיאת שרת (דף, פעולה, API) נרשמת ונשלחת כהתראה למנהלי המערכת. ראו src/lib/monitoring.ts */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const err = error as Error & { digest?: string };
  // הפניות (redirect) ודפים שלא נמצאו הן לא תקלות
  if (err.digest?.startsWith("NEXT_REDIRECT") || err.digest?.startsWith("NEXT_HTTP_ERROR_FALLBACK")) return;
  const { reportServerError } = await import("@/lib/monitoring");
  await reportServerError({
    message: err.message ?? String(error),
    digest: err.digest,
    path: request.path,
    method: request.method,
    kind: context.routeType,
  });
};

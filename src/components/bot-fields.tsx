"use client";

import Script from "next/script";

/** שדות נגד בוטים לטופס ציבורי. stamp ו-siteKey מגיעים מהשרת (formStamp, turnstileSiteKey) */
export function BotFields({ stamp, siteKey }: { stamp: string; siteKey?: string | null }) {
  return (
    <>
      <input type="hidden" name="formStamp" value={stamp} />
      {/* מלכודת: מוסתרת מאנשים ומקוראי מסך, בוטים ממלאים אותה */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clipPath: "inset(50%)",
          whiteSpace: "nowrap",
          opacity: 0,
          pointerEvents: "none",
        }}
      >
        <label>
          אתר אינטרנט
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      {siteKey ? (
        <>
          <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" async defer />
          <div className="cf-turnstile" data-sitekey={siteKey} data-language="he" data-size="flexible" />
        </>
      ) : null}
    </>
  );
}

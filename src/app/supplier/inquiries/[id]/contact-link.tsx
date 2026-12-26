"use client";

/**
 * קישור לטלפון / וואטסאפ / אימייל של העסק, שנספר במשפך הפניות.
 * הלחיצה נשלחת ב-sendBeacon (לא מעכב ולא נחסם כשהדף עובר לאפליקציה אחרת), והקישור ממשיך כרגיל.
 */
export function ContactLink({
  inquiryId,
  via,
  href,
  className,
  children,
}: {
  inquiryId: string;
  via: "call" | "whatsapp" | "email";
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  const track = () => {
    const body = JSON.stringify({ inquiryId, via });
    try {
      if (!navigator.sendBeacon?.("/api/leads/contact", new Blob([body], { type: "application/json" }))) {
        void fetch("/api/leads/contact", { method: "POST", body, keepalive: true });
      }
    } catch {
      // מעקב לא עוצר את הקישור
    }
  };
  const external = via === "whatsapp";
  return (
    <a
      href={href}
      onClick={track}
      onAuxClick={track}
      className={className}
      dir="ltr"
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

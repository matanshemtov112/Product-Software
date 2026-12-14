import { trustFor } from "@/lib/ratings/trust";
import {
  trustLines,
  type TrustData,
  type TrustLine,
} from "@/lib/ratings/trust-text";

const MARK: Record<TrustLine["tone"], { sign: string; className: string }> = {
  good: { sign: "✓", className: "text-good" },
  warn: { sign: "!", className: "text-danger" },
  neutral: { sign: "•", className: "text-muted" },
};

/** רשימת אותות האמינות של ספק, כמו שנמדדו במערכת */
export function TrustList({
  data,
  className = "",
}: {
  data: TrustData;
  className?: string;
}) {
  return (
    <ul className={`flex flex-col gap-0.5 ${className}`}>
      {trustLines(data).map((l) => (
        <li key={l.text} className="flex gap-1.5">
          <span
            aria-hidden
            className={`w-3 shrink-0 text-center font-bold ${MARK[l.tone].className}`}
          >
            {MARK[l.tone].sign}
          </span>
          <span>{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** אותות האמינות של ספק אחד (טוען בעצמו) */
export async function TrustSignals({
  supplierId,
  className,
}: {
  supplierId: string;
  className?: string;
}) {
  return <TrustList data={await trustFor(supplierId)} className={className} />;
}

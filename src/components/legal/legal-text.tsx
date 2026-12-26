import Link from "next/link";
import type { ReactNode } from "react";

/**
 * מציג נוסח משפטי שנכתב ב-Markdown פשוט: כותרות ###, פסקאות, **הדגשה**, [קישור](כתובת),
 * רשימות (- או 1.) וטבלאות (| א | ב |). רק מה שהמסמכים שלנו צריכים.
 */
export function LegalText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    const key = blocks.length;
    const heading = /^(#{3,4})\s+(.*)$/.exec(line);
    if (heading) {
      const Tag = heading[1].length === 3 ? "h2" : "h3";
      // "### כותרת {#id}": עוגן לקישור ישיר לפרק
      const anchor = /\s*\{#([\w-]+)\}$/.exec(heading[2]);
      const title = anchor ? heading[2].slice(0, anchor.index) : heading[2];
      blocks.push(
        <Tag
          key={key}
          id={anchor?.[1]}
          className={Tag === "h2" ? "mt-4 scroll-mt-4 text-lg font-bold" : "mt-2 scroll-mt-4 font-semibold"}
        >
          {inline(title)}
        </Tag>,
      );
      i++;
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div key={key} className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j} scope="col" className="border-b border-border px-2 py-1.5 text-start font-semibold">
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((r, k) => (
                <tr key={k}>
                  {r.map((c, j) => (
                    <td key={j} className="border-b border-border px-2 py-1.5 align-top">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const bullet = /^[-*]\s+/;
    const numbered = /^\d+\.\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const marker = ordered ? numbered : bullet;
      const items: string[] = [];
      while (i < lines.length && marker.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(marker, ""));
        i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={key} className={`${ordered ? "list-decimal" : "list-disc"} flex flex-col gap-1 ps-5`}>
          {items.map((it, j) => (
            <li key={j}>{inline(it)}</li>
          ))}
        </List>,
      );
      continue;
    }
    blocks.push(<p key={key}>{inline(line)}</p>);
    i++;
  }
  return <div className="flex flex-col gap-3 leading-relaxed">{blocks}</div>;
}

/** **הדגשה** ו-[טקסט](כתובת) בתוך שורה */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={m.index}>{m[1]}</strong>);
    else {
      const href = m[3];
      out.push(
        href.startsWith("/") ? (
          <Link key={m.index} href={href} className="text-accent-text underline">
            {m[2]}
          </Link>
        ) : href.startsWith("https://") ? (
          <a key={m.index} href={href} target="_blank" rel="noopener noreferrer" className="text-accent-text underline">
            {m[2]}
          </a>
        ) : (
          m[2]
        ),
      );
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** מסך טעינה קל בזמן מעבר בין דפים: מופיע מיד בלחיצה, עד שהדף עצמו מוכן */
export function PageSkeleton() {
  const bar = "rounded-full bg-sand motion-safe:animate-pulse";
  return (
    <div className="flex flex-col gap-4" role="status" aria-label="טוען">
      <div className={`h-7 w-48 ${bar}`} />
      <div className={`h-4 w-72 max-w-full ${bar}`} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <div className={`h-5 w-40 ${bar}`} />
          <div className={`h-4 w-full ${bar}`} />
          <div className={`h-4 w-5/6 ${bar}`} />
        </div>
      ))}
      <span className="sr-only">טוען…</span>
    </div>
  );
}

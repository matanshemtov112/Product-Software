"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormError, SubmitButton } from "@/components/form";
import { acceptPendingTerms } from "./actions";

export function AcceptForm({ items }: { items: { doc: string; label: string; href: string | null }[] }) {
  const [state, action, pending] = useActionState(acceptPendingTerms, {});
  return (
    <form action={action} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 text-sm">
      {items.map((item) => (
        <label key={item.doc} className="flex items-start gap-2">
          <input type="checkbox" name={item.doc} required className="mt-1 accent-accent" />
          <span>
            {item.label}
            {item.href && (
              <>
                {" "}
                (
                <Link href={item.href} target="_blank" className="text-accent-text underline">
                  לקריאה
                </Link>
                )
              </>
            )}
          </span>
        </label>
      ))}
      <FormError message={state.error} />
      <SubmitButton pending={pending}>אישור והמשך</SubmitButton>
    </form>
  );
}

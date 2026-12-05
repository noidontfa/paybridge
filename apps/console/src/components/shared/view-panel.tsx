import { useId, type ReactNode } from 'react';
import { panelClass } from '@/components/shared/panel';

/** One titled group of read-only values on a view page. */
export function ViewPanel({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`${panelClass} flex min-w-0 flex-col gap-4`}>
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Label and value pairs inside a `ViewPanel`. */
export function Details({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-sm wrap-anywhere">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

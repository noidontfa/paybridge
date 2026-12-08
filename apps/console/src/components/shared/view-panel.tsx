import { useId, type ReactNode } from 'react';
import { CopyButton } from '@/components/shared/copy-button';
import { panelClass } from '@/components/shared/panel';
import { cn } from '@paybridge/ui/cn';

/**
 * One titled group of read-only values on a view page. `label` names the region
 * when the visible title is too general to find it by, and `actions` sit beside the title.
 */
export function ViewPanel({
  title,
  label,
  actions,
  tone,
  children,
}: {
  title: string;
  label?: string;
  actions?: ReactNode;
  tone?: 'destructive';
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-label={label}
      aria-labelledby={label ? undefined : id}
      className={cn(panelClass, 'flex min-w-0 flex-col gap-4', tone === 'destructive' && 'ring-destructive/30')}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className={cn('text-base font-semibold', tone === 'destructive' && 'text-destructive')}>
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** Label and value pairs inside a `ViewPanel`. `className` adds columns on a panel that spans the page. */
export function Details({ items, className }: { items: readonly { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-4 sm:grid-cols-2', className)}>
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-sm wrap-anywhere">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** An identifier or address in a `Details` value, with its copy button. */
export function Copyable({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className="min-w-0 font-mono break-all">{value}</span>
      <CopyButton value={value} label={label} />
    </span>
  );
}

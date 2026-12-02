/**
 * The small component set docs pages use without importing: Step, Screenshot,
 * Callout and Snippet (`src/mdx-components.tsx` registers them).
 */
import { InfoIcon, ShieldIcon, TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { CopyButton } from '@/components/shared/copy-button';

/** A numbered step. Wrap Steps in nothing: the counter runs over the whole page section. */
export function Step({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="my-4 flex gap-3 [counter-increment:docs-step]">
      <span
        aria-hidden
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground before:content-[counter(docs-step)]"
      />
      <div className="min-w-0 flex-1">
        <h3 className="font-medium">{title}</h3>
        <div className="mt-1 space-y-2 text-sm text-muted-foreground">{children}</div>
      </div>
    </section>
  );
}

/** An image of a real Console screen, at a fixed width, with a caption. `src` is under `/docs/`. */
export function Screenshot({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="mx-auto my-4 max-w-[720px]">
      {/* Fixed width: the screenshots are taken at one viewport. */}
      <img src={src} alt={alt} width={720} className="h-auto w-full rounded-lg border" />
      {caption && <figcaption className="mt-1 text-center text-xs text-muted-foreground">{caption}</figcaption>}
    </figure>
  );
}

const CALLOUTS = {
  note: { icon: InfoIcon, label: 'Note', style: 'border-border bg-muted/40' },
  warning: { icon: TriangleAlertIcon, label: 'Warning', style: 'border-destructive/40 bg-destructive/5' },
  admin: { icon: ShieldIcon, label: 'Admin only', style: 'border-primary/40 bg-primary/5' },
} as const;

export function Callout({ type = 'note', children }: { type?: keyof typeof CALLOUTS; children?: ReactNode }) {
  const { icon: Icon, label, style } = CALLOUTS[type];
  return (
    <aside aria-label={label} className={`my-4 flex gap-2 rounded-lg border p-3 text-sm ${style}`}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{label}</p>
        <div>{children}</div>
      </div>
    </aside>
  );
}

/** A block of code with a copy button. Pass the code as `code`, not as MDX children, so it stays exact. */
export function Snippet({ code, label = 'snippet' }: { code: string; label?: string }) {
  return (
    <div className="relative my-4 rounded-lg border bg-muted/40">
      <div className="absolute top-1 right-1">
        <CopyButton value={code} label={label} />
      </div>
      <pre aria-label={label} className="overflow-x-auto p-3 pr-10 text-xs">
        <code>{code}</code>
      </pre>
    </div>
  );
}

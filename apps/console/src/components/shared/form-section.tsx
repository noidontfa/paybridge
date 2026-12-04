import { useId, type ReactNode } from 'react';
import { panelClass } from '@/components/shared/panel';

export const fieldClass = 'flex min-w-0 flex-col gap-1.5';
export const labelClass = 'text-sm font-medium';

/** One titled group of fields, drawn as a panel. */
export function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className={panelClass}>
      <fieldset aria-describedby={hint ? id : undefined} className="min-w-0">
        <legend className="text-base font-semibold">{title}</legend>
        {hint && (
          <p id={id} className="mt-1 text-sm text-muted-foreground">
            {hint}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-4">{children}</div>
      </fieldset>
    </div>
  );
}

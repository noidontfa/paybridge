'use client';

import type { ComponentProps } from 'react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@paybridge/ui/cn';

type OptionSelectProps<T extends string> = Pick<ComponentProps<typeof SelectTrigger>, 'id' | 'aria-label' | 'className'> & {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
};

/**
 * Pick one value from a short list, on shadcn's Select. The list opens below
 * the control. A value that matches no option (a stale URL, options still
 * loading) shows as the first option.
 */
export function OptionSelect<T extends string>({ value, options, onChange, className, ...trigger }: OptionSelectProps<T>) {
  const shown = options.some((option) => option.value === value) ? value : options[0]?.value;
  return (
    <Select
      items={options}
      value={shown ?? null}
      onValueChange={(next) => {
        // Base UI also reports picking the current option again; that is not a change.
        if (next !== null && next !== value) onChange(next);
      }}
    >
      {/* An empty value ("All …", "None") is a real choice here, not a placeholder. */}
      <SelectTrigger className={cn('max-w-full data-placeholder:text-foreground', className)} {...trigger}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start" className="w-auto max-w-(--available-width) min-w-(--anchor-width)">
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <span className="whitespace-normal wrap-anywhere">{option.label}</span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

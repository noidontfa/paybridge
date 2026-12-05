'use client';

import { cn } from '@paybridge/ui/cn';
import { OVERVIEW_RANGES, RANGE_LABELS, type OverviewRange } from '@/features/overview/utils/overview-range';

/** Segmented control for the Overview range; the page keeps the choice in the URL. */
export function RangeSelector({ value, onChange }: { value: OverviewRange; onChange: (range: OverviewRange) => void }) {
  return (
    <div role="radiogroup" aria-label="Range" className="inline-flex rounded-lg border bg-muted p-0.5">
      {OVERVIEW_RANGES.map((range) => {
        const checked = range === value;
        return (
          <button
            key={range}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={RANGE_LABELS[range]}
            onClick={() => onChange(range)}
            className={cn(
              'min-h-control-sm min-w-control-sm cursor-pointer rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
              checked && 'bg-background font-semibold text-foreground shadow-sm ring-1 ring-input',
            )}
          >
            {range}
          </button>
        );
      })}
    </div>
  );
}

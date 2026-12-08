import { formatAbsoluteTime, formatRelativeTime } from '@/utils/format';

/**
 * Local absolute time with a relative hint ("25 Nov 2026, 14:30:05 (3 days ago)").
 * `compact` keeps a table row to one line: the hint moves to the hover title.
 */
export function TimeText({ iso, compact = false }: { iso: string; compact?: boolean }) {
  if (compact) {
    return (
      <time dateTime={iso} title={formatRelativeTime(iso)} className="whitespace-nowrap tabular-nums">
        {formatAbsoluteTime(iso)}
      </time>
    );
  }
  return (
    // The date never breaks; the relative hint drops to its own line when the cell is narrow.
    <time dateTime={iso} className="inline-flex flex-wrap items-baseline gap-x-1">
      <span className="whitespace-nowrap">{formatAbsoluteTime(iso)}</span>
      <span className="whitespace-nowrap text-muted-foreground">({formatRelativeTime(iso)})</span>
    </time>
  );
}

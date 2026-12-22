'use client';

import { useState } from 'react';
import { plural, type CycleSummary } from '@/lib/insights/cycles';
import { CycleBar } from './CycleBar';
import { Card, Hint, PhaseLegend, shortDate } from './parts';

const FIRST = 6;

function deltaLabel(c: CycleSummary): string {
  if (c.isCurrent) return 'so far';
  if (c.maybeMissed) return 'gap';
  if (c.delta === 0) return 'usual';
  return `${c.delta! > 0 ? '+' : '−'}${Math.abs(c.delta!)}`;
}

/** Every cycle ever logged, newest first. Tap one for its whole story. */
export function CycleList({ cycles, usual, onOpen }: {
  cycles: CycleSummary[]; // oldest first
  usual: number;
  onOpen: (c: CycleSummary) => void;
}) {
  const [all, setAll] = useState(false);
  const newest = [...cycles].reverse();
  const shown = all ? newest : newest.slice(0, FIRST);
  // One long gap should not shrink every other bar to a stub.
  const scale = Math.max(usual, ...cycles.filter((c) => !c.maybeMissed).map((c) => Math.min(c.days.length, 50)));

  return (
    <Card title="Every cycle" aside={<span className="text-[12px]" style={{ color: 'var(--color-foreground-muted)' }}>{plural(cycles.length, 'cycle')} logged</span>}>
      <div className="-mx-2">
        {shown.map((c, i) => {
          const days = c.length ?? c.daysSoFar;
          return (
            <button key={c.id ?? c.number} type="button" onClick={() => onOpen(c)}
              aria-label={`Cycle from ${shortDate(c.start)}, ${plural(days, 'day')}${c.isCurrent ? ' so far' : ''}${c.periodLength ? `, period ${plural(c.periodLength, 'day')}` : ''}. Open details.`}
              className="w-full flex items-center gap-3 px-2 py-2.5 rounded-[var(--radius-sm)] text-left active:scale-[0.985]"
              style={{ transition: 'transform 0.1s ease' }}>
              <span className="w-[58px] flex-shrink-0">
                <span className="block text-[13px] font-semibold leading-tight">{shortDate(c.start)}</span>
                <span className="block text-[11px] mt-0.5" style={{ color: 'var(--color-foreground-muted)' }}>
                  {c.isCurrent ? 'Now' : c.periodLength ? `${c.periodLength}d period` : 'No end set'}
                </span>
              </span>
              <span className="flex-1 min-w-0"><CycleBar cycle={c} scale={scale} order={i} /></span>
              <span className="w-[42px] flex-shrink-0 text-right">
                <span className="block text-[15px] font-bold leading-tight tabular-nums">{days}</span>
                <span className="block text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--color-foreground-muted)' }}>{deltaLabel(c)}</span>
              </span>
              <span aria-hidden="true" className="text-[16px] -ml-1.5" style={{ color: 'var(--color-foreground-muted)' }}>›</span>
            </button>
          );
        })}
      </div>
      {newest.length > FIRST && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
          className="w-full mt-2 py-2.5 rounded-full text-[13px] font-semibold active:scale-[0.98]"
          style={{ background: 'var(--color-surface)', color: 'var(--color-accent)', transition: 'transform 0.1s ease' }}>
          {all ? 'Show fewer' : `Show all ${newest.length}`}
        </button>
      )}
      <PhaseLegend className="mt-3" />
      <Hint className="mt-2">Period days are the ones you logged. The other phases are estimated from each cycle&apos;s own length.</Hint>
    </Card>
  );
}

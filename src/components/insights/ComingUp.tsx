'use client';

import type { PredictionResult } from '@/types/app';
import { PHASE_META } from '@/types/app';
import { cap, plural, type Upcoming } from '@/lib/insights/cycles';
import { addDays, toISODate } from '@/lib/utils/dates';
import { Card, dateRange, Hint } from './parts';

/** The next two weeks, from the prediction and from your own past cycles. */
export function ComingUp({ prediction, upcoming }: { prediction: PredictionResult; upcoming: Upcoming[] }) {
  if (!prediction.hasData) return null;
  const r = prediction.nextPeriodConfidenceRange;
  const until = prediction.daysUntilNextPeriod;
  const window = dateRange(toISODate(addDays(prediction.nextPeriodDate, -r)), toISODate(addDays(prediction.nextPeriodDate, r)));
  const rows = [
    {
      key: 'period',
      color: PHASE_META.period.color,
      title: 'Next period',
      when: until < 0 ? `${plural(-until, 'day')} later than expected` : window,
      detail: until < 0 ? 'Cycles shift for all sorts of reasons. Log it when it comes and the estimate will reset.' : until === 0 ? 'Expected around today' : `In about ${plural(until, 'day')}`,
    },
    ...upcoming.slice(0, 4).map((u) => ({
      key: u.name,
      color: 'var(--color-accent)',
      title: cap(u.name),
      when: u.now ? 'Around now' : dateRange(u.from, u.to),
      detail: `It came at this point in ${u.cyclesWith} of ${u.cyclesSeen} cycles`,
    })),
  ];
  return (
    <Card title="What may be coming">
      {rows.map((row, i) => (
        <div key={row.key} className="flex gap-3 py-2.5" style={i ? { boxShadow: 'inset 0 1px 0 var(--color-border)' } : undefined}>
          <span className="w-[8px] h-[8px] rounded-full mt-[6px] flex-shrink-0" style={{ background: row.color }} />
          <div className="flex-1 min-w-0">
            <div className="flex justify-between gap-3">
              <span className="text-[14px] font-semibold">{row.title}</span>
              <span className="text-[13px] font-semibold text-right">{row.when}</span>
            </div>
            <p className="text-[12px] leading-snug mt-0.5" style={{ color: 'var(--color-foreground-muted)' }}>{row.detail}</p>
          </div>
        </div>
      ))}
      {upcoming.length === 0 && until >= 0 && (
        <Hint className="mt-1">Note your symptoms over a couple of cycles and Nila will start giving you a heads-up on the ones that repeat.</Hint>
      )}
    </Card>
  );
}

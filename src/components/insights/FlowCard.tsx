'use client';

import { motion } from 'framer-motion';
import { flowWord, type FlowDay } from '@/lib/insights/cycles';
import { Card, Hint } from './parts';

const H = 84;

/** Your usual period, day by day. */
export function FlowCard({ profile, usualPeriod }: { profile: FlowDay[]; usualPeriod: number }) {
  if (profile.length === 0) {
    return (
      <Card title="Your usual period">
        <Hint>Note your flow while a period is on, and the shape of a usual one will build here, day by day.</Hint>
      </Card>
    );
  }
  const last = Math.max(usualPeriod, ...profile.map((d) => d.day));
  const byDay = new Map(profile.map((d) => [d.day, d]));
  const peak = profile.reduce((a, b) => (b.level > a.level ? b : a));
  return (
    <Card title="Your usual period">
      <p className="text-[14px] leading-relaxed mb-3">
        {peak.level >= 2.5
          ? `Day ${peak.day} tends to be the ${flowWord(peak.level) === 'heavy' ? 'heaviest' : 'fullest'}.`
          : 'Your flow tends to stay light throughout.'}
      </p>
      <div className="flex items-end gap-2" style={{ height: H + 40 }}>
        {Array.from({ length: last }, (_, i) => {
          const d = byDay.get(i + 1);
          return (
            <div key={i} className="flex-1 flex flex-col items-center justify-end min-w-0"
              role="img" aria-label={`Day ${i + 1}: ${d ? flowWord(d.level) : 'nothing logged'}`}>
              <span className="text-[11px] mb-1 whitespace-nowrap" style={{ color: 'var(--color-foreground-muted)' }}>
                {d ? (flowWord(d.level) === 'spotting' ? 'spots' : flowWord(d.level)) : ''}
              </span>
              <motion.div className="w-full max-w-[24px] origin-bottom" initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }}
                transition={{ type: 'spring', stiffness: 180, damping: 18, delay: i * 0.06 }} style={{
                height: d ? Math.max(6, (d.level / 4) * H) : 3,
                borderRadius: '6px 6px 0 0',
                background: d ? 'var(--color-phase-period)' : 'var(--color-border)',
              }} />
              <span className="text-[12px] font-semibold mt-1.5">{i + 1}</span>
            </div>
          );
        })}
      </div>
      <Hint className="mt-2">Average flow for each day of your period, from the days you noted it.</Hint>
    </Card>
  );
}

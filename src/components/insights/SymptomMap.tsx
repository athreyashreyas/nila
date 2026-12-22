'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { PredictionResult } from '@/types/app';
import { cap, windowInWords, type SymptomPattern } from '@/lib/insights/cycles';
import { PhaseRibbon } from './PhaseRibbon';
import { Card, Hint } from './parts';

const FIRST = 5;

/** Which days of a cycle each symptom tends to turn up on, across every cycle. */
export function SymptomMap({ patterns, prediction }: { patterns: SymptomPattern[]; prediction: PredictionResult }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const usual = prediction.estimatedCycleLength;
  const shown = all ? patterns : patterns.slice(0, FIRST);

  return (
    <Card title="When symptoms visit">
      {patterns.length === 0 ? (
        <Hint>Note how you feel in a check-in, and this will show which days of your cycle each symptom tends to arrive on.</Hint>
      ) : (
        <>
          <div className="flex flex-col gap-3.5">
            {shown.map((p) => {
              const on = open === p.name;
              return (
                <button key={p.name} type="button" aria-expanded={on} onClick={() => setOpen(on ? null : p.name)} className="text-left">
                  <span className="flex justify-between items-baseline mb-1.5">
                    <span className="text-[13px] font-semibold">{cap(p.name)}</span>
                    <span className="text-[12px]" style={{ color: 'var(--color-foreground-muted)' }}>
                      {p.cyclesWith} of {p.cyclesSeen} cycles
                    </span>
                  </span>
                  <span className="flex gap-[2px] h-[18px]" aria-hidden="true">
                    {p.heat.map((h, i) => (
                      <motion.span key={i} className="flex-1 rounded-[3px]"
                        style={{ background: h ? 'var(--color-accent)' : 'var(--color-border)' }}
                        initial={{ opacity: 0, scaleY: 0.3 }}
                        whileInView={{ opacity: h ? 0.22 + h * 0.78 : h === null ? 0.3 : 0.65, scaleY: 1 }}
                        viewport={{ once: true }} transition={{ duration: 0.3, delay: i * 0.012 }} />
                    ))}
                  </span>
                  {on && (
                    <span className="block text-[13px] leading-relaxed mt-2">
                      {p.window
                        ? `Mostly ${windowInWords(p.window, usual, prediction.estimatedPeriodLength)}.`
                        : p.cyclesWith < 2
                          ? 'Noted in one cycle so far. A second will show whether it keeps a pattern.'
                          : 'Spread through your cycle, with no single stretch it keeps to.'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <PhaseRibbon prediction={prediction} className="mt-3" />
          {patterns.length > FIRST && (
            <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
              className="w-full mt-3 py-2.5 rounded-full text-[13px] font-semibold active:scale-[0.98]"
              style={{ background: 'var(--color-surface)', color: 'var(--color-accent)', transition: 'transform 0.1s ease' }}>
              {all ? 'Show fewer' : `Show all ${patterns.length}`}
            </button>
          )}
          <Hint className="mt-3">A deeper square means more of your cycles had it around that day. Tap a symptom to read it in words.</Hint>
        </>
      )}
    </Card>
  );
}

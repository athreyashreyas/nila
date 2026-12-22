'use client';

import { useState } from 'react';
import type { PredictionResult } from '@/types/app';
import { appointmentSummary, typicalChecks, type CycleSummary } from '@/lib/insights/cycles';
import { Card, Hint } from './parts';

/** How your numbers sit beside the ranges clinicians use, and a record to take with you. */
export function TypicalCard({ cycles, prediction }: { cycles: CycleSummary[]; prediction: PredictionResult }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const checks = typicalChecks(cycles, prediction);
  const known = checks.filter((c) => c.within !== null);
  const outside = known.filter((c) => c.within === false);

  async function share() {
    const text = appointmentSummary(cycles, prediction);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Cycle summary', text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setState('copied');
      setTimeout(() => setState('idle'), 2500);
    } catch (e) {
      // Closing the share sheet is a choice, not a failure.
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setState('failed');
    }
  }

  return (
    <Card title="Beside the typical ranges">
      <div className="flex flex-col">
        {checks.map((c, i) => (
          <div key={c.key} className="flex items-center gap-3 py-2.5"
            style={i ? { boxShadow: 'inset 0 1px 0 var(--color-border)' } : undefined}>
            <span className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" aria-hidden="true"
              style={{ background: 'var(--color-surface)', color: c.within === false ? 'var(--color-phase-period)' : 'var(--color-phase-ovulation)' }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {c.within === null ? <path d="M3.5 7h7" /> : c.within ? <path d="M3 7.5l2.7 2.7L11 4.5" /> : <path d="M7 3v4.6M7 10.7v.1" />}
              </svg>
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold">{c.label}</p>
              <p className="text-[12px]" style={{ color: 'var(--color-foreground-muted)' }}>Typical: {c.typical}</p>
            </div>
            <span className="text-[14px] font-bold text-right">{c.value}</span>
          </div>
        ))}
      </div>
      <p className="text-[14px] leading-relaxed mt-2.5">
        {known.length === 0
          ? 'A couple of logged cycles and Nila can place your numbers here.'
          : outside.length === 0
            ? 'Everything Nila can see sits inside the typical ranges for adults.'
            : 'Some of this sits outside the typical range for adults. That is often harmless, and worth mentioning to a doctor, who can look at the whole picture.'}
      </p>
      {cycles.length > 0 && (
        <button type="button" onClick={share}
          className="w-full mt-3 py-3 rounded-full text-[13px] font-semibold active:scale-[0.98]"
          style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)', transition: 'transform 0.1s ease' }}>
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'That did not work, try again' : 'Share a summary for a doctor'}
        </button>
      )}
      <Hint className="mt-2.5">
        Ranges are the FIGO ones many clinicians use. Nila notices patterns and cannot diagnose anything. Your summary is written on this device, and it is only readable by others if you send it.
      </Hint>
    </Card>
  );
}

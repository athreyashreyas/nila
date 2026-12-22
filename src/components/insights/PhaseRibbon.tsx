'use client';

import { phaseForCycleDay } from '@/lib/algorithm/prediction';
import { PHASE_META, type CyclePhase, type PredictionResult } from '@/types/app';

/** The usual cycle's phases as a slim labelled axis, to sit under any by-day chart. */
export function PhaseRibbon({ prediction, className = '' }: { prediction: PredictionResult; className?: string }) {
  const n = prediction.estimatedCycleLength;
  const runs: { phase: CyclePhase; count: number }[] = [];
  for (let d = 1; d <= n; d++) {
    const phase = phaseForCycleDay(d, n, prediction.estimatedPeriodLength);
    const last = runs[runs.length - 1];
    if (last?.phase === phase) last.count++;
    else runs.push({ phase, count: 1 });
  }
  return (
    <div className={className} aria-hidden="true">
      <div className="flex gap-[2px]">
        {runs.map((r) => (
          <div key={r.phase} className="min-w-0" style={{ flex: `${r.count} 0 0` }}>
            <div className="h-[4px] rounded-full" style={{ background: PHASE_META[r.phase].color }} />
            {/* Too narrow a phase goes unnamed rather than clipped. */}
            {r.count >= 5 && (
              <p className="text-[11px] mt-1 whitespace-nowrap" style={{ color: 'var(--color-foreground-muted)' }}>
                {r.count >= 6 || r.phase === 'period' ? PHASE_META[r.phase].label : 'Ovulation'}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { PHASE_META, type PredictionResult } from '@/types/app';
import { cap, cycleStory, deltaInWords, plural, type CycleSummary } from '@/lib/insights/cycles';
import { CycleDial } from './CycleDial';
import { DayNote } from './DayNote';
import { dateRange, PhaseLegend, RoundButton, shortDate } from './parts';

/** One cycle, opened up: its length, its days, and what set it apart. */
export function CycleSheet({ cycle, all, prediction, onMove, onClose, onEdit }: {
  cycle: CycleSummary | null;
  all: CycleSummary[]; // oldest first
  prediction: PredictionResult;
  onMove: (c: CycleSummary) => void;
  onClose: () => void;
  onEdit: (c: CycleSummary) => void;
}) {
  return (
    <BottomSheet open={!!cycle} onClose={onClose} maxHeight="92dvh">
      {cycle && (
        <Body key={cycle.id ?? cycle.number} cycle={cycle} all={all} prediction={prediction} onMove={onMove} onClose={onClose} onEdit={onEdit} />
      )}
    </BottomSheet>
  );
}

function Body({ cycle, all, prediction, onMove, onClose, onEdit }: {
  cycle: CycleSummary;
  all: CycleSummary[];
  prediction: PredictionResult;
  onMove: (c: CycleSummary) => void;
  onClose: () => void;
  onEdit: (c: CycleSummary) => void;
}) {
  const [day, setDay] = useState(cycle.isCurrent ? Math.min(cycle.daysSoFar, cycle.days.length) : 1);
  const i = all.findIndex((c) => c.number === cycle.number);
  const story = useMemo(() => cycleStory(cycle, all, prediction), [cycle, all, prediction]);
  const selected = cycle.days[day - 1];
  const length = cycle.length ?? cycle.daysSoFar;

  return (
    <div className="px-5 pt-2 pb-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold" style={{ color: 'var(--color-foreground-muted)' }}>
            {cycle.end ? dateRange(cycle.start, cycle.end) : `Since ${shortDate(cycle.start)}`}
          </p>
          <h2 className="font-display text-[32px] leading-tight">
            {cycle.isCurrent ? `Day ${length}` : plural(length, 'day')}
          </h2>
          <p className="text-[13px]" style={{ color: 'var(--color-foreground-muted)' }}>
            {cycle.isCurrent
              ? `Your cycles usually run ${plural(prediction.estimatedCycleLength, 'day')}`
              : cycle.maybeMissed ? 'Longer than one cycle tends to be' : deltaInWords(cycle.delta ?? 0)}
          </p>
        </div>
        <div className="flex gap-2">
          <RoundButton label="Earlier cycle" disabled={i <= 0} onClick={() => onMove(all[i - 1])}>‹</RoundButton>
          <RoundButton label="Later cycle" disabled={i >= all.length - 1} onClick={() => onMove(all[i + 1])}>›</RoundButton>
          <RoundButton label="Close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
          </RoundButton>
        </div>
      </div>

      <div className="mt-2"><CycleDial cycle={cycle} selected={day} onSelect={setDay} /></div>
      {selected && <DayNote day={selected} />}
      <PhaseLegend className="mt-3 justify-center" />

      <div className="grid grid-cols-3 gap-2 mt-4">
        {[
          { k: 'Period', v: cycle.periodLength ? plural(cycle.periodLength, 'day') : 'Not set', s: cycle.periodOngoing ? 'so far' : '' },
          { k: 'Checked in', v: plural(cycle.loggedDays, 'day'), s: `of ${Math.min(length, cycle.days.length)}` },
          { k: 'Energy', v: cycle.energyAvg !== null ? cycle.energyAvg.toFixed(1) : 'None yet', s: cycle.energyAvg !== null ? 'average of 5' : '' },
        ].map(({ k, v, s }) => (
          <div key={k} className="rounded-[var(--radius-sm)] px-3 py-2.5" style={{ background: 'var(--color-surface)' }}>
            <p className="text-[11px]" style={{ color: 'var(--color-foreground-muted)' }}>{k}</p>
            <p className="text-[15px] font-bold leading-tight mt-0.5">{v}</p>
            {s && <p className="text-[11px]" style={{ color: 'var(--color-foreground-muted)' }}>{s}</p>}
          </div>
        ))}
      </div>

      {story.length > 0 && (
        <div className="mt-5">
          <h3 className="font-display text-[19px] mb-1.5">What stood out</h3>
          {story.map((line) => <p key={line} className="text-[14px] leading-relaxed mb-1">{line}</p>)}
        </div>
      )}

      {cycle.symptoms.length > 0 && (
        <div className="mt-5">
          <h3 className="font-display text-[19px] mb-2">Symptoms, day by day</h3>
          <div className="flex flex-col gap-3">
            {cycle.symptoms.map((s) => (
              <button key={s.name} type="button" onClick={() => setDay(s.days[0])} className="text-left active:opacity-70"
                aria-label={`${cap(s.name)}, on ${s.days.length === 1 ? 'day' : 'days'} ${s.days.join(', ')}`}>
                <span className="flex justify-between text-[13px] mb-1.5">
                  <span className="font-semibold">{cap(s.name)}</span>
                  <span style={{ color: 'var(--color-foreground-muted)' }}>{plural(s.days.length, 'day')}</span>
                </span>
                <span className="flex gap-[2px] h-[10px]" aria-hidden="true">
                  {cycle.days.filter((d) => !d.isFuture).map((d) => {
                    const on = s.days.includes(d.day);
                    return (
                      <span key={d.day} className="flex-1 rounded-[3px]" style={{
                        background: on ? (d.phase ? PHASE_META[d.phase].color : 'var(--color-accent)') : 'var(--color-border)',
                        opacity: on ? 1 : 0.55,
                      }} />
                    );
                  })}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {cycle.notes && (
        <div className="mt-5">
          <h3 className="font-display text-[19px] mb-1">Your note</h3>
          <p className="text-[14px] leading-relaxed">{cycle.notes}</p>
        </div>
      )}

      {cycle.id && (
        <button type="button" onClick={() => onEdit(cycle)}
          className="w-full mt-6 py-3.5 rounded-full text-[14px] font-semibold active:scale-[0.98]"
          style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)', transition: 'transform 0.1s ease' }}>
          Correct the period dates
        </button>
      )}
    </div>
  );
}

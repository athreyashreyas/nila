'use client';

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { phaseForCycleDay } from '@/lib/algorithm/prediction';
import { dayCurve, plural, type CycleSummary } from '@/lib/insights/cycles';
import { PHASE_META, type CyclePhase, type PredictionResult } from '@/types/app';
import { PhaseRibbon } from './PhaseRibbon';
import { Card, Hint, Segmented } from './parts';

const W = 320;
const H = 120;
const PAD = 10;

const ENERGY_WORDS = ['very low', 'low', 'middling', 'good', 'high'];
const MOOD_WORDS = ['low or tired', 'okay', 'good', 'great'];

const PHASE_PHRASE: Record<CyclePhase, string> = {
  period: 'during your period',
  follicular: 'in the stretch after your period',
  ovulation: 'around ovulation',
  luteal: 'in the two weeks before your period',
};

/** Energy or mood across the usual cycle, averaged over every cycle. Drag to read a day. */
export function CurveCard({ cycles, prediction }: { cycles: CycleSummary[]; prediction: PredictionResult }) {
  const [metric, setMetric] = useState<'energy' | 'mood'>('energy');
  const [day, setDay] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const curve = useMemo(() => dayCurve(cycles, prediction, metric), [cycles, prediction, metric]);
  const n = prediction.estimatedCycleLength;
  const [lo, hi] = metric === 'energy' ? [1, 5] : [1, 4];
  // Columns match the squares in the symptom map: a day is a cell, plotted at its centre.
  const x = (d: number) => ((d - 0.5) / n) * W;
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - PAD * 2);
  const word = (v: number) => (metric === 'energy' ? ENERGY_WORDS[Math.round(v) - 1] : MOOD_WORDS[Math.round(v) - 1]);

  // Break the line where nothing has been logged rather than draw through it.
  const runs: { d: number; v: number }[][] = [];
  curve?.values.forEach((v, i) => {
    if (v === null) return;
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1].d === i) last.push({ d: i + 1, v });
    else runs.push([{ d: i + 1, v }]);
  });

  function read(clientX: number) {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    setDay(Math.max(1, Math.min(n, Math.ceil(((clientX - box.left) / box.width) * n))));
  }

  const value = day !== null ? curve?.values[day - 1] ?? null : null;
  const phase = day !== null ? phaseForCycleDay(day, n, prediction.estimatedPeriodLength) : null;
  const noun = metric === 'energy' ? 'energy' : 'mood';

  return (
    <Card title={metric === 'energy' ? 'Your energy' : 'Your mood'} aside={
      <Segmented id="curve" small label="What the curve shows" value={metric} onChange={setMetric}
        options={[{ value: 'energy', label: 'Energy' }, { value: 'mood', label: 'Mood' }]} />
    }>
      {!curve ? (
        <Hint>After about ten check-ins with {noun === 'mood' ? 'a mood' : 'an energy level'}, a curve will form here showing how it tends to move through your cycle.</Hint>
      ) : (
        <>
          <p className="text-[14px] leading-relaxed min-h-[44px]" aria-live="polite">
            {day !== null && phase
              ? <><strong>Day {day}, {PHASE_META[phase].label.toLowerCase()}.</strong> {value === null ? 'Nothing logged around this day yet.' : `Your ${noun} is usually ${word(value)}.`}</>
              : curve.high && curve.low
                ? `Your ${noun} tends to be highest ${PHASE_PHRASE[curve.high]}, and lowest ${PHASE_PHRASE[curve.low]}.`
                : `Your ${noun} holds fairly even through your cycle.`}
          </p>
          <motion.div key={metric} initial={{ clipPath: 'inset(0 100% 0 0)' }} whileInView={{ clipPath: 'inset(0 0% 0 0)' }} viewport={{ once: true }}
            transition={{ duration: 0.8, ease: [0.3, 0, 0.2, 1] }}>
          <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full mt-1 outline-none" style={{ height: H, touchAction: 'pan-y' }}
            role="slider" tabIndex={0} aria-label={`Usual ${noun} by cycle day`} aria-valuemin={1} aria-valuemax={n} aria-valuenow={day ?? undefined}
            aria-valuetext={day !== null ? `Day ${day}: ${value === null ? 'nothing logged' : word(value)}` : undefined}
            onPointerDown={(e) => { down.current = true; e.currentTarget.setPointerCapture(e.pointerId); read(e.clientX); }}
            onPointerMove={(e) => { if (down.current || e.pointerType === 'mouse') read(e.clientX); }}
            onPointerUp={() => { down.current = false; }}
            onPointerCancel={() => { down.current = false; }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse' && !down.current) setDay(null); }}
            onKeyDown={(e) => {
              const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
              if (!by) return;
              e.preventDefault();
              setDay((d) => Math.max(1, Math.min(n, (d ?? 0) + by)));
            }}>
            {[lo, (lo + hi) / 2, hi].map((v) => (
              <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-border)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            {runs.map((run) => {
              const line = run.map((p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
              return (
                <g key={run[0].d}>
                  <path d={`${line} L${x(run[run.length - 1].d)},${H} L${x(run[0].d)},${H} Z`} fill="var(--color-accent)" opacity={0.1} />
                  <path d={line} fill="none" stroke="var(--color-accent)" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
            {day !== null && (
              <line x1={x(day)} x2={x(day)} y1={0} y2={H} stroke="var(--color-foreground)" strokeWidth={1.5} opacity={0.45} vectorEffect="non-scaling-stroke" />
            )}
          </svg>
          </motion.div>
          <PhaseRibbon prediction={prediction} className="mt-1.5" />
          <Hint className="mt-3">From {plural(curve.days, 'check-in')} over {plural(curve.cycles, 'cycle')}. The top is {metric === 'energy' ? 'high energy' : 'a great mood'}. Drag across to read a day.</Hint>
        </>
      )}
    </Card>
  );
}

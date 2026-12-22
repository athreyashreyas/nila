'use client';

import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { phaseRuns, plural, type CycleSummary } from '@/lib/insights/cycles';
import { Card, dateRange, Hint, PhaseLegend, runFill, shortDate } from './parts';

// Your cycles drawn the way a tree keeps its years: the newest outermost, each
// one starting at the top and running clockwise. Rings share one scale, so where
// a ring stops short is where that cycle ended.

const SIZE = 340;
const C = SIZE / 2;
const OUTER = 160;
const HEART = 56; // room in the middle for the words
const MOST = 12;
const SWEEP = 348; // degrees the longest cycle covers

const point = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(C + r * Math.cos(a)).toFixed(2)},${(C + r * Math.sin(a)).toFixed(2)}`;
};

function arc(r: number, from: number, to: number): string {
  return `M${point(r, from)} A${r},${r} 0 ${to - from > 180 ? 1 : 0} 1 ${point(r, to)}`;
}

export function CycleRings({ cycles, onOpen }: { cycles: CycleSummary[]; onOpen: (c: CycleSummary) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const still = useReducedMotion();
  // A gap that is probably two cycles would shrink every honest ring beside it.
  const rings = useMemo(() => cycles.filter((c) => !c.maybeMissed).slice(-MOST).reverse(), [cycles]);
  const longest = Math.max(...rings.map((c) => c.days.length), 1);
  const pitch = Math.min(15, (OUTER - HEART) / rings.length);
  const thick = pitch - 2.5;
  const radius = (i: number) => OUTER - i * pitch - thick / 2;
  const perDay = SWEEP / longest;

  function read(e: React.PointerEvent) {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const r = Math.hypot(((e.clientX - box.left) / box.width) * SIZE - C, ((e.clientY - box.top) / box.height) * SIZE - C);
    const i = Math.round((OUTER - thick / 2 - r) / pitch);
    if (r < HEART - 14) setPicked(null);
    else setPicked(Math.max(0, Math.min(rings.length - 1, i)));
  }

  const now = picked !== null ? rings[picked] : null;

  return (
    <Card title="Your cycles, like tree rings">
      <div className="relative mx-auto w-full" style={{ maxWidth: SIZE }}>
        <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block w-full rounded-full cursor-pointer outline-none" style={{ touchAction: 'pan-y' }}
          role="slider" tabIndex={0} aria-label="Cycles, newest outermost" aria-valuemin={1} aria-valuemax={rings.length}
          aria-valuenow={picked !== null ? picked + 1 : undefined}
          aria-valuetext={now ? `From ${shortDate(now.start)}, ${plural(now.length ?? now.daysSoFar, 'day')}` : 'None chosen'}
          onPointerDown={(e) => { setHeld(true); e.currentTarget.setPointerCapture(e.pointerId); read(e); }}
          onPointerMove={(e) => { if (held) read(e); }}
          onPointerUp={() => setHeld(false)}
          onPointerCancel={() => setHeld(false)}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
            if (e.key === 'Enter' && now) onOpen(now);
            if (!by) return;
            e.preventDefault();
            setPicked((p) => Math.max(0, Math.min(rings.length - 1, (p ?? -1) + by)));
          }}>
          {rings.map((c, i) => {
            const on = picked === i;
            return (
              <motion.g key={c.number} initial={still ? false : { opacity: 0 }}
                animate={{ opacity: picked === null || on ? 1 : 0.22 }} transition={{ duration: 0.2 }}>
                {phaseRuns(c).map((run) => {
                  const from = (run.from - 1) * perDay + 0.6;
                  const to = Math.max(from + 0.5, (run.from - 1 + run.count) * perDay - 0.6);
                  return (
                    <motion.path key={run.from} d={arc(radius(i), from, to)} fill="none" stroke={runFill(run)}
                      initial={still ? false : { pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }}
                      animate={{ strokeWidth: on ? thick + 3 : thick }}
                      transition={{
                        pathLength: { duration: 0.12 + run.count * 0.022, ease: 'linear', delay: i * 0.06 + run.from * 0.022 },
                        strokeWidth: { type: 'spring', stiffness: 420, damping: 22 },
                      }} />
                  );
                })}
              </motion.g>
            );
          })}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-center pointer-events-none" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={now?.number ?? 'none'} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
              <p className="font-display text-[30px] leading-none">{now ? now.length ?? now.daysSoFar : rings.length}</p>
              <p className="text-[11px] mt-1" style={{ color: 'var(--color-foreground-muted)' }}>
                {now ? (now.isCurrent ? 'days so far' : 'days') : rings.length === 1 ? 'cycle' : 'cycles'}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="min-h-[52px] flex items-center justify-center mt-2">
        {now ? (
          <button type="button" onClick={() => onOpen(now)}
            className="px-5 py-3 rounded-full text-[13px] font-semibold active:scale-[0.97]"
            style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)', transition: 'transform 0.1s ease' }}>
            Open {now.end ? dateRange(now.start, now.end) : 'this cycle'}
          </button>
        ) : (
          <Hint className="text-center">The newest is on the outside. Touch a ring to see which cycle it is.</Hint>
        )}
      </div>
      <PhaseLegend className="mt-2 justify-center" />
    </Card>
  );
}

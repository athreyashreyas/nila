'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MOOD_LABEL, PHASE_META } from '@/types/app';
import { type CycleDay, type CycleSummary } from '@/lib/insights/cycles';
import { fromISODate } from '@/lib/utils/dates';

// One cycle drawn as a dial, a stroke for each day, starting at the top and
// running clockwise. Colour is the phase. A stroke reaches further out the more
// energy you logged that day, and a dot at its tip means you noted a symptom.
// Tap a day, or run a finger round the ring.

const SIZE = 340;
const C = SIZE / 2;
const INNER = 100;
const REACH = 42; // the longest stroke
const GAP_DEG = 14; // a breath at the top, so the end never runs into the start
// How far the days under a finger lift, falling away on either side like a wave.
const LIFT = [12, 8, 4, 1.5];
const RESTING_LIFT = [5];

function strokeLength(d: CycleDay): number {
  if (d.isFuture) return 9;
  if (!d.log) return 13;
  return d.log.energy ? 16 + (d.log.energy / 5) * (REACH - 16) : 20;
}

export function dayInWords(d: CycleDay): string {
  const date = fromISODate(d.iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const bits = [`Day ${d.day}`, date];
  if (d.phase) bits.push(PHASE_META[d.phase].label);
  if (d.log?.mood) bits.push(`mood ${MOOD_LABEL[d.log.mood].toLowerCase()}`);
  if (d.log?.energy) bits.push(`energy ${d.log.energy} of 5`);
  if (d.log && d.log.flow !== 'none') bits.push(`${d.log.flow} flow`);
  if (d.log?.symptoms.length) bits.push(d.log.symptoms.join(', '));
  if (d.isFuture) bits.push('still to come');
  return bits.join(', ');
}

export function CycleDial({ cycle, selected, onSelect }: {
  cycle: CycleSummary;
  selected: number | null;
  onSelect: (day: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [held, setHeld] = useState(false);
  // The first bloom is staggered round the ring; after that the days answer at once.
  const [bloomed, setBloomed] = useState(false);
  const still = useReducedMotion();
  const { days } = cycle;
  const n = days.length;
  const step = (360 - GAP_DEG) / Math.max(n, 1);
  const angle = (i: number) => GAP_DEG / 2 + step * (i + 0.5);
  const width = Math.max(2, Math.min(9, ((2 * Math.PI * INNER * step) / 360) * 0.56));

  const todayDay = cycle.isCurrent ? Math.min(cycle.daysSoFar, n) : null;

  function dayAt(clientX: number, clientY: number, centreIsToday: boolean): number | null {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return null;
    const x = ((clientX - box.left) / box.width) * SIZE - C;
    const y = ((clientY - box.top) / box.height) * SIZE - C;
    // The middle is a way home: tap it to come back to today.
    if (centreIsToday && todayDay !== null && Math.hypot(x, y) < INNER - 22) return todayDay;
    const deg = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    const i = Math.floor((deg - GAP_DEG / 2) / step);
    // Either side of the breath at the top belongs to the nearest end.
    if (deg < GAP_DEG / 2) return 1;
    return Math.max(1, Math.min(n, i + 1));
  }

  function pick(e: React.PointerEvent, first = false) {
    const day = dayAt(e.clientX, e.clientY, first);
    if (day !== null && day !== selected) onSelect(day);
  }

  const shown = selected !== null ? days[selected - 1] ?? null : null;
  const meta = shown?.phase ? PHASE_META[shown.phase] : null;

  return (
    <div className="relative mx-auto w-full isolate" style={{ maxWidth: SIZE }}>
      {/* A soft light in the colour of the phase, warming as you touch the ring. */}
      <div aria-hidden="true" className="absolute inset-[19%] rounded-full -z-10 pointer-events-none" style={{
        backgroundColor: meta?.color ?? 'transparent',
        filter: 'blur(38px)',
        opacity: held ? 0.34 : 0.2,
        transform: `scale(${held ? 1.12 : 1})`,
        transition: 'background-color 0.45s ease, opacity 0.35s ease, transform 0.5s ease',
      }} />
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="block w-full rounded-full outline-none"
        role="slider"
        tabIndex={0}
        aria-label="Days of this cycle"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={selected ?? undefined}
        aria-valuetext={shown ? dayInWords(shown) : undefined}
        // pan-y keeps the page scrolling when a finger lands on the dial on its way past.
        style={{ touchAction: 'pan-y' }}
        onPointerDown={(e) => {
          setHeld(true);
          setBloomed(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e, true);
        }}
        onPointerMove={(e) => { if (held) pick(e); }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onKeyDown={(e) => {
          const now = selected ?? 1;
          const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? now + 1
            : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? now - 1
            : e.key === 'Home' ? 1 : e.key === 'End' ? n : null;
          if (to === null) return;
          e.preventDefault();
          onSelect(Math.max(1, Math.min(n, to)));
        }}
      >
        {days.map((d, i) => {
          const isOn = d.day === selected;
          const away = selected === null ? 99 : Math.abs(d.day - selected);
          const lift = (held ? LIFT : RESTING_LIFT)[away] ?? 0;
          const color = d.phase ? PHASE_META[d.phase].color : 'var(--color-foreground-muted)';
          const len = strokeLength(d) + lift;
          const base = d.isFuture ? 0.28 : d.log ? 1 : 0.42;
          return (
            <g key={d.iso} transform={`rotate(${angle(i)} ${C} ${C})`}>
              <motion.line
                x1={C} x2={C} y1={C - INNER}
                initial={still ? false : { y2: C - INNER - 1, opacity: 0 }}
                animate={{ y2: C - INNER - len, opacity: isOn ? 1 : base }}
                transition={bloomed || still
                  ? { type: 'spring', stiffness: 520, damping: 26 }
                  : { type: 'spring', stiffness: 170, damping: 15, delay: 0.05 + i * 0.016 }}
                stroke={color}
                strokeWidth={isOn ? width + 2.5 : width}
                strokeLinecap="round"
              />
              {!d.isFuture && d.log && d.log.symptoms.length > 0 && (
                <motion.circle cx={C} r={2} fill="var(--color-foreground)"
                  initial={still ? false : { cy: C - INNER, opacity: 0 }}
                  animate={{ cy: C - INNER - len - width / 2 - 5, opacity: isOn ? 1 : 0.55 }}
                  transition={bloomed || still
                    ? { type: 'spring', stiffness: 520, damping: 26 }
                    : { type: 'spring', stiffness: 170, damping: 15, delay: 0.12 + i * 0.016 }} />
              )}
              {isOn && <circle cx={C} cy={C - INNER + width / 2 + 9} r={3} fill={color} />}
              {!isOn && d.day === todayDay && (
                <circle cx={C} cy={C - INNER + width / 2 + 9} r={2.6} fill="none" stroke="var(--color-foreground-muted)" strokeWidth={1.4} />
              )}
            </g>
          );
        })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none" aria-hidden="true">
        {shown ? (
          <>
            <span className="text-[12px] font-semibold" style={{ color: 'var(--color-foreground-muted)' }}>Day</span>
            <span className="relative h-[54px] w-full overflow-hidden">
              <AnimatePresence initial={false}>
                <motion.span key={shown.day} className="absolute inset-0 font-display text-[54px] leading-[1]"
                  initial={{ opacity: 0, y: 10, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.06 } }} transition={{ duration: 0.18, ease: 'easeOut' }}>
                  {shown.day}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="text-[12px] font-semibold mt-1.5">
              {fromISODate(shown.iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
            {meta && (
              <span className="flex items-center gap-1.5 text-[12px] mt-0.5" style={{ color: 'var(--color-foreground-muted)' }}>
                <span className="w-[7px] h-[7px] rounded-full" style={{ background: meta.color }} />
                {meta.label}
              </span>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}


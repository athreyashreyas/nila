'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useReducedMotion } from 'framer-motion';
import { deltaInWords, plural, type CycleSummary } from '@/lib/insights/cycles';
import { dateRange, RoundButton, Segmented, shortDate } from './parts';

// Every finished cycle as a point you can touch. Pinch to zoom (or use the
// buttons, or a trackpad pinch), drag to move through time, tap to select, and
// double tap to jump between close up and the whole history.
//
// The zoom is the distance between neighbouring points, so labels appear as
// there comes to be room for them rather than shrinking into mush.

const H = 208;
const TOP = 30;
const BOTTOM = 34;
const PAD_L = 40;
const PAD_R = 26;
const MAX_STEP = 96;
const CLOSE_STEP = 64;
const VALUE_LABEL_STEP = 34;
const DATE_LABEL_STEP = 62;

type Metric = 'cycle' | 'period';

/** A curve through every point that never swings past one, so no cycle looks longer than it was. */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  const slope = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (p.x - pts[i].x));
  const tangent = pts.map((_, i) => {
    const a = slope[i - 1];
    const b = slope[i];
    if (a === undefined || b === undefined || a * b <= 0) return 0;
    return (2 * a * b) / (a + b);
  });
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const third = (pts[i].x - pts[i - 1].x) / 3;
    d += ` C${(pts[i - 1].x + third).toFixed(1)},${(pts[i - 1].y + tangent[i - 1] * third).toFixed(1)}`
      + ` ${(pts[i].x - third).toFixed(1)},${(pts[i].y - tangent[i] * third).toFixed(1)}`
      + ` ${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
  }
  return d;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function CycleLengthChart({ cycles, usualCycle, usualPeriod, margin, onOpen }: {
  cycles: CycleSummary[]; // oldest first
  usualCycle: number;
  usualPeriod: number;
  margin: number; // the give or take around the usual cycle
  onOpen: (c: CycleSummary) => void;
}) {
  const [metric, setMetric] = useState<Metric>('cycle');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const [stepRaw, setStep] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // Where to hold still while the zoom changes: a position along the data
  // (in cycles) and where on screen it should stay.
  const hold = useRef<{ at: number; x: number } | null>(null);
  const lastTap = useRef(0);
  const zoomTo = useRef<(to: number, at?: number, x?: number) => void>(() => {});
  const reduce = useReducedMotion();
  const wash = `wash-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

  const points = useMemo(
    () => cycles.flatMap((c) => {
      const value = metric === 'cycle' ? c.length : c.periodOngoing ? null : c.periodLength;
      return value === null ? [] : [{ c, value }];
    }),
    [cycles, metric],
  );
  const n = points.length;
  const usual = metric === 'cycle' ? usualCycle : usualPeriod;

  // ── Horizontal scale ──
  const room = Math.max(0, width - PAD_L - PAD_R);
  const fit = n > 1 ? Math.min(MAX_STEP, room / (n - 1)) : MAX_STEP;
  const step = clamp(stepRaw ?? Math.max(fit, room / 7), fit, MAX_STEP);
  const span = (n - 1) * step;
  const plotW = Math.max(width, PAD_L + PAD_R + span);
  const x0 = PAD_L + Math.max(0, (plotW - PAD_L - PAD_R - span) / 2);
  const x = (i: number) => x0 + i * step;

  // ── Vertical scale. A gap of three months would flatten every other cycle, so
  // anything far out is pinned to the edge and drawn as an arrow instead.
  const [lo, hi] = useMemo(() => {
    const inView = points.map((p) => p.value).filter((v) => metric === 'period' ? v <= 14 : v >= 15 && v <= 50);
    const band = metric === 'cycle' ? margin : 1;
    const min = Math.min(usual - band, ...inView);
    const max = Math.max(usual + band, ...inView);
    const give = Math.max(1, Math.round((max - min) * 0.15));
    return [Math.max(0, min - give), max + give];
  }, [points, metric, margin, usual]);
  const y = (v: number) => TOP + (1 - (clamp(v, lo, hi) - lo) / Math.max(1, hi - lo)) * (H - TOP - BOTTOM);

  const ticks = useMemo(() => {
    const every = [1, 2, 5, 10].find((s) => (hi - lo) / s <= 4) ?? 10;
    const out: number[] = [];
    for (let v = Math.ceil(lo / every) * every; v <= hi; v += every) out.push(v);
    return out;
  }, [lo, hi]);

  const selected = Math.max(0, selectedId ? points.findIndex((p) => p.c.id === selectedId) : n - 1);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Open on the most recent cycles.
  const opened = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || width === 0 || opened.current) return;
    opened.current = true;
    el.scrollLeft = el.scrollWidth;
  }, [width]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !hold.current) return;
    el.scrollLeft = x0 + hold.current.at * step - hold.current.x;
  }, [step, x0]);

  // The gesture listeners below live for the life of the chart, so they reach
  // the current scale through a ref that is refreshed after each render.
  const scale = useRef({ step, fit, x0, selected });
  useEffect(() => {
    scale.current = { step, fit, x0, selected };
    zoomTo.current = (to, at, sx) => {
      const el = scroller.current;
      if (!el) return;
      const target = clamp(to, fit, MAX_STEP);
      const focus = at ?? selected;
      const here = x0 + focus * step - el.scrollLeft;
      // Keep the focus where it is if it is on screen, otherwise bring it to the middle.
      hold.current = { at: focus, x: sx ?? (here > PAD_L && here < width ? here : width / 2) };
      if (reduce) setStep(target);
      else animate(step, target, { type: 'spring', stiffness: 260, damping: 30, onUpdate: setStep });
    };
  });

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let pinch: { dist: number; step: number } | null = null;
    const spread = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const grab = (clientX: number) => {
      const { step: s, x0: origin } = scale.current;
      const sx = clientX - el.getBoundingClientRect().left;
      hold.current = { at: (el.scrollLeft + sx - origin) / s, x: sx };
    };
    const setFrom = (next: number) => setStep(clamp(next, scale.current.fit, MAX_STEP));

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      pinch = { dist: spread(e.touches), step: scale.current.step };
      grab((e.touches[0].clientX + e.touches[1].clientX) / 2);
    };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      if (hold.current) {
        hold.current.x = (e.touches[0].clientX + e.touches[1].clientX) / 2 - el.getBoundingClientRect().left;
      }
      setFrom((pinch.step * spread(e.touches)) / Math.max(1, pinch.dist));
    };
    const end = (e: TouchEvent) => { if (e.touches.length < 2) pinch = null; };
    // A trackpad pinch arrives as a wheel event with ctrl held.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      grab(e.clientX);
      setFrom(scale.current.step * Math.exp(-e.deltaY * 0.01));
    };
    // Safari's own page zoom would otherwise fight the pinch.
    const gesture = (e: Event) => e.preventDefault();

    el.addEventListener('touchstart', start, { passive: false });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', gesture);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('gesturestart', gesture);
    };
  }, []);

  const reveal = useCallback((i: number) => {
    const el = scroller.current;
    if (!el) return;
    const at = x0 + i * step;
    if (at < el.scrollLeft + PAD_L + 12 || at > el.scrollLeft + width - PAD_R) {
      el.scrollTo({ left: at - width / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
  }, [x0, step, width, reduce]);

  function choose(i: number) {
    const p = points[i];
    if (!p) return;
    setSelectedId(p.c.id);
    reveal(i);
  }

  function tap(e: React.MouseEvent) {
    const box = scroller.current?.getBoundingClientRect();
    if (!box || !scroller.current) return;
    const sx = e.clientX - box.left;
    const at = (scroller.current.scrollLeft + sx - x0) / step;
    const now = e.timeStamp;
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      zoomTo.current(step < CLOSE_STEP - 4 ? CLOSE_STEP : fit, clamp(at, 0, n - 1), sx);
      return;
    }
    lastTap.current = now;
    choose(clamp(Math.round(at), 0, n - 1));
  }

  const path = smoothPath(points.map((p, i) => ({ x: x(i), y: y(p.value) })));
  const labelEvery = Math.max(1, Math.ceil(DATE_LABEL_STEP / step));
  const band = metric === 'cycle' ? margin : 0;
  const now = points[selected];
  const canZoom = n > 1 && fit < MAX_STEP - 1;
  const dot = step > 40 ? 5 : step > 18 ? 4 : 3;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <Segmented id="chart-metric" label="What the graph shows" small value={metric}
          onChange={(m) => { setMetric(m); }}
          options={[{ value: 'cycle', label: 'Cycle' }, { value: 'period', label: 'Period' }]} />
        {canZoom && (
          <div className="flex gap-2">
            <RoundButton label="Zoom out" disabled={step <= fit + 0.5} onClick={() => zoomTo.current(step / 1.6)}>
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 8h10" /></svg>
            </RoundButton>
            <RoundButton label="Zoom in" disabled={step >= MAX_STEP - 0.5} onClick={() => zoomTo.current(step * 1.6)}>
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 8h10M8 3v10" /></svg>
            </RoundButton>
          </div>
        )}
      </div>

      <div className="relative -mx-4">
        {/* Day scale, fixed while the graph moves beneath it. */}
        <div className="absolute left-0 top-0 bottom-0 w-9 z-10 pointer-events-none"
          style={{ background: 'linear-gradient(to right, var(--color-surface-solid) 72%, transparent)' }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-2.5 text-[11px] tabular-nums -translate-y-1/2"
              style={{ top: y(t), color: 'var(--color-foreground-muted)' }}>{t}</span>
          ))}
        </div>

        <div ref={scroller} onClick={tap} className="overflow-x-auto no-scrollbar cursor-pointer"
          style={{ touchAction: 'pan-x pan-y', overscrollBehaviorX: 'contain' }}>
          <svg width={plotW || '100%'} height={H} className="block" role="img"
            aria-label={`${metric === 'cycle' ? 'Cycle' : 'Period'} length for your last ${plural(n, 'cycle')}. Usual ${plural(usual, 'day')}. The list below has every value.`}>
            {width > 0 && n > 0 && (
              <>
                {ticks.map((t) => (
                  <line key={t} x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke="var(--color-border)" strokeWidth={1} opacity={0.6} />
                ))}
                {band > 0 && (
                  <rect x={0} width={plotW} y={y(usual + band)} height={Math.max(0, y(usual - band) - y(usual + band))}
                    fill="var(--color-accent)" opacity={0.08} />
                )}
                <line x1={0} x2={plotW} y1={y(usual)} y2={y(usual)} stroke="var(--color-foreground-muted)" strokeWidth={1.5} strokeDasharray="6 4" opacity={0.7} />
                {now && (
                  <motion.line initial={false} animate={{ x1: x(selected), x2: x(selected) }}
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    y1={TOP - 6} y2={H - BOTTOM + 6} stroke="var(--color-accent)" strokeWidth={1.5} opacity={0.35} />
                )}
                <defs>
                  <linearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {/* Keyed by what is shown, so switching draws the new line in. */}
                <motion.path key={`${metric}-wash`} d={`${path} L${x(n - 1)},${H - BOTTOM} L${x(0)},${H - BOTTOM} Z`} fill={`url(#${wash})`}
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7, delay: 0.35 }} />
                <motion.path key={metric} d={path} fill="none" stroke="var(--color-accent)" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: [0.3, 0, 0.2, 1] }} />
                {points.map((p, i) => {
                  const on = i === selected;
                  const off = p.value > hi ? 'up' : p.value < lo ? 'down' : null;
                  const px = x(i);
                  const py = y(p.value);
                  // In a dip the line rises on both sides, so the number goes underneath.
                  const dip = (i === 0 || points[i - 1].value >= p.value) && (i === n - 1 || points[i + 1].value >= p.value)
                    && py < H - BOTTOM - 22;
                  return (
                    <motion.g key={`${metric}-${p.c.id ?? i}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      transition={{ duration: 0.25, delay: 0.15 + (i / n) * 0.7 }}>
                      {on && (
                        <motion.circle key="halo" cx={px} cy={py} fill="var(--color-accent)" opacity={0.18}
                          initial={{ r: dot }} animate={{ r: dot + 7 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }} />
                      )}
                      {off ? (
                        <path d={off === 'up' ? `M${px - 6},${py + 5} L${px},${py - 5} L${px + 6},${py + 5} Z` : `M${px - 6},${py - 5} L${px},${py + 5} L${px + 6},${py - 5} Z`}
                          fill="var(--color-accent)" stroke="var(--color-surface-solid)" strokeWidth={2} />
                      ) : (
                        <circle cx={px} cy={py} r={on ? dot + 1.5 : dot} style={{ transition: 'r 0.18s ease' }}
                          fill={metric === 'cycle' && !p.c.counted ? 'var(--color-surface-solid)' : 'var(--color-accent)'}
                          stroke={metric === 'cycle' && !p.c.counted ? 'var(--color-accent)' : 'var(--color-surface-solid)'} strokeWidth={2} />
                      )}
                      {(on || step >= VALUE_LABEL_STEP) && (
                        <text x={px} y={dip ? py + dot + 19 : py - dot - 9} textAnchor="middle" fontSize={on ? 14 : 12} fontWeight={on ? 700 : 600}
                          fill={on ? 'var(--color-foreground)' : 'var(--color-foreground-muted)'}
                          stroke="var(--color-surface-solid)" strokeWidth={4} paintOrder="stroke">{p.value}</text>
                      )}
                      {(n - 1 - i) % labelEvery === 0 && (
                        <text x={px} y={H - 10} textAnchor="middle" fontSize={11}
                          fontWeight={on ? 700 : 500}
                          fill={on ? 'var(--color-foreground)' : 'var(--color-foreground-muted)'}>{shortDate(p.c.start)}</text>
                      )}
                    </motion.g>
                  );
                })}
              </>
            )}
          </svg>
        </div>
      </div>

      {now && (
        <div className="mt-2 rounded-[var(--radius-sm)] p-3" style={{ background: 'var(--color-surface)' }}>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Earlier cycle" disabled={selected <= 0} onClick={() => choose(selected - 1)}
              className="w-9 h-11 text-[22px] leading-none disabled:opacity-20 active:scale-90" style={{ transition: 'transform 0.1s ease' }}>‹</button>
            <div className="flex-1 text-center min-w-0" aria-live="polite">
              <p className="text-[12px]" style={{ color: 'var(--color-foreground-muted)' }}>
                {now.c.end ? dateRange(now.c.start, now.c.end) : `Since ${shortDate(now.c.start)}`}
              </p>
              <motion.p key={`${metric}-${now.c.number}`} initial={{ opacity: 0.2, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}
                className="font-display text-[26px] leading-tight">{plural(now.value, 'day')}</motion.p>
              <p className="text-[12px]" style={{ color: 'var(--color-foreground-muted)' }}>
                {now.c.maybeMissed && metric === 'cycle' ? 'A period may be missing here' : deltaInWords(now.value - usual)}
              </p>
            </div>
            <button type="button" aria-label="Later cycle" disabled={selected >= n - 1} onClick={() => choose(selected + 1)}
              className="w-9 h-11 text-[22px] leading-none disabled:opacity-20 active:scale-90" style={{ transition: 'transform 0.1s ease' }}>›</button>
          </div>
          <button type="button" onClick={() => onOpen(now.c)}
            className="w-full mt-2 py-3 rounded-full text-[13px] font-semibold active:scale-[0.98]"
            style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)', transition: 'transform 0.1s ease' }}>
            Open this cycle
          </button>
        </div>
      )}
      <p className="text-[12px] mt-2.5 leading-relaxed" style={{ color: 'var(--color-foreground-muted)' }}>
        The dashed line is your usual, {plural(usual, 'day')}{band > 0 ? `, and the band is ${plural(band, 'day')} either side` : ''}.
        {canZoom ? ' Tap a point, pinch to zoom, drag to go back in time.' : ' Tap a point to read it.'}
      </p>
    </div>
  );
}

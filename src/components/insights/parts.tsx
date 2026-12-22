'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { PhaseRun } from '@/lib/insights/cycles';
import { PHASE_META, tint, type CyclePhase } from '@/types/app';
import { spring } from '@/lib/motion';
import { daysBetween, fromISODate } from '@/lib/utils/dates';

// The small pieces every Insights card shares, so the page reads as one hand.

export function Card({ title, aside, children, className = '' }: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[var(--radius)] p-4 mb-4 ${className}`}
      style={{ background: 'var(--color-surface-solid)', boxShadow: 'var(--shadow-card)' }}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-3 mb-3 min-h-[28px]">
          {title && <h2 className="font-display text-[19px] leading-tight">{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Hint({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-[12px] leading-relaxed ${className}`} style={{ color: 'var(--color-foreground-muted)' }}>
      {children}
    </p>
  );
}

/** A pill switch with one highlight that slides between options. */
export function Segmented<T extends string>({ options, value, onChange, label, id, small = false }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  id: string;
  small?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full p-[3px]" style={{ background: 'var(--color-surface)' }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" aria-pressed={active} onClick={() => onChange(o.value)}
            className={`relative flex-1 rounded-full font-semibold whitespace-nowrap ${small ? 'px-3 py-1.5 text-[12px]' : 'px-3 py-2.5 text-[13px]'}`}
            style={{ color: active ? 'var(--color-accent)' : 'var(--color-foreground-muted)', transition: 'color 0.15s ease' }}>
            {active && (
              <motion.span layoutId={`seg-${id}`} transition={spring} className="absolute inset-0 rounded-full"
                style={{ background: 'var(--color-surface-solid)', boxShadow: 'var(--shadow-card)' }} />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PhaseLegend({ phases = ['period', 'follicular', 'ovulation', 'luteal'], className = '' }: {
  phases?: CyclePhase[];
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap gap-x-3.5 gap-y-1.5 ${className}`}>
      {phases.map((p) => (
        <span key={p} className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--color-foreground-muted)' }}>
          <span className="w-[7px] h-[7px] rounded-full" style={{ background: PHASE_META[p].color }} />
          {PHASE_META[p].label}
        </span>
      ))}
    </div>
  );
}

export function RoundButton({ label, onClick, disabled = false, children }: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled}
      className="w-10 h-10 flex-shrink-0 rounded-full flex items-center justify-center text-[18px] leading-none active:scale-90 disabled:opacity-30"
      style={{ background: 'var(--color-surface)', color: 'var(--color-foreground)', transition: 'transform 0.1s ease, opacity 0.15s ease' }}>
      {children}
    </button>
  );
}

export function shortDate(iso: string): string {
  const d = fromISODate(iso);
  const now = new Date();
  const text = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  // The year only earns its place once a date could be mistaken for a nearer one.
  const needsYear = d.getFullYear() !== now.getFullYear() && Math.abs(daysBetween(d, now)) > 90;
  return needsYear ? `${text} \u2019${String(d.getFullYear()).slice(2)}` : text;
}

/** "12 to 16 Mar", or "28 Feb to 3 Mar" across a month end. */
export function dateRange(from: string, to: string): string {
  if (from === to) return shortDate(from);
  const a = fromISODate(from);
  const b = fromISODate(to);
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return sameMonth ? `${a.getDate()} to ${shortDate(to)}` : `${shortDate(from)} to ${shortDate(to)}`;
}

/** Logged period days at full strength, estimated phases softer, days to come faint. */
export function runFill(r: PhaseRun): string {
  const color = r.phase ? PHASE_META[r.phase].color : 'var(--color-foreground-muted)';
  if (r.future) return tint(color, 16);
  if (r.phase === 'period') return color;
  return tint(color, r.phase === 'ovulation' ? 78 : 52);
}

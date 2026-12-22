'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { BoltIcon, DropletIcon } from '@/components/ui/icons';
import { MOOD_EMOJI, MOOD_LABEL, PHASE_META } from '@/types/app';
import type { CycleDay } from '@/lib/insights/cycles';

// What you logged on the day the dial is pointing at. The height is held steady
// so running a finger round the ring never makes the page jump.
export function DayNote({ day }: { day: CycleDay }) {
  const l = day.log;
  const facts = l
    ? [
        l.mood && <span key="m">{MOOD_EMOJI[l.mood]} {MOOD_LABEL[l.mood]}</span>,
        l.energy && (
          <span key="e" className="flex items-center gap-1">
            <span style={{ color: 'var(--color-accent)' }}><BoltIcon size={14} /></span>
            Energy {l.energy} of 5
          </span>
        ),
        l.flow !== 'none' && (
          <span key="f" className="flex items-center gap-1 capitalize">
            <span style={{ color: PHASE_META.period.color }}><DropletIcon size={14} /></span>
            {l.flow}
          </span>
        ),
      ].filter(Boolean)
    : [];

  return (
    <div className="rounded-[var(--radius-sm)] px-4 py-3 mt-3 min-h-[92px] flex items-center" style={{ background: 'var(--color-surface)' }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={day.iso} className="flex-1 min-w-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
          {l ? (
            <>
              {facts.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold">{facts}</div>}
              {l.symptoms.length > 0 && (
                <p className="text-[13px] mt-1 leading-snug" style={{ color: 'var(--color-foreground-muted)' }}>
                  {l.symptoms.join(', ')}
                </p>
              )}
              {l.notes && (
                <p className="text-[13px] mt-1 leading-snug line-clamp-2" style={{ color: 'var(--color-foreground)' }}>{l.notes}</p>
              )}
              {facts.length === 0 && l.symptoms.length === 0 && !l.notes && <p className="text-[13px]">You checked in.</p>}
            </>
          ) : (
            <p className="text-[13px] leading-snug" style={{ color: 'var(--color-foreground-muted)' }}>
              {day.isFuture ? 'Still to come. The phase is an estimate.' : 'Nothing noted this day.'}
            </p>
          )}
        </motion.div>
      </AnimatePresence>
      {!day.isFuture && (
        <Link href={`/journal/${day.iso}`} prefetch={false}
          className="flex-shrink-0 ml-3 px-3.5 py-2 rounded-full text-[12px] font-semibold active:scale-95"
          style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)', transition: 'transform 0.1s ease' }}>
          {l ? 'Open' : 'Add'}
        </Link>
      )}
    </div>
  );
}

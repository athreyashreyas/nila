'use client';

import { motion } from 'framer-motion';
import { phaseRuns, type CycleSummary } from '@/lib/insights/cycles';
import { runFill } from './parts';

// A cycle as one bar, its phases laid end to end. Every bar on the page shares a
// scale, so a longer cycle is simply a longer bar.
export function CycleBar({ cycle, scale, height = 14, order = 0 }: {
  cycle: CycleSummary;
  scale: number;
  height?: number;
  order?: number; // place in the list, so the bars unroll one after another
}) {
  const runs = phaseRuns(cycle);
  return (
    <motion.div className="flex gap-[2px] origin-left" aria-hidden="true"
      style={{ width: `${Math.min(100, (cycle.days.length / scale) * 100)}%`, height }}
      initial={{ scaleX: 0, opacity: 0 }} whileInView={{ scaleX: 1, opacity: 1 }} viewport={{ once: true }}
      transition={{ type: 'spring', stiffness: 150, damping: 22, delay: Math.min(order, 8) * 0.045 }}>
      {runs.map((r, i) => {
        const left = i === 0 ? 7 : 2;
        const right = i === runs.length - 1 ? 7 : 2;
        return (
          <div key={r.from} style={{
            flex: `${r.count} 0 0`, minWidth: 0, background: runFill(r),
            borderRadius: `${left}px ${right}px ${right}px ${left}px`,
          }} />
        );
      })}
    </motion.div>
  );
}

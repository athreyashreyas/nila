'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heatmap } from '@/components/charts';
import { EditPeriodSheet } from '@/components/ui/EditPeriodSheet';
import { buildReflection } from '@/lib/insights/reflection';
import {
  flowProfile, plural, rhythmStats, seedSummary, summariseCycles, symptomPatterns, whatMayBeComing,
  type CycleSummary,
} from '@/lib/insights/cycles';
import { toISODate } from '@/lib/utils/dates';
import type { CyclePayload, DecryptedCycle, DecryptedDailyLog, PredictionResult } from '@/types/app';
import { ComingUp } from './ComingUp';
import { CurveCard } from './CurveCard';
import { CycleDial } from './CycleDial';
import { CycleLengthChart } from './CycleLengthChart';
import { CycleList } from './CycleList';
import { CycleRings } from './CycleRings';
import { CycleSheet } from './CycleSheet';
import { DayNote } from './DayNote';
import { FlowCard } from './FlowCard';
import { FoodCard } from './FoodCard';
import { Card, Hint, PhaseLegend, Segmented } from './parts';
import { SymptomMap } from './SymptomMap';
import { TypicalCard } from './TypicalCard';

type View = 'now' | 'cycles' | 'patterns';

// Coming back from a journal entry lands where you left off, for this session only.
let lastView: View = 'now';

const DRIFT = (d: number) =>
  `Your last three cycles ran about ${plural(Math.abs(d), 'day')} ${d > 0 ? 'longer' : 'shorter'} than the three before.`;

export function InsightsView({ cycles, logs, prediction, updateCycle, deleteCycle }: {
  cycles: DecryptedCycle[];
  logs: DecryptedDailyLog[];
  prediction: PredictionResult;
  updateCycle: (id: string, payload: CyclePayload) => Promise<void>;
  deleteCycle: (id: string) => Promise<void>;
}) {
  const [view, setView] = useState<View>(lastView);
  const [openNumber, setOpenNumber] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [day, setDay] = useState<number | null>(null);

  const todayISO = toISODate(new Date());
  const summaries = useMemo(() => summariseCycles(cycles, logs, prediction), [cycles, logs, prediction]);
  const current = useMemo(
    () => summaries.find((s) => s.isCurrent) ?? seedSummary(prediction, logs),
    [summaries, prediction, logs],
  );
  const stats = useMemo(() => rhythmStats(summaries), [summaries]);
  const patterns = useMemo(() => symptomPatterns(summaries, prediction.estimatedCycleLength), [summaries, prediction]);
  const upcoming = useMemo(() => whatMayBeComing(patterns, prediction), [patterns, prediction]);
  const flow = useMemo(() => flowProfile(summaries), [summaries]);
  const reflection = useMemo(() => buildReflection(cycles, logs, prediction), [cycles, logs, prediction]);
  const checkinDays = useMemo(() => new Map(logs.map((l) => [l.payload.date, 1])), [logs]);

  const todaySymptoms = logs.find((l) => l.payload.date === todayISO)?.payload.symptoms ?? [];
  const finished = summaries.filter((s) => s.length !== null);
  // Looked up by number so an edit made from the sheet shows straight away.
  const open = summaries.find((s) => s.number === openNumber) ?? null;
  const editing = cycles.find((c) => c.id === editingId) ?? null;
  const latestId = summaries[summaries.length - 1]?.id ?? null;
  const dialDay = current ? Math.min(day ?? current.daysSoFar, current.days.length) : null;

  function go(v: View) {
    lastView = v;
    setView(v);
  }

  const openCycle = (c: CycleSummary) => setOpenNumber(c.number);

  return (
    <div className="px-5 pt-4 pb-28">
      {/* pr-10 leaves the top-right corner clear for the sync dot. */}
      <h1 className="font-display text-[26px] pt-1 mb-3 pr-10">Your rhythm</h1>

      <div className="mb-4">
        <Segmented id="view" label="Insights" value={view} onChange={go}
          options={[{ value: 'now', label: 'This cycle' }, { value: 'cycles', label: 'All cycles' }, { value: 'patterns', label: 'Patterns' }]} />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          {view === 'now' && (
            <>
              <Card>
                {current && dialDay !== null ? (
                  <>
                    <CycleDial cycle={current} selected={dialDay} onSelect={setDay} />
                    <DayNote day={current.days[dialDay - 1]} />
                    <PhaseLegend className="mt-3 justify-center" />
                    <Hint className="mt-2.5 text-center">
                      Run a finger round the ring. Longer strokes are higher energy, and a dot marks a symptom.
                    </Hint>
                  </>
                ) : (
                  <div className="py-8 text-center">
                    <p className="font-display text-[22px]">Your first cycle goes here</p>
                    <Hint className="mt-1.5">Log a period from Today and it will be drawn here, one stroke for every day.</Hint>
                  </div>
                )}
              </Card>

              <ComingUp prediction={prediction} upcoming={upcoming} />

              {/* A warm, human read on how the last little while has gone. It
                  rotates which truths it surfaces and how it says them. */}
              <Card title="A note on your rhythm">
                <p className="font-display text-[18px] leading-snug">{reflection.text}</p>
              </Card>

              <FoodCard prediction={prediction} todaySymptoms={todaySymptoms} />
            </>
          )}

          {view === 'cycles' && (
            <>
              <Card title="Cycle lengths">
                {finished.length === 0 ? (
                  <Hint>A cycle is finished when the next period begins. Once you have logged two periods, the first length appears here.</Hint>
                ) : (
                  <CycleLengthChart cycles={summaries} usualCycle={prediction.estimatedCycleLength}
                    usualPeriod={prediction.estimatedPeriodLength} margin={prediction.nextPeriodConfidenceRange} onOpen={openCycle} />
                )}
              </Card>

              {stats.variation !== null && (
                <Card title="How steady you are">
                  <p className="text-[14px] leading-relaxed">
                    Over your last {plural(stats.counted, 'cycle')}, the shortest was {stats.shortest} days and the longest {stats.longest}.
                    {' '}That is {stats.steadiness}.{stats.drift !== null ? ` ${DRIFT(stats.drift)}` : ''}
                  </p>
                </Card>
              )}

              {finished.length >= 2 && <CycleRings cycles={summaries} onOpen={openCycle} />}
              {summaries.length > 0 && <CycleList cycles={summaries} usual={prediction.estimatedCycleLength} onOpen={openCycle} />}
              <TypicalCard cycles={summaries} prediction={prediction} />
            </>
          )}

          {view === 'patterns' && (
            <>
              <SymptomMap patterns={patterns} prediction={prediction} />
              <CurveCard cycles={summaries} prediction={prediction} />
              <FlowCard profile={flow} usualPeriod={prediction.estimatedPeriodLength} />
              <Card title="Your check-ins">
                {logs.length === 0 ? (
                  <Hint>Your check-ins will show here as you log.</Hint>
                ) : (
                  <>
                    <Heatmap days={checkinDays} weeks={17} />
                    <Hint className="mt-2.5">The last few months. Every filled square is a day you checked in.</Hint>
                  </>
                )}
              </Card>
            </>
          )}
        </motion.div>
      </AnimatePresence>

      <CycleSheet cycle={open} all={summaries} prediction={prediction} onMove={openCycle}
        onClose={() => setOpenNumber(null)}
        onEdit={(c) => { setOpenNumber(null); setEditingId(c.id); }} />

      {editing && (
        <EditPeriodSheet open cycle={editing} cycles={cycles} isLatest={editing.id === latestId}
          onClose={() => setEditingId(null)} onConfirm={updateCycle} onDelete={deleteCycle} />
      )}
    </div>
  );
}

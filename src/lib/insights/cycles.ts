import type {
  CyclePhase,
  DailyLogPayload,
  DecryptedCycle,
  DecryptedDailyLog,
  FlowIntensity,
  MoodLevel,
  PredictionResult,
} from '@/types/app';
import { addDays, daysBetween, fromISODate, toISODate } from '@/lib/utils/dates';
import { phaseForCycleDay } from '@/lib/algorithm/prediction';

// Everything Insights knows about your cycles, worked out on this device from
// already-decrypted data. Pure functions only: nothing here stores, sends, or
// reads the clock unless handed `today`.
//
// Two conventions, used throughout:
//   - Cycle days are 1-indexed. Day 1 is the first day of a period.
//   - A period's length counts both its first and last day.

// Cycles outside this window are shown but left out of averages, the same rule
// predictCycle uses, so Insights and Today never quote different numbers.
export const COUNTED_MIN = 18;
export const COUNTED_MAX = 45;

// Reference ranges for adults: the FIGO parameters as published in the Merck
// Manual (cycle 24 to 38 days, bleeding up to 8, shortest to longest within
// about 7 to 9 days). Nila does not ask your age, so it uses the wider end.
export const TYPICAL = { cycleMin: 24, cycleMax: 38, periodMax: 8, variationMax: 9 } as const;

const LUTEAL_DAYS = 14;
// A runaway gap (a year with nothing logged) must not build a thousand days.
const MAX_DAYS = 120;

export interface CycleDay {
  day: number;
  iso: string;
  // null when the cycle is too long or short for an estimate to mean anything.
  phase: CyclePhase | null;
  isPeriod: boolean;
  isFuture: boolean;
  log: DailyLogPayload | null;
}

export interface SymptomTally {
  name: string;
  days: number[]; // cycle days it was noted on, ascending
}

export interface CycleSummary {
  id: string | null; // null for the seed cycle estimated at onboarding
  number: number; // 1 = the first cycle ever logged
  start: string;
  end: string | null; // last day of the cycle, null while it is running
  length: number | null; // null while it is running
  daysSoFar: number;
  isCurrent: boolean;
  counted: boolean; // whether it shapes the averages
  // About twice the usual length, so a period in between may not have been logged.
  maybeMissed: boolean;
  periodLength: number | null;
  periodOngoing: boolean;
  delta: number | null; // days longer (+) or shorter (-) than usual
  days: CycleDay[];
  loggedDays: number;
  symptoms: SymptomTally[];
  energyAvg: number | null;
  moodAvg: number | null;
  topMood: MoodLevel | null;
  notes: string;
}

export const MOOD_SCORE: Record<MoodLevel, number> = {
  great: 4,
  good: 3,
  okay: 2,
  low: 1,
  'low-energy': 1,
};

const FLOW_SCORE: Record<FlowIntensity, number> = { none: 0, spotting: 1, light: 2, medium: 3, heavy: 4 };

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function daysOf(
  start: string,
  count: number,
  lengthForPhases: number | null,
  periodEnd: string | null,
  periodLength: number,
  logs: Map<string, DailyLogPayload>,
  todayISO: string,
): CycleDay[] {
  const from = fromISODate(start);
  return Array.from({ length: Math.min(count, MAX_DAYS) }, (_, i) => {
    const day = i + 1;
    const iso = toISODate(addDays(from, i));
    // What was logged always beats the estimate, in both directions.
    const isPeriod = periodEnd !== null ? iso <= periodEnd : day <= periodLength;
    const isFuture = iso > todayISO;
    let phase: CyclePhase | null = null;
    if (isPeriod) phase = 'period';
    else if (lengthForPhases !== null) {
      phase = phaseForCycleDay(day, lengthForPhases, 0);
    }
    return { day, iso, phase, isPeriod, isFuture, log: logs.get(iso) ?? null };
  });
}

function describe(days: CycleDay[]) {
  const logged = days.filter((d) => d.log);
  const tally = new Map<string, number[]>();
  const moods = new Map<MoodLevel, number>();
  const energy: number[] = [];
  const mood: number[] = [];
  for (const d of logged) {
    const l = d.log!;
    for (const s of new Set(l.symptoms)) tally.set(s, [...(tally.get(s) ?? []), d.day]);
    if (l.energy != null) energy.push(l.energy);
    if (l.mood) {
      mood.push(MOOD_SCORE[l.mood]);
      moods.set(l.mood, (moods.get(l.mood) ?? 0) + 1);
    }
  }
  return {
    loggedDays: logged.length,
    symptoms: [...tally.entries()]
      .map(([name, ds]) => ({ name, days: ds }))
      .sort((a, b) => b.days.length - a.days.length || a.name.localeCompare(b.name)),
    energyAvg: mean(energy),
    moodAvg: mean(mood),
    topMood: [...moods.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  };
}

/** Every cycle, oldest first, with the running one last. */
export function summariseCycles(
  cycles: DecryptedCycle[],
  logs: DecryptedDailyLog[],
  prediction: PredictionResult,
  today: Date = new Date(),
): CycleSummary[] {
  const todayISO = toISODate(today);
  const logMap = new Map(logs.map((l) => [l.payload.date, l.payload]));
  const usual = prediction.estimatedCycleLength;

  const seen = new Set<string>();
  const sorted = [...cycles]
    .sort((a, b) => a.payload.periodStart.localeCompare(b.payload.periodStart))
    .filter((c) => {
      // Two devices can briefly hold the same period twice; count it once.
      if (seen.has(c.payload.periodStart) || c.payload.periodStart > todayISO) return false;
      seen.add(c.payload.periodStart);
      return true;
    });

  return sorted.map((c, i) => {
    const { periodStart, periodEnd, notes } = c.payload;
    const next = sorted[i + 1]?.payload.periodStart ?? null;
    const isCurrent = next === null;
    const length = next ? daysBetween(fromISODate(periodStart), fromISODate(next)) : null;
    const daysSoFar = length ?? daysBetween(fromISODate(periodStart), today) + 1;
    const counted = length !== null && length >= COUNTED_MIN && length <= COUNTED_MAX;
    const periodOngoing = isCurrent && periodEnd === null;
    const periodLength = periodEnd
      ? daysBetween(fromISODate(periodStart), fromISODate(periodEnd)) + 1
      : periodOngoing
        ? daysSoFar
        : null;

    // Phases need a believable length: the real one for a finished cycle, the
    // estimate for a running one, and none at all once the numbers stop making sense.
    const phaseLength = isCurrent ? Math.max(usual, daysSoFar) : counted ? length : null;
    const days = daysOf(
      periodStart,
      isCurrent ? Math.max(usual, daysSoFar) : length!,
      phaseLength,
      periodOngoing ? todayISO : periodEnd,
      prediction.estimatedPeriodLength,
      logMap,
      todayISO,
    );

    return {
      id: c.id,
      number: i + 1,
      start: periodStart,
      end: next ? toISODate(addDays(fromISODate(next), -1)) : null,
      length,
      daysSoFar,
      isCurrent,
      counted,
      maybeMissed: length !== null && length > COUNTED_MAX && length >= usual * 1.6,
      periodLength,
      periodOngoing,
      delta: length !== null ? length - usual : null,
      days,
      ...describe(days),
      notes: notes ?? '',
    };
  });
}

/** Before a first period is logged, the cycle onboarding estimated, so the page is never blank. */
export function seedSummary(
  prediction: PredictionResult,
  logs: DecryptedDailyLog[],
  today: Date = new Date(),
): CycleSummary | null {
  if (!prediction.hasData) return null;
  const start = toISODate(addDays(prediction.nextPeriodDate, -prediction.estimatedCycleLength));
  const daysSoFar = daysBetween(fromISODate(start), today) + 1;
  if (daysSoFar < 1 || daysSoFar > MAX_DAYS) return null;
  const count = Math.max(prediction.estimatedCycleLength, daysSoFar);
  const days = daysOf(
    start, count, count, null, prediction.estimatedPeriodLength,
    new Map(logs.map((l) => [l.payload.date, l.payload])), toISODate(today),
  );
  return {
    id: null, number: 0, start, end: null, length: null, daysSoFar, isCurrent: true, counted: false,
    maybeMissed: false, periodLength: null, periodOngoing: false, delta: null, days, ...describe(days), notes: '',
  };
}

export interface PhaseRun {
  phase: CyclePhase | null;
  from: number; // first cycle day of the run
  count: number;
  future: boolean;
}

/** A cycle's days gathered into unbroken stretches of one phase, for drawing. */
export function phaseRuns(cycle: CycleSummary): PhaseRun[] {
  const runs: PhaseRun[] = [];
  for (const d of cycle.days) {
    const last = runs[runs.length - 1];
    if (last && last.phase === d.phase && last.future === d.isFuture) last.count++;
    else runs.push({ phase: d.phase, from: d.day, count: 1, future: d.isFuture });
  }
  return runs;
}

// ─── Rhythm ───────────────────────────────────────────────────

export type Steadiness = 'very steady' | 'steady' | 'some variation' | 'varies a lot';

export interface RhythmStats {
  counted: number; // cycles behind the numbers
  shortest: number | null;
  longest: number | null;
  variation: number | null; // longest minus shortest
  steadiness: Steadiness | null;
  // How the last three compare with the three before, when it is worth saying.
  drift: number | null;
}

const RECENT = 12;

export function rhythmStats(summaries: CycleSummary[]): RhythmStats {
  const lengths = summaries.filter((s) => s.counted).map((s) => s.length!).slice(-RECENT);
  if (lengths.length < 2) {
    const only = lengths[0] ?? null;
    return { counted: lengths.length, shortest: only, longest: only, variation: null, steadiness: null, drift: null };
  }
  const shortest = Math.min(...lengths);
  const longest = Math.max(...lengths);
  const variation = longest - shortest;
  let drift: number | null = null;
  if (lengths.length >= 6) {
    const d = Math.round(mean(lengths.slice(-3))! - mean(lengths.slice(-6, -3))!);
    if (Math.abs(d) >= 2) drift = d;
  }
  return {
    counted: lengths.length,
    shortest,
    longest,
    variation,
    steadiness:
      variation <= 3 ? 'very steady' : variation <= 7 ? 'steady' : variation <= TYPICAL.variationMax ? 'some variation' : 'varies a lot',
    drift,
  };
}

// ─── Is this typical? ─────────────────────────────────────────

export interface TypicalCheck {
  key: 'length' | 'variation' | 'period';
  label: string;
  value: string;
  typical: string;
  // null when there is not enough to say.
  within: boolean | null;
}

const RANGE_CYCLES = 6;

export function typicalChecks(summaries: CycleSummary[], prediction: PredictionResult): TypicalCheck[] {
  const recent = summaries.filter((s) => s.length !== null && !s.maybeMissed).slice(-RANGE_CYCLES);
  const outside = recent.filter((s) => s.length! < TYPICAL.cycleMin || s.length! > TYPICAL.cycleMax).length;
  const periods = summaries.filter((s) => s.periodLength !== null && !s.periodOngoing).slice(-RANGE_CYCLES);
  const longPeriods = periods.filter((s) => s.periodLength! > TYPICAL.periodMax).length;
  const { variation } = rhythmStats(summaries.slice(-RANGE_CYCLES - 1));
  const enough = recent.length >= 2;

  return [
    {
      key: 'length',
      label: 'Cycle length',
      value: enough ? `${prediction.estimatedCycleLength} days` : 'Needs 2 cycles',
      typical: `${TYPICAL.cycleMin} to ${TYPICAL.cycleMax} days`,
      // One odd month is ordinary. Two of the last six is a pattern.
      within: enough ? outside < 2 : null,
    },
    {
      key: 'variation',
      label: 'Shortest to longest',
      value: variation === null ? 'Needs 2 cycles' : plural(variation, 'day'),
      typical: `Up to ${TYPICAL.variationMax} days apart`,
      within: variation === null ? null : variation <= TYPICAL.variationMax,
    },
    {
      key: 'period',
      label: 'Period length',
      value: periods.length ? plural(prediction.estimatedPeriodLength, 'day') : 'Needs 1 period',
      typical: `Up to ${TYPICAL.periodMax} days`,
      within: periods.length ? longPeriods < 2 : null,
    },
  ];
}

// ─── Patterns across cycles ───────────────────────────────────

/**
 * Where a day sits on your usual cycle. Cycles differ mostly before ovulation,
 * so the last two weeks are counted back from the next period and everything
 * earlier is counted forward from the last one. That way "two days before a
 * period" lines up whether the cycle ran 26 days or 33.
 */
export function alignDay(day: number, length: number, usual: number): number {
  const fromEnd = length - day; // 0 = the day before the next period
  if (fromEnd < LUTEAL_DAYS) return Math.max(1, usual - fromEnd);
  return Math.min(day, Math.max(1, usual - LUTEAL_DAYS));
}

interface AlignedLog {
  cycle: number;
  day: number;
  log: DailyLogPayload;
}

function alignedLogs(summaries: CycleSummary[], usual: number): AlignedLog[] {
  const out: AlignedLog[] = [];
  for (const s of summaries) {
    if (!s.counted && !s.isCurrent) continue;
    const length = s.isCurrent ? Math.max(usual, s.daysSoFar) : s.length!;
    for (const d of s.days) {
      if (d.log && !d.isFuture) out.push({ cycle: s.number, day: alignDay(d.day, length, usual), log: d.log });
    }
  }
  return out;
}

export interface SymptomPattern {
  name: string;
  cyclesWith: number;
  cyclesSeen: number; // cycles with enough logged to have noticed it
  // For each day of the usual cycle, 0..1: the share of cycles that had it
  // around then. null where nothing has ever been logged.
  heat: (number | null)[];
  // The tightest stretch holding most of its appearances, or null when it is
  // spread right through the cycle.
  window: { from: number; to: number } | null;
  // Cycles that had it inside that stretch, give or take a day.
  cyclesInWindow: number;
}

const MIN_CYCLES_FOR_PATTERN = 2;
const MIN_LOGS_TO_JUDGE = 3;
const WINDOW_SHARE = 0.6;
const MAX_WINDOW = 8;

export function symptomPatterns(summaries: CycleSummary[], usual: number): SymptomPattern[] {
  const logs = alignedLogs(summaries, usual);
  const perCycle = new Map<number, number>();
  for (const l of logs) perCycle.set(l.cycle, (perCycle.get(l.cycle) ?? 0) + 1);
  const names = new Set(logs.flatMap((l) => l.log.symptoms));

  const patterns = [...names].map((name): SymptomPattern => {
    const hits = logs.filter((l) => l.log.symptoms.includes(name));
    const heat = Array.from({ length: usual }, (_, i) => {
      const near = (l: AlignedLog) => Math.abs(l.day - (i + 1)) <= 1;
      const seen = new Set(logs.filter(near).map((l) => l.cycle)).size;
      const had = new Set(hits.filter(near).map((l) => l.cycle)).size;
      return seen === 0 ? null : had / seen;
    });
    const withIt = new Set(hits.map((h) => h.cycle));
    const cyclesWith = withIt.size;
    // A cycle with one lonely check-in cannot say a symptom was absent.
    const cyclesSeen = [...perCycle].filter(([cycle, n]) => n >= MIN_LOGS_TO_JUDGE || withIt.has(cycle)).length;
    const window = cyclesWith >= MIN_CYCLES_FOR_PATTERN ? tightestWindow(hits.map((h) => h.day), usual) : null;
    const cyclesInWindow = window
      ? new Set(hits.filter((h) => h.day >= window.from - 1 && h.day <= window.to + 1).map((h) => h.cycle)).size
      : 0;
    return { name, cyclesWith, cyclesSeen, heat, window, cyclesInWindow };
  });

  return patterns.sort((a, b) => b.cyclesWith - a.cyclesWith || a.name.localeCompare(b.name));
}

function tightestWindow(days: number[], usual: number): { from: number; to: number } | null {
  const need = Math.ceil(days.length * WINDOW_SHARE);
  for (let size = 1; size <= MAX_WINDOW; size++) {
    let best: { from: number; to: number; n: number } | null = null;
    for (let from = 1; from + size - 1 <= usual; from++) {
      const to = from + size - 1;
      const n = days.filter((d) => d >= from && d <= to).length;
      if (n >= need && (!best || n > best.n)) best = { from, to, n };
    }
    if (best) return { from: best.from, to: best.to };
  }
  return null;
}

/** A window in words: "days 1 to 2 of your period", "3 to 1 days before your period". */
export function windowInWords(w: { from: number; to: number }, usual: number, periodLength: number): string {
  const { from, to } = w;
  if (to <= periodLength) {
    return from === to ? `day ${from} of your period` : `days ${from} to ${to} of your period`;
  }
  const before = (d: number) => usual - d + 1;
  if (from > usual - 10) {
    if (from === to) return before(from) === 1 ? 'the day before your period' : `${before(from)} days before your period`;
    if (before(to) === 1) return `the last ${before(from)} days before your period`;
    return `${before(from)} to ${before(to)} days before your period`;
  }
  return from === to ? `around day ${from}` : `around days ${from} to ${to}`;
}

export interface Upcoming {
  name: string;
  from: string;
  to: string;
  now: boolean;
  cyclesWith: number;
  cyclesSeen: number;
}

const LOOK_AHEAD = 14;
const RELIABLE = 0.5;

/** Symptoms your own history says are likely in the next two weeks. */
export function whatMayBeComing(
  patterns: SymptomPattern[],
  prediction: PredictionResult,
  today: Date = new Date(),
): Upcoming[] {
  // Overdue: there is no honest day to pin anything to until the next period.
  if (!prediction.hasData || prediction.daysUntilNextPeriod < 0) return [];
  const usual = prediction.estimatedCycleLength;
  const thisStart = addDays(prediction.nextPeriodDate, -usual);
  const out: Upcoming[] = [];
  for (const p of patterns) {
    if (!p.window || p.cyclesInWindow < MIN_CYCLES_FOR_PATTERN || p.cyclesInWindow / p.cyclesSeen < RELIABLE) continue;
    for (const start of [thisStart, prediction.nextPeriodDate]) {
      const from = addDays(start, p.window.from - 1);
      const to = addDays(start, p.window.to - 1);
      if (daysBetween(today, to) < 0) continue;
      const until = daysBetween(today, from);
      if (until <= LOOK_AHEAD) {
        out.push({
          name: p.name, from: toISODate(from), to: toISODate(to), now: until <= 0,
          cyclesWith: p.cyclesInWindow, cyclesSeen: p.cyclesSeen,
        });
      }
      break;
    }
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || b.cyclesWith - a.cyclesWith);
}

export interface Curve {
  values: (number | null)[]; // one per day of the usual cycle, smoothed
  days: number; // days logged behind it
  cycles: number;
  // The highest and lowest phases, only when they are far enough apart to mean something.
  high: CyclePhase | null;
  low: CyclePhase | null;
}

const MIN_CURVE_DAYS = 10;
const MIN_PHASE_DAYS = 3;
const MEANINGFUL_GAP = 0.5;

export function dayCurve(
  summaries: CycleSummary[],
  prediction: PredictionResult,
  metric: 'energy' | 'mood',
): Curve | null {
  const usual = prediction.estimatedCycleLength;
  const points = alignedLogs(summaries, usual).flatMap((l) => {
    const v = metric === 'energy' ? l.log.energy : l.log.mood ? MOOD_SCORE[l.log.mood] : null;
    return v == null ? [] : [{ day: l.day, cycle: l.cycle, v }];
  });
  if (points.length < MIN_CURVE_DAYS) return null;

  // Nearby days lend each other weight, so one odd Tuesday is not a spike.
  const values = Array.from({ length: usual }, (_, i) => {
    let sum = 0;
    let weight = 0;
    for (const p of points) {
      const gap = Math.abs(p.day - (i + 1));
      if (gap > 2) continue;
      const w = 3 - gap;
      sum += p.v * w;
      weight += w;
    }
    return weight > 0 ? sum / weight : null;
  });

  const byPhase = (['period', 'follicular', 'ovulation', 'luteal'] as CyclePhase[]).flatMap((phase) => {
    const vs = points
      .filter((p) => phaseForCycleDay(p.day, usual, prediction.estimatedPeriodLength) === phase)
      .map((p) => p.v);
    return vs.length >= MIN_PHASE_DAYS ? [{ phase, avg: mean(vs)! }] : [];
  });
  byPhase.sort((a, b) => b.avg - a.avg);
  const clear = byPhase.length >= 2 && byPhase[0].avg - byPhase[byPhase.length - 1].avg >= MEANINGFUL_GAP;

  return {
    values,
    days: points.length,
    cycles: new Set(points.map((p) => p.cycle)).size,
    high: clear ? byPhase[0].phase : null,
    low: clear ? byPhase[byPhase.length - 1].phase : null,
  };
}

export interface FlowDay {
  day: number;
  level: number; // 0..4, the average of what was logged
  periods: number; // how many periods had a flow logged on this day
}

/** Your usual period, day by day, from the flow you logged. */
export function flowProfile(summaries: CycleSummary[]): FlowDay[] {
  const byDay = new Map<number, number[]>();
  for (const s of summaries) {
    for (const d of s.days) {
      if (!d.isPeriod || d.isFuture || !d.log || d.log.flow === 'none') continue;
      byDay.set(d.day, [...(byDay.get(d.day) ?? []), FLOW_SCORE[d.log.flow]]);
    }
  }
  return [...byDay.entries()]
    .filter(([day]) => day <= 10)
    .sort((a, b) => a[0] - b[0])
    .map(([day, vs]) => ({ day, level: mean(vs)!, periods: vs.length }));
}

export function flowWord(level: number): string {
  return level < 1.5 ? 'spotting' : level < 2.5 ? 'light' : level < 3.5 ? 'medium' : 'heavy';
}

// ─── Words ────────────────────────────────────────────────────

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function deltaInWords(delta: number): string {
  if (delta === 0) return 'Right on your usual';
  return `${plural(Math.abs(delta), 'day')} ${delta > 0 ? 'longer' : 'shorter'} than usual`;
}

/** What set one cycle apart from the others, in a few plain lines. */
export function cycleStory(s: CycleSummary, all: CycleSummary[], prediction: PredictionResult): string[] {
  const out: string[] = [];
  const others = all.filter((o) => o.number !== s.number);

  if (s.maybeMissed) {
    out.push('This is about twice your usual or more. If a period came in between and did not get logged, adding it will put both cycles right.');
  } else if (s.length !== null && !s.counted) {
    out.push(`This one is far from your usual, so it is kept here but left out of your averages.`);
  }

  if (s.periodLength !== null && !s.periodOngoing && s.periodLength !== prediction.estimatedPeriodLength && others.length >= 2) {
    const d = s.periodLength - prediction.estimatedPeriodLength;
    out.push(`Your period ran ${plural(s.periodLength, 'day')}, ${plural(Math.abs(d), 'day')} ${d > 0 ? 'longer' : 'shorter'} than usual.`);
  }

  const energies = others.flatMap((o) => (o.energyAvg !== null && o.loggedDays >= 4 ? [o.energyAvg] : []));
  if (s.energyAvg !== null && s.loggedDays >= 4 && energies.length >= 2) {
    const gap = s.energyAvg - mean(energies)!;
    if (Math.abs(gap) >= 0.5) out.push(`Your energy sat ${gap > 0 ? 'higher' : 'lower'} than in your other cycles.`);
  }

  const observed = others.filter((o) => o.loggedDays >= 4);
  if (observed.length >= 3 && s.loggedDays >= 4) {
    const fresh = s.symptoms.find((x) => !observed.some((o) => o.symptoms.some((y) => y.name === x.name)));
    if (fresh) out.push(`${cap(fresh.name)} came up here and in none of your other cycles.`);
    if (!s.isCurrent) {
      const usualOnes = symptomPatterns(observed, prediction.estimatedCycleLength).filter((p) => p.cyclesWith / p.cyclesSeen >= 0.75);
      const absent = usualOnes.find((p) => !s.symptoms.some((x) => x.name === p.name));
      if (absent) out.push(`${cap(absent.name)} usually visits, and this time you did not note it.`);
    }
  }
  return out;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const longDate = (iso: string) =>
  fromISODate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** A plain-text record to take to an appointment. Only ever built when asked for. */
export function appointmentSummary(
  summaries: CycleSummary[],
  prediction: PredictionResult,
  today: Date = new Date(),
): string {
  const stats = rhythmStats(summaries);
  const lines = [`Cycle summary, ${longDate(toISODate(today))}`, ''];
  lines.push(`Usual cycle length: ${plural(prediction.estimatedCycleLength, 'day')}`);
  if (stats.variation !== null) {
    lines.push(`Shortest and longest: ${stats.shortest} and ${stats.longest} days (last ${stats.counted} cycles)`);
  }
  lines.push(`Usual period length: ${plural(prediction.estimatedPeriodLength, 'day')}`, '', 'Recent cycles, newest first:');
  for (const s of [...summaries].reverse().slice(0, RECENT)) {
    const length = s.length !== null ? `${plural(s.length, 'day')}` : `running, day ${s.daysSoFar}`;
    const period = s.periodOngoing
      ? 'period ongoing'
      : s.periodLength !== null ? `period ${plural(s.periodLength, 'day')}` : 'period end not logged';
    lines.push(`- Began ${longDate(s.start)}: ${length}, ${period}${s.maybeMissed ? ' (a period may be missing from the log)' : ''}`);
  }
  const top = symptomPatterns(summaries, prediction.estimatedCycleLength).filter((p) => p.cyclesWith >= 2).slice(0, 6);
  if (top.length) {
    lines.push('', 'Symptoms noted most:');
    for (const p of top) {
      const when = p.window
        ? `, mostly ${windowInWords(p.window, prediction.estimatedCycleLength, prediction.estimatedPeriodLength)}`
        : '';
      lines.push(`- ${cap(p.name)}: ${p.cyclesWith} of ${p.cyclesSeen} cycles${when}`);
    }
  }
  lines.push('', 'Self-tracked in Nila. Phase timings are estimates.');
  return lines.join('\n');
}

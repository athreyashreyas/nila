import { describe, expect, it } from 'vitest';
import { predictCycle, toCycleRecord } from '@/lib/algorithm/prediction';
import { addDays, fromISODate, toISODate } from '@/lib/utils/dates';
import type { DailyLogPayload, DecryptedCycle, DecryptedDailyLog } from '@/types/app';
import {
  alignDay, appointmentSummary, cycleStory, dayCurve, deltaInWords, flowProfile, rhythmStats, seedSummary,
  summariseCycles, symptomPatterns, typicalChecks, whatMayBeComing, windowInWords,
} from './cycles';

const TODAY = fromISODate('2026-06-15');

/** Cycles of the given lengths, the last one running since `lastStart`. */
function history(lengths: number[], lastStart = '2026-06-05', periodDays = 5) {
  const starts = [lastStart];
  for (const len of [...lengths].reverse()) starts.unshift(toISODate(addDays(fromISODate(starts[0]), -len)));
  const cycles: DecryptedCycle[] = starts.map((s, i) => ({
    id: `c${i}`,
    createdAt: '',
    payload: { periodStart: s, periodEnd: toISODate(addDays(fromISODate(s), periodDays - 1)), flowIntensity: 'medium', notes: '' },
  }));
  return { cycles, starts };
}

let n = 0;
const log = (date: string, over: Partial<DailyLogPayload> = {}): DecryptedDailyLog => ({
  id: `l${(n += 1)}`,
  createdAt: '',
  payload: { date, mood: null, energy: null, symptoms: [], notes: '', flow: 'none', ...over },
});
const on = (start: string, day: number, over: Partial<DailyLogPayload> = {}) =>
  log(toISODate(addDays(fromISODate(start), day - 1)), over);

function analyse(cycles: DecryptedCycle[], logs: DecryptedDailyLog[] = []) {
  const prediction = predictCycle(cycles.map((c) => toCycleRecord(c.payload)), TODAY);
  return { prediction, all: summariseCycles(cycles, logs, prediction, TODAY) };
}

describe('summariseCycles', () => {
  it('gives every cycle its own length, dates and period length', () => {
    const { cycles, starts } = history([27, 30, 28]);
    const { all } = analyse(cycles);
    expect(all.map((c) => c.length)).toEqual([27, 30, 28, null]);
    expect(all.map((c) => c.periodLength)).toEqual([5, 5, 5, 5]);
    expect(all[0].end).toBe(toISODate(addDays(fromISODate(starts[1]), -1)));
    expect(all[3].isCurrent).toBe(true);
    expect(all[3].daysSoFar).toBe(11);
  });

  it('counts a period from its first day to its last, both included', () => {
    const { cycles } = history([28], '2026-06-05', 5);
    const { all, prediction } = analyse(cycles);
    expect(all[0].periodLength).toBe(5);
    expect(prediction.estimatedPeriodLength).toBe(5);
  });

  it('keeps a far-out cycle on show but out of the averages, and suspects a missed period', () => {
    const { cycles } = history([28, 28, 58, 28]);
    const { all, prediction } = analyse(cycles);
    expect(all[2]).toMatchObject({ length: 58, counted: false, maybeMissed: true });
    expect(prediction.estimatedCycleLength).toBe(28);
    expect(rhythmStats(all).longest).toBe(28);
    // No phase estimate for a length that cannot be one cycle.
    expect(all[2].days[30].phase).toBeNull();
  });

  it('trusts the logged period over the estimate when colouring days', () => {
    const { cycles } = history([28], '2026-06-05', 3);
    const { all } = analyse(cycles);
    expect(all[0].days.slice(0, 5).map((d) => d.phase)).toEqual(['period', 'period', 'period', 'follicular', 'follicular']);
  });

  it('runs an ongoing period up to today and no further', () => {
    const { cycles } = history([28], '2026-06-12');
    cycles[1].payload.periodEnd = null;
    const { all } = analyse(cycles);
    expect(all[1]).toMatchObject({ periodOngoing: true, periodLength: 4 });
    expect(all[1].days.filter((d) => d.isPeriod)).toHaveLength(4);
    expect(all[1].days[4].isFuture).toBe(true);
  });

  it('counts a period held twice only once', () => {
    const { cycles } = history([28, 28]);
    const { all } = analyse([...cycles, { ...cycles[1], id: 'twin' }]);
    expect(all.map((c) => c.length)).toEqual([28, 28, null]);
  });

  it('never builds a runaway number of days', () => {
    const { cycles } = history([700]);
    expect(analyse(cycles).all[0].days.length).toBeLessThanOrEqual(120);
  });

  it('copes with nothing logged', () => {
    const { all, prediction } = analyse([]);
    expect(all).toEqual([]);
    expect(seedSummary(prediction, [], TODAY)).toBeNull();
    expect(rhythmStats(all)).toMatchObject({ counted: 0, variation: null, steadiness: null });
    expect(typicalChecks(all, prediction).every((c) => c.within === null)).toBe(true);
    expect(whatMayBeComing([], prediction, TODAY)).toEqual([]);
  });
});

describe('rhythmStats', () => {
  it('grades steadiness by the gap between shortest and longest', () => {
    const grade = (ls: number[]) => rhythmStats(analyse(history(ls).cycles).all).steadiness;
    expect(grade([28, 29, 27])).toBe('very steady');
    expect(grade([25, 31, 28])).toBe('steady');
    expect(grade([25, 34, 28])).toBe('some variation');
    expect(grade([22, 40, 28])).toBe('varies a lot');
  });

  it('mentions a drift only when it is a real one', () => {
    const drift = (ls: number[]) => rhythmStats(analyse(history(ls).cycles).all).drift;
    expect(drift([27, 27, 27, 30, 30, 30])).toBe(3);
    expect(drift([28, 28, 28, 29, 28, 28])).toBeNull();
    expect(drift([27, 30, 30])).toBeNull();
  });
});

describe('typicalChecks', () => {
  const check = (ls: number[], key: string, period = 5) => {
    const { all, prediction } = analyse(history(ls, '2026-06-05', period).cycles);
    return typicalChecks(all, prediction).find((c) => c.key === key)!.within;
  };
  it('lets one odd cycle pass and speaks up at a pattern', () => {
    expect(check([28, 28, 41, 28], 'length')).toBe(true);
    expect(check([40, 28, 41, 42], 'length')).toBe(false);
  });
  it('flags long periods only when they repeat', () => {
    expect(check([28, 28, 28], 'period', 5)).toBe(true);
    expect(check([28, 28, 28], 'period', 9)).toBe(false);
  });
  it('flags a wide spread', () => {
    expect(check([24, 38, 28], 'variation')).toBe(false);
  });
});

describe('alignDay', () => {
  it('counts the first half forward and the last two weeks back', () => {
    expect(alignDay(3, 33, 28)).toBe(3);
    expect(alignDay(33, 33, 28)).toBe(28); // the day before a period, whatever the length
    expect(alignDay(26, 26, 28)).toBe(28);
    expect(alignDay(17, 33, 28)).toBe(14); // a long first half gathers at its end
  });
  it('always lands inside the usual cycle', () => {
    for (let len = 18; len <= 45; len++) {
      for (let d = 1; d <= len; d++) {
        const a = alignDay(d, len, 28);
        expect(a).toBeGreaterThanOrEqual(1);
        expect(a).toBeLessThanOrEqual(28);
      }
    }
  });
});

describe('symptomPatterns', () => {
  const { cycles, starts } = history([28, 31, 26]);
  // Cramps on the first two days; headaches two days before each period.
  const ends = [28, 31, 26];
  const logs = starts.flatMap((s, i) => [
    on(s, 1, { symptoms: ['cramps'] }),
    on(s, 2, { symptoms: ['cramps'] }),
    on(s, 9, {}),
    ...(i < 3 ? [on(s, ends[i] - 1, { symptoms: ['headache'] })] : []),
  ]);
  const { all, prediction } = analyse(cycles, logs);
  const usual = prediction.estimatedCycleLength;
  const patterns = symptomPatterns(all, usual);

  it('finds where each symptom gathers', () => {
    const cramps = patterns.find((p) => p.name === 'cramps')!;
    expect(cramps).toMatchObject({ cyclesWith: 4, cyclesSeen: 4 });
    expect(windowInWords(cramps.window!, usual, 5)).toMatch(/of your period$/);
  });

  it('lines up premenstrual symptoms across cycles of different lengths', () => {
    const headache = patterns.find((p) => p.name === 'headache')!;
    expect(headache.window).toEqual({ from: usual - 1, to: usual - 1 });
    expect(windowInWords(headache.window!, usual, 5)).toBe('2 days before your period');
  });

  it('keeps every square between nothing and always', () => {
    for (const p of patterns) {
      expect(p.heat).toHaveLength(usual);
      for (const h of p.heat) if (h !== null) { expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThanOrEqual(1); }
    }
  });

  it('gives a heads-up within two weeks, dated from the next period', () => {
    const late = addDays(prediction.nextPeriodDate, -6);
    const later = predictCycle(cycles.map((c) => toCycleRecord(c.payload)), late);
    const coming = whatMayBeComing(patterns, later, late);
    expect(coming.map((c) => c.name)).toEqual(['headache', 'cramps']);
    expect(coming[0].from).toBe(toISODate(addDays(prediction.nextPeriodDate, -2)));
    expect(coming[1].from).toBe(toISODate(prediction.nextPeriodDate));
  });

  it('stays quiet once a period is overdue', () => {
    const late = addDays(prediction.nextPeriodDate, 3);
    expect(whatMayBeComing(patterns, predictCycle(cycles.map((c) => toCycleRecord(c.payload)), late), late)).toEqual([]);
  });

  it('will not call one cycle a pattern', () => {
    const once = analyse(cycles, [on(starts[0], 4, { symptoms: ['nausea'] })]);
    expect(symptomPatterns(once.all, usual)[0].window).toBeNull();
  });
});

describe('windowInWords', () => {
  it('speaks in periods where it can and days where it cannot', () => {
    expect(windowInWords({ from: 1, to: 1 }, 28, 5)).toBe('day 1 of your period');
    expect(windowInWords({ from: 28, to: 28 }, 28, 5)).toBe('the day before your period');
    expect(windowInWords({ from: 25, to: 28 }, 28, 5)).toBe('the last 4 days before your period');
    expect(windowInWords({ from: 22, to: 25 }, 28, 5)).toBe('7 to 4 days before your period');
    expect(windowInWords({ from: 12, to: 14 }, 28, 5)).toBe('around days 12 to 14');
  });
});

describe('dayCurve', () => {
  const { cycles, starts } = history([28, 28, 28]);
  it('needs enough check-ins to draw anything', () => {
    const { all, prediction } = analyse(cycles, [on(starts[0], 3, { energy: 2 })]);
    expect(dayCurve(all, prediction, 'energy')).toBeNull();
  });
  it('names the high and low phases when they truly differ', () => {
    const logs = starts.slice(0, 3).flatMap((s) => [
      ...[1, 2, 3].map((d) => on(s, d, { energy: 1 })),
      ...[13, 14, 15].map((d) => on(s, d, { energy: 5 })),
    ]);
    const { all, prediction } = analyse(cycles, logs);
    expect(dayCurve(all, prediction, 'energy')).toMatchObject({ high: 'ovulation', low: 'period', cycles: 3, days: 18 });
  });
  it('names neither when it is all much the same', () => {
    const logs = starts.slice(0, 3).flatMap((s) => [1, 2, 3, 13, 14, 15].map((d) => on(s, d, { energy: 3 })));
    const { all, prediction } = analyse(cycles, logs);
    expect(dayCurve(all, prediction, 'energy')).toMatchObject({ high: null, low: null });
  });
});

describe('flowProfile', () => {
  it('averages the flow logged on each period day', () => {
    const { cycles, starts } = history([28, 28]);
    const { all } = analyse(cycles, [
      on(starts[0], 1, { flow: 'light' }), on(starts[1], 1, { flow: 'heavy' }), on(starts[1], 2, { flow: 'medium' }),
      on(starts[1], 14, { flow: 'spotting' }), // mid-cycle spotting is not part of a period
    ]);
    expect(flowProfile(all)).toEqual([{ day: 1, level: 3, periods: 2 }, { day: 2, level: 3, periods: 1 }]);
  });
});

describe('words', () => {
  it('says how a cycle compares', () => {
    expect(deltaInWords(0)).toBe('Right on your usual');
    expect(deltaInWords(1)).toBe('1 day longer than usual');
    expect(deltaInWords(-3)).toBe('3 days shorter than usual');
  });

  it('points out a likely missed period', () => {
    const { all, prediction } = analyse(history([28, 58, 28]).cycles);
    expect(cycleStory(all[1], all, prediction)[0]).toMatch(/did not get logged/);
  });

  it('writes a summary with every recent cycle in it and no em dash', () => {
    const { all, prediction } = analyse(history([27, 30, 28]).cycles);
    const text = appointmentSummary(all, prediction, TODAY);
    for (const len of [27, 30, 28]) expect(text).toContain(`${len} days, period 5 days`);
    expect(text).toContain('running, day 11');
    expect(text).not.toContain('—');
  });
});

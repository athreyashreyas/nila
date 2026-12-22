'use client';

import { useState } from 'react';
import { LeafIcon } from '@/components/ui/icons';
import { getRecommendations } from '@/lib/recommendations/data';
import { PHASE_META, tint, type PredictionResult } from '@/types/app';
import { Card } from './parts';

function readIsVeg(): boolean {
  try { return JSON.parse(localStorage.getItem('nila-prefs') ?? '{}').diet === 'veg'; }
  catch { return false; }
}

function saveIsVeg(v: boolean) {
  try {
    const prefs = JSON.parse(localStorage.getItem('nila-prefs') ?? '{}');
    localStorage.setItem('nila-prefs', JSON.stringify({ ...prefs, diet: v ? 'veg' : 'all' }));
  } catch {}
}

/** Food and lifestyle for the phase you are in, tuned to what you logged today. */
export function FoodCard({ prediction, todaySymptoms }: { prediction: PredictionResult; todaySymptoms: string[] }) {
  const [isVeg, setIsVeg] = useState(readIsVeg);
  const recs = getRecommendations(prediction.currentPhase, todaySymptoms, isVeg);
  const meta = PHASE_META[prediction.currentPhase];

  function toggleVeg() {
    const next = !isVeg;
    setIsVeg(next);
    saveIsVeg(next);
  }

  return (
    <Card title={recs.headline} aside={
      <button type="button" onClick={toggleVeg} aria-pressed={isVeg}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold flex-shrink-0 active:scale-95"
        style={{
          background: isVeg ? 'var(--color-accent-soft)' : 'var(--color-surface)',
          color: isVeg ? 'var(--color-accent)' : 'var(--color-foreground-muted)',
          transition: 'all 0.15s ease',
        }}>
        <LeafIcon size={13} />
        {isVeg ? 'Veg on' : 'Veg'}
      </button>
    }>
      <p className="text-[13px] mb-4 leading-relaxed" style={{ color: 'var(--color-foreground-muted)' }}>{recs.bodyNote}</p>
      {recs.symptomTriggers.length > 0 && (
        <p className="text-[12px] mb-3 font-semibold">Chosen with {recs.symptomTriggers.join(', ')} in mind</p>
      )}
      <div className="flex flex-col gap-3 mb-4">
        {recs.foods.map((food, i) => (
          <div key={food.name} className="flex items-start gap-3">
            <span className="text-lg leading-none mt-0.5">{food.emoji}</span>
            <div className="flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[14px] font-semibold">{food.name}</span>
                {i === 0 && recs.symptomTriggers.length > 0 && (
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: tint(meta.color, 14) }}>top pick</span>
                )}
                {food.veg && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full" aria-label="Vegetarian"
                    style={{ background: 'var(--color-accent-soft)', color: 'var(--color-accent)' }}>
                    <LeafIcon size={11} />
                  </span>
                )}
              </div>
              <p className="text-[12px] leading-snug mt-0.5" style={{ color: 'var(--color-foreground-muted)' }}>{food.reason}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="rounded-[var(--radius-sm)] p-3 mb-4 text-[13px] leading-relaxed" style={{ background: tint(meta.color, 10) }}>{recs.lifestyle}</p>
      <p className="text-[12px] font-semibold mb-2">Go easy on</p>
      <div className="flex flex-wrap gap-1.5">
        {recs.avoid.map((item) => (
          <span key={item} className="text-[12px] px-2.5 py-1 rounded-full"
            style={{ background: 'var(--color-surface)', color: 'var(--color-foreground-muted)' }}>{item}</span>
        ))}
      </div>
    </Card>
  );
}

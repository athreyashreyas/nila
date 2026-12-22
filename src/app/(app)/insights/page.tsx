'use client';

import { InsightsView } from '@/components/insights/InsightsView';
import { useAppData } from '@/lib/data/context';

export default function InsightsPage() {
  const { cycles, logs, prediction, updateCycle, deleteCycle } = useAppData();
  return (
    <InsightsView cycles={cycles} logs={logs} prediction={prediction} updateCycle={updateCycle} deleteCycle={deleteCycle} />
  );
}

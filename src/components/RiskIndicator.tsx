import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { RiskCategory } from '../../shared/types';

export function RiskIndicator({ category }: { category: RiskCategory | string }) {
  if (category === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400 whitespace-nowrap">
        <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
        Critical
      </span>
    );
  }
  if (category === 'High') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        High
      </span>
    );
  }
  if (category === 'Moderate') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 whitespace-nowrap">
        <Info className="h-3.5 w-3.5 shrink-0" />
        Moderate
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-400 whitespace-nowrap">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      Healthy
    </span>
  );
}

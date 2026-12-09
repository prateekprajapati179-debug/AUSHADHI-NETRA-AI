import { useState } from 'react';
import { CheckCircle2, ShieldAlert, ArrowRight } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';
import type { NavTab } from '../components/LiveDemoBar';

interface ExpiryRescueViewProps {
  overview: NetworkOverview;
  onNavigate: (tab: NavTab) => void;
}

export function ExpiryRescueView({ overview, onNavigate }: ExpiryRescueViewProps) {
  const [filter, setFilter] = useState<'all' | 'rescueable' | 'blocked'>('all');

  const items = overview.expiryRescues.filter((e) => {
    if (filter === 'rescueable') return e.safeToRedistribute;
    if (filter === 'blocked') return !e.safeToRedistribute;
    return true;
  });

  const rescueableCount = overview.expiryRescues.filter((e) => e.safeToRedistribute).length;
  const blockedCount = overview.expiryRescues.filter((e) => !e.safeToRedistribute).length;
  const totalWasteInr = overview.expiryRescues.reduce((a, b) => a + b.estimatedWasteValueInr, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            FEFO (First Expiry, First Out) · 5-Gate Safety Verification
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Medicine Expiry Rescue Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Identifies near-expiry batches unlikely to be consumed locally before expiry and validates safe, cold-chain compliant redistribution.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B172B] p-1">
          {[
            { id: 'all', label: `All Flagged (${overview.expiryRescues.length})` },
            { id: 'rescueable', label: `Safe to Rescue (${rescueableCount})` },
            { id: 'blocked', label: `Safety Blocked (${blockedCount})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id as any)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === t.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Total At-Risk Batch Value</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
            ₹{totalWasteInr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">Across {overview.expiryRescues.length} monitored batches</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">FEFO Rescueable Value</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-teal-300 tabular-nums">
            ₹{overview.kpis.estimatedWastageAvoidedInr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {overview.kpis.estimatedWastageAvoidedUnits} units cleared by safety gates
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Safety Quarantine Gates</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold text-red-400 tabular-nums">
              {blockedCount} Blocked
            </div>
            <div className="mt-1 text-xs text-slate-400">Expired, recalled, or unverified</div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('redistribution')}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
          >
            Rescue Queue <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Batch Cards / Table */}
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-8 text-center text-xs text-slate-400 space-y-2.5">
            <div>No monitored batches match the current &ldquo;{filter}&rdquo; filter.</div>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="rounded-lg bg-cyan-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Show All Flagged Batches
            </button>
          </div>
        ) : (
          items.map((item) => (
          <div
            key={item.batchId}
            className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold text-cyan-300">{item.batchNumber}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300">FEFO Priority #{item.fefoRank}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">{item.facilityName}</span>
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-100">{item.medicineName}</h3>
                <div className="mt-1 text-xs text-slate-400">
                  Mfg: <span className="font-mono">{item.manufacturedDate}</span> · Exp:{' '}
                  <span className="font-mono text-slate-200">{item.expiryDate}</span> (
                  <span className={item.daysUntilExpiry <= 0 ? 'text-red-400 font-semibold' : 'text-amber-300 font-semibold'}>
                    {item.daysUntilExpiry} days remaining
                  </span>
                  ) · Storage: {item.storageCondition}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-5 sm:text-right text-xs">
                <div>
                  <div className="text-slate-400">Batch Qty</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                    {item.quantity} {item.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Local Use Before Exp</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-300 tabular-nums">
                    {item.projectedUnitsUsedBeforeExpiry} {item.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Projected Waste</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-amber-300 tabular-nums">
                    {item.projectedWastedUnits} {item.unit}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className={item.safetyChecks.notExpired ? 'text-teal-400' : 'text-red-400'}>
                  {item.safetyChecks.notExpired ? '✓ Not Expired' : '✕ Expired'}
                </span>
                <span className={item.safetyChecks.sufficientShelfLife ? 'text-teal-400' : 'text-red-400'}>
                  {item.safetyChecks.sufficientShelfLife ? '✓ Shelf Life OK' : '✕ Short Shelf Life'}
                </span>
                <span className={item.safetyChecks.storageVerified ? 'text-teal-400' : 'text-red-400'}>
                  {item.safetyChecks.storageVerified ? '✓ Storage Verified' : '✕ Unverified Storage'}
                </span>
                <span className={item.safetyChecks.notRecalled ? 'text-teal-400' : 'text-red-400'}>
                  {item.safetyChecks.notRecalled ? '✓ Not Recalled' : '✕ Recalled'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {item.safeToRedistribute ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-teal-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Transfer {item.recommendedTransferQty} {item.unit} &rarr; {item.recommendedTargetFacilityName}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-red-400">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {item.safetyChecks.reason}
                  </span>
                )}
              </div>
            </div>
          </div>
        ))
        )}
      </div>
    </div>
  );
}

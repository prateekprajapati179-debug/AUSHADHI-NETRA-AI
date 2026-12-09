import { useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';

interface ProcurementPlannerViewProps {
  overview: NetworkOverview;
  onCreatePo: (facilityId: string, medicineId: string, quantity: number) => Promise<void>;
  busy: boolean;
}

export function ProcurementPlannerView({
  overview,
  onCreatePo,
  busy,
}: ProcurementPlannerViewProps) {
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | 'Immediate' | 'Within 7 Days' | 'Scheduled'>('ALL');

  const items = overview.procurement.filter((p) =>
    urgencyFilter === 'ALL' ? p.suggestedOrderQty > 0 || p.overPurchaseAvoidedUnits > 0 : p.urgency === urgencyFilter
  );

  const totalCost = overview.procurement.reduce((a, b) => a + b.estimatedCostInr, 0);
  const totalSavings = overview.procurement.reduce((a, b) => a + b.overPurchaseSavingsInr, 0);
  const totalAvoidedUnits = overview.procurement.reduce((a, b) => a + b.overPurchaseAvoidedUnits, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Net-Demand Replenishment · Transfer-Credited Ordering
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            AI Intelligent Procurement Planner
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Calculates optimal order quantities using 30-day demand forecasts, lead-time demand, safety stock, existing POs, and incoming network redistributions to prevent over-purchasing.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B172B] p-1">
          {(['ALL', 'Immediate', 'Within 7 Days', 'Scheduled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setUrgencyFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                urgencyFilter === tab
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab === 'ALL' ? 'All Plans' : tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Recommended 30-Day Procurement Outlay</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            ₹{(totalCost / 100000).toFixed(2)} Lakhs
          </div>
          <div className="mt-1 text-xs text-slate-400">Net of active POs &amp; internal transfers</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Over-Purchasing Avoided</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-teal-300 tabular-nums">
            ₹{totalSavings.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {totalAvoidedUnits.toLocaleString('en-IN')} excess units prevented via pooling
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Immediate Reorders Needed</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
            {overview.procurement.filter((p) => p.urgency === 'Immediate').length}
          </div>
          <div className="mt-1 text-xs text-slate-400">Click Authorize PO to log simulated order</div>
        </div>
      </div>

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-8 text-center text-xs text-slate-400 space-y-2.5">
            <div>No procurement recommendations match the &ldquo;{urgencyFilter}&rdquo; urgency filter.</div>
            <button
              type="button"
              onClick={() => setUrgencyFilter('ALL')}
              className="rounded-lg bg-cyan-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Show All Procurement Plans
            </button>
          </div>
        ) : (
          items.slice(0, 30).map((item) => (
          <div
            key={`${item.facilityId}-${item.medicineId}`}
            className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-cyan-300">{item.facilityName}</span>
                  <span className="text-slate-500">·</span>
                  <span
                    className={`font-semibold ${
                      item.urgency === 'Immediate'
                        ? 'text-red-400'
                        : item.urgency === 'Within 7 Days'
                          ? 'text-amber-300'
                          : 'text-teal-300'
                    }`}
                  >
                    {item.urgency}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono text-slate-400">
                    Reorder by {item.recommendedReorderDate}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-100">{item.medicineName}</h3>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-xs text-slate-400">Suggested Order Qty</div>
                  <div className="font-mono text-lg font-semibold text-cyan-300 tabular-nums">
                    {item.suggestedOrderQty} {item.unit}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                    Est. ₹{item.estimatedCostInr.toLocaleString('en-IN')}
                  </div>
                </div>
                {item.suggestedOrderQty > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onCreatePo(item.facilityId, item.medicineId, item.suggestedOrderQty)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    Authorize PO
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800/80 bg-[#071020] p-2.5 text-xs sm:grid-cols-6">
              <div>
                <span className="text-slate-400">On Hand: </span>
                <span className="font-mono text-slate-200 tabular-nums">{item.currentStock}</span>
              </div>
              <div>
                <span className="text-slate-400">Pending PO: </span>
                <span className="font-mono text-slate-200 tabular-nums">{item.pendingPoUnits}</span>
              </div>
              <div>
                <span className="text-slate-400">Transfer Credit: </span>
                <span className="font-mono text-teal-300 tabular-nums">+{item.incomingRedistributionUnits}</span>
              </div>
              <div>
                <span className="text-slate-400">30d Demand: </span>
                <span className="font-mono text-slate-200 tabular-nums">{item.forecast30DayDemand}</span>
              </div>
              <div>
                <span className="text-slate-400">Safety Stock: </span>
                <span className="font-mono text-slate-200 tabular-nums">{item.safetyStock}</span>
              </div>
              <div>
                <span className="text-slate-400">Over-Purchase Avoided: </span>
                <span className="font-mono text-teal-300 tabular-nums">{item.overPurchaseAvoidedUnits}</span>
              </div>
            </div>

            <p className="text-xs text-slate-300">{item.explanation}</p>
          </div>
        ))
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { CheckCircle2, Play, ShieldAlert, Zap } from 'lucide-react';
import type {
  BlackoutMode,
  NetworkOverview,
  RescuePlanStrategyId,
} from '../../shared/types';
import { RescueNetworkGraph } from '../components/RescueNetworkGraph';
import type { NavTab } from '../components/LiveDemoBar';

interface RescueIntelligenceNetworkViewProps {
  overview: NetworkOverview;
  onRunBlackout: (mode: BlackoutMode) => Promise<void>;
  onStagePlan: (strategyId: RescuePlanStrategyId) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  busy: boolean;
}

const BLACKOUT_OPTIONS: { id: BlackoutMode; label: string; desc: string }[] = [
  { id: 'supplier_failure', label: 'Supplier Failure', desc: '+9d vendor delay & PO stall' },
  { id: 'hub_failure', label: 'Distribution Hub Failure', desc: 'Mumbai & Hyderabad depots -80%' },
  { id: 'route_disruption', label: 'Route Disruption', desc: 'Major inter-state corridors cut' },
  { id: 'regional_surge', label: 'Regional Demand Surge', desc: '2.5x North/East demand shock' },
  { id: 'combined', label: 'Combined Multi-Blackout', desc: 'Concurrent supplier + hub + route shock' },
];

export function RescueIntelligenceNetworkView({
  overview,
  onRunBlackout,
  onStagePlan,
  onNavigate,
  busy,
}: RescueIntelligenceNetworkViewProps) {
  const { rescueNetwork } = overview;
  const [selectedStrategy, setSelectedStrategy] = useState<RescuePlanStrategyId>(
    rescueNetwork.recommendedPlanId
  );
  const [rippleFilter, setRippleFilter] = useState<'all' | 'rejected' | 'safe'>('all');

  const activePlan =
    rescueNetwork.plans.find((p) => p.strategyId === selectedStrategy) ??
    rescueNetwork.plans[0];

  const filteredRipples = rescueNetwork.rippleChecks.filter((r) => {
    if (rippleFilter === 'rejected') return r.verdict !== 'Safe';
    if (rippleFilter === 'safe') return r.verdict === 'Safe';
    return true;
  });

  const gradeColor =
    rescueNetwork.resilience.overallScore >= 80
      ? 'text-teal-300'
      : rescueNetwork.resilience.overallScore >= 65
        ? 'text-cyan-300'
        : rescueNetwork.resilience.overallScore >= 45
          ? 'text-amber-300'
          : 'text-red-400';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Medicine Rescue Intelligence Network · Simulated Optimization &amp; Resilience Audit
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Autopilot Redistribution, Ripple Guard &amp; Blackout Predictor
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            {rescueNetwork.autopilotStatus}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || !activePlan || activePlan.transfers.length === 0}
            onClick={() => activePlan && void onStagePlan(activePlan.strategyId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Stage {activePlan ? activePlan.label.split(' · ')[0] : 'Rescue'} Proposals
          </button>
          <button
            type="button"
            onClick={() => onNavigate('redistribution')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B172B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
          >
            Review Pending Queue ({overview.kpis.pendingTransferProposals})
          </button>
        </div>
      </div>

      {/* Section 1: Network Resilience Intelligence (Transparent Score + 5 Measurable Indicators) */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <div className="text-xs font-medium text-slate-400">
              Network Resilience Intelligence · {rescueNetwork.resilience.simulatedNotice}
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-50">
              Transparent Resilience Score:{' '}
              <span className={`font-mono tabular-nums ${gradeColor}`}>
                {rescueNetwork.resilience.overallScore} / 100
              </span>{' '}
              <span className="text-sm font-semibold text-slate-300">
                ({rescueNetwork.resilience.grade})
              </span>
            </h2>
          </div>
          <div className="text-xs font-mono text-cyan-300 bg-[#060D1A] border border-slate-800 rounded-lg px-3 py-2">
            {rescueNetwork.resilience.formulaDescription}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {rescueNetwork.resilience.indicators.map((ind) => (
            <div
              key={ind.name}
              className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">{ind.name}</span>
                <span className="font-mono text-cyan-300">{ind.weightPct}%</span>
              </div>
              <div className="font-mono text-xl font-bold text-slate-50 tabular-nums">
                {ind.normalizedScore}
                <span className="text-xs font-normal text-slate-400"> / 100</span>
              </div>
              <div className="text-[11px] font-mono text-teal-300 tabular-nums">
                Contribution: +{ind.weightedContribution} pts
              </div>
              <div className="text-[11px] text-slate-400">{ind.rawValueLabel}</div>
              <div className="text-[10px] text-slate-500">{ind.formula}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 2: Rescue Mission Optimiser (Compare 4 Feasible Plans A–D) + Animated Network Simulation */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Rescue Mission Optimiser — 4 Feasible Plans Compared
            </h2>
            <p className="text-xs text-slate-400">
              Select any plan (A–D) to animate its routes and inspect hospital availability changes
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-800 bg-[#070F1E] p-1">
            {rescueNetwork.plans.map((pl) => {
              const active = pl.strategyId === activePlan.strategyId;
              return (
                <button
                  key={pl.strategyId}
                  type="button"
                  onClick={() => setSelectedStrategy(pl.strategyId)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    active
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  {pl.label.split(' · ')[0]} · {pl.objectiveTag}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4-Plan Side-by-Side Comparison Table */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Rescue Plan (Simulated)</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Transfers</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Units Moved</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Expiry Rescued</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Avg / Max ETA</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Freight Cost</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Hospitals</th>
                  <th className="py-2.5 font-medium">Trade-Off Analysis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {rescueNetwork.plans.map((pl) => {
                  const selected = pl.strategyId === activePlan.strategyId;
                  return (
                    <tr
                      key={pl.strategyId}
                      onClick={() => setSelectedStrategy(pl.strategyId)}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-cyan-500/12' : 'hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-semibold text-slate-100 whitespace-nowrap">
                        {pl.label}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                        {pl.transfers.length}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold text-cyan-300 tabular-nums">
                        {pl.totalUnitsRedistributed}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-teal-300 tabular-nums">
                        {pl.expiryWastePreventedUnits}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {pl.avgTransitHours}h / {pl.maxTransitHours}h
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-amber-300 tabular-nums">
                        ₹{pl.totalTransportCostInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                        {pl.hospitalsProtectedCount}
                      </td>
                      <td className="py-2.5 text-slate-300 max-w-md">{pl.tradeOffAnalysis}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Interactive Animated Network Simulation Canvas */}
        <RescueNetworkGraph
          facilities={overview.facilities}
          predictions={overview.predictions}
          routes={overview.routes}
          activePlan={activePlan}
        />

        {/* Selected Plan Transfer Manifest */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                {activePlan.label} — Transfer Manifest
              </h3>
              <p className="text-xs text-slate-400">{activePlan.summary}</p>
            </div>
            <span className="text-[11px] text-slate-400">{activePlan.simulatedNotice}</span>
          </div>

          {activePlan.transfers.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-6 text-center text-xs text-slate-400">
              No feasible ripple-safe transfers needed or available under current inventory state.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Hop</th>
                    <th className="py-2 pr-3 font-medium">Route</th>
                    <th className="py-2 pr-3 font-medium">Medicine &amp; Batch</th>
                    <th className="py-2 pr-3 font-medium text-right">Qty</th>
                    <th className="py-2 pr-3 font-medium text-right">Donor After</th>
                    <th className="py-2 pr-3 font-medium text-right">Receiver Runway</th>
                    <th className="py-2 pr-3 font-medium text-right">Transit</th>
                    <th className="py-2 font-medium text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {activePlan.transfers.map((tr) => (
                    <tr key={tr.hopId} className="hover:bg-slate-900/40">
                      <td className="py-2 pr-3 font-mono text-cyan-300">{tr.hopId}</td>
                      <td className="py-2 pr-3 font-mono text-slate-200">
                        {tr.sourceFacilityCode} &rarr; {tr.destinationFacilityCode}
                      </td>
                      <td className="py-2 pr-3 text-slate-300">
                        {tr.medicineName} ·{' '}
                        <span className="font-mono text-slate-400">
                          {tr.batchNumber} ({tr.daysUntilExpiry}d)
                        </span>
                      </td>
                      <td className="py-2 pr-3 text-right font-mono font-semibold text-cyan-300 tabular-nums">
                        {tr.quantity} {tr.unit}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-teal-300 tabular-nums">
                        {tr.sourceStockAfter} ({tr.sourceDaysAfter}d)
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-200 tabular-nums">
                        {tr.destDaysBefore}d &rarr; {tr.destDaysAfter}d
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {tr.transitHours}h
                      </td>
                      <td className="py-2 text-right font-mono text-slate-300 tabular-nums">
                        ₹{tr.transportCostInr.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Ripple Effect Intelligence */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Ripple Effect Intelligence &amp; Unsafe Chain Gate
            </h2>
            <p className="text-xs text-slate-400">
              Pre-transfer donor simulation checks safety floors, secondary shortages, circular chains (A&rarr;B&rarr;A), and cold-chain/expiry rules.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070F1E] p-1">
            {(['all', 'rejected', 'safe'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setRippleFilter(f)}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                  rippleFilter === f
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {f === 'all'
                  ? `All Checks (${rescueNetwork.rippleChecks.length})`
                  : f === 'rejected'
                    ? `Rejected (${rescueNetwork.rejectedChainsCount})`
                    : `Cleared (${rescueNetwork.rippleChecks.length - rescueNetwork.rejectedChainsCount})`}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-medium">Verdict</th>
                <th className="py-2 pr-3 font-medium">Transfer Evaluated</th>
                <th className="py-2 pr-3 font-medium">Medicine</th>
                <th className="py-2 pr-3 font-medium text-right">Qty</th>
                <th className="py-2 pr-3 font-medium text-right">Donor Runway After</th>
                <th className="py-2 font-medium">Simulation Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredRipples.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    No ripple simulation entries match this filter.
                  </td>
                </tr>
              ) : (
                filteredRipples.map((r, i) => (
                  <tr
                    key={`${r.hopId}-${i}`}
                    className={r.verdict === 'Safe' ? 'hover:bg-slate-900/40' : 'bg-red-500/5'}
                  >
                    <td
                      className={`py-2 pr-3 font-semibold whitespace-nowrap ${
                        r.verdict === 'Safe' ? 'text-teal-300' : 'text-red-400'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {r.verdict !== 'Safe' && <ShieldAlert className="h-3.5 w-3.5 shrink-0" />}
                        {r.verdict}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-slate-200">
                      {r.sourceFacilityCode} &rarr; {r.destinationFacilityCode}
                    </td>
                    <td className="py-2 pr-3 text-slate-300">{r.medicineName}</td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-200">
                      {r.quantity}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-cyan-300">
                      {r.donorDaysRemainingAfter}d
                    </td>
                    <td className="py-2 text-slate-400">{r.simulationDetail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 4: Medicine Blackout Predictor */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="text-xs font-semibold text-amber-300">
              Medicine Blackout Predictor · {rescueNetwork.blackoutPrediction.simulatedNotice}
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-slate-50">
              {rescueNetwork.blackoutPrediction.modeLabel}
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BLACKOUT_OPTIONS.map((opt) => {
              const active = rescueNetwork.blackoutPrediction.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void onRunBlackout(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 ${
                    active
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200 font-semibold'
                      : 'border-slate-700 bg-[#071020] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {active ? <Zap className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Blackout Summary KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="text-slate-400">Hospitals Affected</div>
            <div className="mt-1 font-mono text-xl font-bold text-red-400 tabular-nums">
              {rescueNetwork.blackoutPrediction.affectedFacilityCount} / {overview.facilities.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="text-slate-400">Medicines At Risk</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
              {rescueNetwork.blackoutPrediction.affectedMedicineCount} / {overview.medicines.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="text-slate-400">Stockout Risk Pairs</div>
            <div className="mt-1 font-mono text-xl font-bold text-red-300 tabular-nums">
              {rescueNetwork.blackoutPrediction.projectedStockoutPairs}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="text-slate-400">14d Unmet Demand</div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
              {rescueNetwork.blackoutPrediction.totalUnmetDemandUnits.toLocaleString('en-IN')} units
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="text-slate-400">Avg Recovery Time</div>
            <div className="mt-1 font-mono text-xl font-bold text-cyan-300 tabular-nums">
              {rescueNetwork.blackoutPrediction.avgRecoveryDays} days
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="mb-2 text-xs font-semibold text-slate-200">
              Affected Hospitals Breakdown
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5 pr-2 font-medium">Hospital</th>
                  <th className="py-1.5 pr-2 font-medium">Severity</th>
                  <th className="py-1.5 pr-2 font-medium text-right">Shortfall</th>
                  <th className="py-1.5 font-medium text-right">Recovery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {rescueNetwork.blackoutPrediction.affectedHospitals.map((h) => (
                  <tr key={h.facilityId}>
                    <td className="py-2 pr-2">
                      <div className="font-semibold text-slate-200">
                        {h.facilityCode} · {h.city}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[240px]">
                        {h.criticalMedicines.join(', ')}
                      </div>
                    </td>
                    <td
                      className={`py-2 pr-2 font-semibold ${
                        h.severity === 'Blackout Risk'
                          ? 'text-red-400'
                          : h.severity === 'Severe Strain'
                            ? 'text-amber-300'
                            : 'text-cyan-300'
                      }`}
                    >
                      {h.severity}
                    </td>
                    <td className="py-2 pr-2 text-right font-mono text-amber-300 tabular-nums">
                      {h.unmetDemandUnits} u
                    </td>
                    <td className="py-2 text-right font-mono text-slate-300 tabular-nums">
                      {h.recoveryHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#071020] p-3">
            <div className="mb-2 text-xs font-semibold text-slate-200">
              Affected Essential Medicines
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5 pr-2 font-medium">Medicine</th>
                  <th className="py-1.5 pr-2 font-medium text-right">Hospitals</th>
                  <th className="py-1.5 pr-2 font-medium text-right">14d Shortfall</th>
                  <th className="py-1.5 font-medium text-right">Earliest Blackout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {rescueNetwork.blackoutPrediction.affectedMedicines.map((m) => (
                  <tr key={m.medicineId}>
                    <td className="py-2 pr-2 font-medium text-slate-200">{m.medicineName}</td>
                    <td className="py-2 pr-2 text-right font-mono text-slate-300 tabular-nums">
                      {m.facilitiesImpacted}
                    </td>
                    <td className="py-2 pr-2 text-right font-mono text-amber-300 tabular-nums">
                      {m.totalShortfallUnits} u
                    </td>
                    <td className="py-2 text-right font-mono text-red-300 tabular-nums">
                      {m.blackoutEtaDays}d
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Section 5: Structured 6-Part Decision Audit Trail */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-100">
          Decision Audit Ledger ({rescueNetwork.decisionAudits.length} Audited Recommendations)
        </h2>

        {rescueNetwork.decisionAudits.length === 0 ? (
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-8 text-center text-xs text-slate-400">
            No active rescue audit entries for the current baseline.
          </div>
        ) : (
          rescueNetwork.decisionAudits.map((audit) => (
            <div
              key={audit.recommendationId}
              className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <h3 className="text-sm font-bold text-slate-100">{audit.title}</h3>
                <span className="font-mono text-xs text-cyan-300">{audit.recommendationId}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
                  <div className="font-semibold text-cyan-300">1. Input Data</div>
                  <ul className="mt-1 list-disc pl-4 text-slate-300 space-y-0.5">
                    {audit.inputData.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
                  <div className="font-semibold text-cyan-300">2. Calculation</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{audit.calculation}</p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
                  <div className="font-semibold text-teal-300">3. Constraints Enforced</div>
                  <ul className="mt-1 list-disc pl-4 text-slate-300 space-y-0.5">
                    {audit.constraints.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
                  <div className="font-semibold text-slate-200">4. Alternatives Evaluated</div>
                  <ul className="mt-1 list-disc pl-4 text-slate-300 space-y-0.5">
                    {audit.alternatives.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
                  <div className="font-semibold text-amber-300">5. Rejection Reasons</div>
                  <ul className="mt-1 list-disc pl-4 text-slate-300 space-y-0.5">
                    {audit.rejectionReasons.map((rj, i) => (
                      <li key={i}>{rj}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-teal-500/30 bg-teal-500/10 p-3">
                  <div className="font-semibold text-teal-300">6. Final Recommendation</div>
                  <p className="mt-1 text-slate-100 leading-relaxed">{audit.finalRecommendation}</p>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

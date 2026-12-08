import { useEffect, useState } from 'react';
import { ArrowRight, Ban, CheckCircle2, Scale, ShieldAlert, Truck, XCircle } from 'lucide-react';
import type { EquityPriorityConfig, NetworkOverview } from '../../shared/types';

interface SmartRedistributionViewProps {
  overview: NetworkOverview;
  onReviewProposal: (id: string, decision: 'Approved' | 'Rejected' | 'Cancelled') => Promise<void>;
  onConfirmReceipt: (id: string) => Promise<void>;
  onUpdateEquityWeights: (weights: Partial<EquityPriorityConfig>) => Promise<void>;
  busy: boolean;
}

export function SmartRedistributionView({
  overview,
  onReviewProposal,
  onConfirmReceipt,
  onUpdateEquityWeights,
  busy,
}: SmartRedistributionViewProps) {
  const [tab, setTab] = useState<'pending' | 'reviewed' | 'safety-blocks' | 'fairness'>('pending');
  const [draftWeights, setDraftWeights] = useState<EquityPriorityConfig>(
    overview.equityPriority.config
  );

  useEffect(() => {
    setDraftWeights(overview.equityPriority.config);
  }, [overview.equityPriority.config]);

  const weightSum =
    draftWeights.urgencyWeightPct +
    draftWeights.stockoutTimeWeightPct +
    draftWeights.demandWeightPct +
    draftWeights.remotenessWeightPct +
    draftWeights.accessibilityWeightPct +
    draftWeights.populationWeightPct;

  const pending = overview.proposals.filter((p) => p.status === 'Pending Approval');
  const reviewed = overview.proposals.filter((p) => p.status !== 'Pending Approval');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Fairness-Aware Network Optimization · Approval, Rejection &amp; Cancellation Workflows
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Smart Medicine Rescue &amp; Redistribution Network
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Optimizes feasible donor-to-receiver transfers respecting FEFO shelf-life, transport time, cold-chain integrity, and donor safety floors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B172B] p-1">
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'pending'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Pending ({pending.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reviewed')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'reviewed'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Reviewed ({reviewed.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('safety-blocks')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'safety-blocks'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Safety Blocks ({overview.rejectedCandidates.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('fairness')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'fairness'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Fairness Engine
          </button>
        </div>
      </div>

      {tab === 'fairness' ? (
        <div className="space-y-5">
          {/* Rural & Equity Emergency Priority Configuration */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
                  <Scale className="h-4 w-4" />
                  Rural &amp; Equity Emergency Priority Framework (Persisted SQLite Policy)
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {overview.equityPriority.formulaNote} Last reviewed by{' '}
                  <strong className="text-slate-200">{overview.equityPriority.config.lastReviewedBy}</strong>.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  Sum: {weightSum}%
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onUpdateEquityWeights(draftWeights)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
                >
                  Approve &amp; Recalculate Priorities
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7 text-xs">
              {(
                [
                  { key: 'urgencyWeightPct', label: 'Clinical Urgency %', min: 0, max: 60, step: 5 },
                  { key: 'stockoutTimeWeightPct', label: 'Time to Stockout %', min: 0, max: 60, step: 5 },
                  { key: 'demandWeightPct', label: 'Daily Demand %', min: 0, max: 40, step: 5 },
                  { key: 'remotenessWeightPct', label: 'Remoteness %', min: 0, max: 50, step: 5 },
                  { key: 'accessibilityWeightPct', label: 'Route Constraint %', min: 0, max: 40, step: 5 },
                  { key: 'populationWeightPct', label: 'Catchment Pop %', min: 0, max: 40, step: 5 },
                  { key: 'ruralBonusMultiplier', label: 'PHC/CHC Multiplier', min: 1.0, max: 2.5, step: 0.05 },
                ] as const
              ).map((field) => (
                <label key={field.key} className="rounded-lg border border-slate-800 bg-[#071020] p-2.5 space-y-1">
                  <span className="block text-[11px] text-slate-400">{field.label}</span>
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={draftWeights[field.key]}
                    onChange={(e) =>
                      setDraftWeights((prev) => ({
                        ...prev,
                        [field.key]: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded border border-slate-700 bg-[#060D1A] px-2 py-1 font-mono text-xs font-semibold text-cyan-300 tabular-nums focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Rank</th>
                    <th className="py-2 pr-3 font-medium">Facility</th>
                    <th className="py-2 pr-3 font-medium">Tier</th>
                    <th className="py-2 pr-3 font-medium text-right">Catchment</th>
                    <th className="py-2 pr-3 font-medium text-right">Remoteness</th>
                    <th className="py-2 pr-3 font-medium text-right">Route Access</th>
                    <th className="py-2 pr-3 font-medium text-right">Critical SKUs</th>
                    <th className="py-2 pr-3 font-medium text-right">Min Runway</th>
                    <th className="py-2 pr-3 font-medium text-right">Priority Score</th>
                    <th className="py-2 font-medium">Equity Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {overview.equityPriority.rankings.map((row) => (
                    <tr
                      key={row.facilityId}
                      className={
                        row.tier === 'PHC' || row.tier === 'CHC'
                          ? 'bg-amber-500/5 hover:bg-amber-500/10'
                          : 'hover:bg-slate-900/40'
                      }
                    >
                      <td className="py-2 pr-3 font-mono font-bold text-cyan-300 tabular-nums">
                        #{row.rank}
                      </td>
                      <td className="py-2 pr-3 font-medium text-slate-100 whitespace-nowrap">
                        {row.facilityCode} · {row.facilityName}
                      </td>
                      <td className="py-2 pr-3 font-mono text-amber-300 whitespace-nowrap">
                        {row.tier}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {(row.populationServed / 100000).toFixed(2)}L
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.remotenessScore}/10
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {row.routeAccessibilityScore}/10
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-red-400 tabular-nums">
                        {row.criticalPairsCount}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-200 tabular-nums">
                        {row.minDaysRemaining}d
                      </td>
                      <td className="py-2 pr-3 text-right font-mono font-bold text-teal-300 tabular-nums">
                        {row.compositePriorityScore}
                      </td>
                      <td className="py-2 text-slate-400 max-w-xs">{row.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-cyan-300">
              Transparent Allocation &amp; Anti-Hoarding Principles
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
              {overview.fairnessSummary.allocationPrinciples.map((rule, i) => (
                <li key={i}>{rule}</li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Anti-Hoarding Surplus Alerts
                </h3>
                <p className="text-xs text-slate-400">
                  Facilities holding stock above Safety Stock + 18-day buffer while peers face shortages
                </p>
              </div>
              <div className="space-y-2 text-xs">
                {overview.fairnessSummary.antiHoardingAlerts.length === 0 ? (
                  <p className="text-slate-400">No excess hoarding detected across active nodes.</p>
                ) : (
                  overview.fairnessSummary.antiHoardingAlerts.map((h, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#071020] p-3"
                    >
                      <div>
                        <div className="font-semibold text-slate-200">{h.facilityName}</div>
                        <div className="text-slate-400">{h.medicineName}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-amber-300">+{h.excessHoardedUnits} excess units</div>
                        <div className="text-[11px] text-slate-400">
                          {h.currentStock} vs {h.safetyPlusBuffer} cap
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Multi-Hospital Competition Resolution
                </h3>
                <p className="text-xs text-slate-400">
                  How competing facility requests are prioritized fairly
                </p>
              </div>
              <div className="space-y-2 text-xs">
                {overview.fairnessSummary.competingRequests.map((cr, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1"
                  >
                    <div className="font-semibold text-cyan-300">{cr.medicineName}</div>
                    <div className="text-slate-300">
                      Competing Nodes: {cr.competingFacilities.join(' · ')}
                    </div>
                    <div className="text-[11px] text-slate-400">{cr.allocationMethod}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'safety-blocks' ? (
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Fairness &amp; Safety Engine — Blocked Unsafe Candidates
            </h2>
            <p className="text-xs text-slate-400">
              Automatically rejects expired batches, recalled lots, batches expiring before arrival, unavailable routes, and unverified cold-chain storage.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Rule Violated</th>
                  <th className="py-2.5 pr-3 font-medium">Source Facility</th>
                  <th className="py-2.5 pr-3 font-medium">Destination</th>
                  <th className="py-2.5 pr-3 font-medium">Medicine &amp; Batch</th>
                  <th className="py-2.5 font-medium">Safety Audit Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {overview.rejectedCandidates.map((rej, idx) => (
                  <tr key={idx} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3 font-semibold text-red-400 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {rej.ruleViolated}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200">{rej.sourceFacilityName}</td>
                    <td className="py-2.5 pr-3 text-slate-300">{rej.destinationFacilityName}</td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {rej.medicineName} · <span className="font-mono text-cyan-300">{rej.batchNumber}</span>
                    </td>
                    <td className="py-2.5 text-slate-400">{rej.rejectionReason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {(tab === 'pending' ? pending : reviewed).length === 0 ? (
            <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-8 text-center text-sm text-slate-400">
              {tab === 'pending'
                ? 'No pending transfer proposals remaining. All urgent deficits are balanced or reviewed.'
                : 'No transfers have been approved, rejected, or cancelled yet in this session.'}
            </div>
          ) : (
            (tab === 'pending' ? pending : reviewed).map((prop) => (
              <div
                key={prop.id}
                className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-cyan-300">{prop.id}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-300">
                        {prop.isExpiryRescue ? 'FEFO Expiry Rescue Transfer' : 'Surplus Rebalance Transfer'}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="font-mono text-slate-400">
                        Fairness Score {prop.fairnessPriorityScore}
                      </span>
                    </div>

                    <h3 className="mt-1.5 flex flex-wrap items-center gap-2 text-base font-bold text-slate-50">
                      <span>{prop.sourceFacilityName}</span>
                      <ArrowRight className="h-4 w-4 text-cyan-400" />
                      <span>{prop.destinationFacilityName}</span>
                    </h3>

                    <div className="mt-1 text-xs text-slate-300">
                      Medicine: <strong className="text-slate-100">{prop.medicineName}</strong> · Quantity:{' '}
                      <strong className="font-mono text-cyan-300">
                        {prop.transferQuantity} {prop.unit}
                      </strong>{' '}
                      · Batch <span className="font-mono">{prop.batchNumber}</span> (Expires{' '}
                      <span className="font-mono">{prop.batchExpiryDate}</span>, {prop.daysUntilExpiry}d left)
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {prop.status === 'Pending Approval' ? (
                      <>
                        <button
                          type="button"
                          disabled={
                            busy ||
                            (prop.proofReport !== undefined &&
                              prop.proofReport.overallStatus !== 'PROVEN_SAFE')
                          }
                          onClick={() => onReviewProposal(prop.id, 'Approved')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                          title={
                            prop.proofReport && prop.proofReport.overallStatus !== 'PROVEN_SAFE'
                              ? `Blocked by Proof Engine (${prop.proofReport.overallStatus})`
                              : 'Authorize transfer after Proof-Carrying verification'
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {prop.proofReport && prop.proofReport.overallStatus !== 'PROVEN_SAFE'
                            ? 'Blocked by Proof Gate'
                            : 'Approve'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onReviewProposal(prop.id, 'Rejected')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50 whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onReviewProposal(prop.id, 'Cancelled')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 disabled:opacity-50 whitespace-nowrap"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            prop.status === 'Delivered'
                              ? 'text-teal-300'
                              : prop.status === 'Approved' || prop.status === 'In Transit'
                                ? 'text-cyan-300'
                                : prop.status === 'Cancelled'
                                  ? 'text-slate-400'
                                  : 'text-red-400'
                          }`}
                        >
                          {prop.status === 'Delivered' || prop.status === 'Approved' ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : prop.status === 'In Transit' ? (
                            <Truck className="h-4 w-4" />
                          ) : (
                            <XCircle className="h-4 w-4" />
                          )}
                          {prop.status} {prop.reviewedBy ? `· ${prop.reviewedBy}` : ''}
                        </span>
                        {(prop.status === 'Approved' || prop.status === 'In Transit') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onConfirmReceipt(prop.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Truck className="h-3.5 w-3.5" />
                            Confirm Receipt (Delivered)
                          </button>
                        )}
                        {prop.status === 'Approved' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onReviewProposal(prop.id, 'Cancelled')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:border-amber-500/50 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Cancel &amp; Reverse
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800/80 bg-[#071020] p-3 text-xs sm:grid-cols-5">
                  <div>
                    <div className="text-slate-400">Donor Before &rarr; After</div>
                    <div className="mt-0.5 font-mono text-slate-100 tabular-nums">
                      {prop.sourceStockBefore} &rarr; {prop.sourceStockAfter} {prop.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Donor Safety Floor</div>
                    <div className="mt-0.5 font-mono text-teal-300 tabular-nums">
                      {prop.sourceSafetyStock} {prop.unit} (Protected)
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Receiver Before &rarr; After</div>
                    <div className="mt-0.5 font-mono text-cyan-300 tabular-nums">
                      {prop.destStockBefore} &rarr; {prop.destStockAfter} {prop.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Corridor Distance / ETA</div>
                    <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                      {prop.distanceKm} km · {prop.estimatedArrivalLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Shortage Risk Reduction</div>
                    <div className="mt-0.5 font-mono font-semibold text-teal-300 tabular-nums">
                      -{prop.riskReductionPct}% risk
                    </div>
                  </div>
                </div>

                {/* Multi-Objective Optimization Score Breakdown */}
                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-cyan-500/20 bg-[#071326] p-3 text-xs sm:grid-cols-6">
                  <div>
                    <div className="text-slate-400">Composite Score</div>
                    <div className="mt-0.5 font-mono font-bold text-cyan-300 tabular-nums">
                      {prop.objectiveBreakdown.totalScore} / 100
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Shortage Relief</div>
                    <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                      {prop.objectiveBreakdown.shortageReductionScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Expiry Rescue</div>
                    <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                      {prop.objectiveBreakdown.expiryPreventionScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Transit Speed</div>
                    <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                      {prop.objectiveBreakdown.transitSpeedScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Fairness Index</div>
                    <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                      {prop.objectiveBreakdown.fairnessScore}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Donor Safety Margin</div>
                    <div className="mt-0.5 font-mono text-teal-300 tabular-nums">
                      +{prop.objectiveBreakdown.safetyMarginAfterUnits} {prop.unit}
                    </div>
                  </div>
                </div>

                {/* Counterfactual Explainability Block */}
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 rounded-lg border border-slate-800/70 bg-[#060D1A]/75 p-3 text-xs">
                  <div>
                    <span className="font-semibold text-cyan-300">Why This Facility Was Selected: </span>
                    <span className="text-slate-300">{prop.counterfactualReasoning.whyFacilitySelected}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-cyan-300">Why This Quantity: </span>
                    <span className="text-slate-300">{prop.counterfactualReasoning.whyQuantityRecommended}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-amber-300">Why Alternatives Were Rejected: </span>
                    <span className="text-slate-400">
                      {prop.counterfactualReasoning.whyOthersRejected.join(' ')}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-red-300">If No Action Taken: </span>
                    <span className="text-slate-300">
                      {prop.counterfactualReasoning.whatIfNoAction}
                    </span>
                  </div>
                  <div className="md:col-span-2">
                    <span className="font-semibold text-teal-300">Alternative Action &amp; Fairness: </span>
                    <span className="text-slate-300">
                      {prop.counterfactualReasoning.alternativeAction}{' '}
                      ({prop.counterfactualReasoning.fairnessAllocationNote})
                    </span>
                  </div>
                </div>

                {/* Multi-Option Comparison Table */}
                {prop.alternativeSolutions.length > 0 && (
                  <div className="rounded-lg border border-slate-800/75 bg-[#060D1A]/85 p-3">
                    <div className="mb-2 text-xs font-semibold text-slate-200">
                      Multi-Objective Candidate Comparison ({prop.alternativeSolutions.length} Options Evaluated)
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] text-left text-[11px]">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="py-1.5 pr-3 font-medium">Candidate Option</th>
                            <th className="py-1.5 pr-3 font-medium">Source</th>
                            <th className="py-1.5 pr-3 font-medium">Batch</th>
                            <th className="py-1.5 pr-3 font-medium text-right">Qty</th>
                            <th className="py-1.5 pr-3 font-medium text-right">Transit</th>
                            <th className="py-1.5 pr-3 font-medium text-right">Score</th>
                            <th className="py-1.5 font-medium">Selection Outcome</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/50">
                          {prop.alternativeSolutions.map((alt, aIdx) => (
                            <tr key={aIdx} className={alt.feasible ? '' : 'bg-red-500/5'}>
                              <td className="py-1.5 pr-3 font-medium text-slate-200">{alt.candidateLabel}</td>
                              <td className="py-1.5 pr-3 font-mono text-cyan-300">{alt.sourceFacilityCode}</td>
                              <td className="py-1.5 pr-3 font-mono text-slate-300">{alt.batchNumber}</td>
                              <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-slate-200">
                                {alt.transferQuantity}
                              </td>
                              <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-slate-300">
                                {alt.transitHours}h
                              </td>
                              <td className="py-1.5 pr-3 text-right font-mono tabular-nums font-semibold text-cyan-300">
                                {alt.compositeScore}
                              </td>
                              <td className={`py-1.5 ${alt.feasible ? 'text-slate-300' : 'text-red-300'}`}>
                                {alt.whyNotPreferred}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 10-Check Proof-Carrying Rescue Engine Evidence Report */}
                {prop.proofReport && (
                  <div className="rounded-lg border border-slate-800/90 bg-[#060D1A]/90 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-100">
                        Proof-Carrying Rescue Engine — 10-Point Safety Verification Report
                      </div>
                      <span
                        className={`font-mono text-xs font-bold ${
                          prop.proofReport.overallStatus === 'PROVEN_SAFE'
                            ? 'text-teal-300'
                            : prop.proofReport.overallStatus === 'BLOCKED_UNKNOWN'
                              ? 'text-amber-300'
                              : 'text-red-400'
                        }`}
                      >
                        {prop.proofReport.overallStatus} (
                        {prop.proofReport.autoApprovalAllowed
                          ? 'Eligible for Authorization'
                          : 'Automatic & Human Approval Blocked'}
                        )
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                      {prop.proofReport.checks.map((chk) => (
                        <div
                          key={chk.checkName}
                          className="rounded-md border border-slate-800/80 bg-[#071020] p-2 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-200">{chk.checkName}</span>
                            <span
                              className={`font-mono font-bold ${
                                chk.status === 'PASS'
                                  ? 'text-teal-300'
                                  : chk.status === 'UNKNOWN'
                                    ? 'text-amber-300'
                                    : 'text-red-400'
                              }`}
                            >
                              {chk.status}
                            </span>
                          </div>
                          <div className="mt-1 text-slate-400">{chk.observedValue}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-teal-400">
                  {prop.safetyValidationNotes.map((note, idx) => (
                    <span key={idx}>✓ {note}</span>
                  ))}
                </div>
              </div>
            ))
          )}

          {/* Proof-of-Rescue End-to-End Delivery Ledger Table */}
          {reviewed.length > 0 && (
            <div className="rounded-xl border border-cyan-500/30 bg-[#0B172B]/90 p-4 space-y-3">
              <div>
                <h2 className="text-sm font-semibold text-cyan-300">
                  Proof-of-Rescue End-to-End Dispatch &amp; Delivery Confirmation Ledger ({reviewed.length} records)
                </h2>
                <p className="text-xs text-slate-400">
                  Tracks every authorized request from dispatch through receiving officer confirmation and final clinical outcome.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Request ID</th>
                      <th className="py-2 pr-3 font-medium">Donor &rarr; Receiver</th>
                      <th className="py-2 pr-3 font-medium">Medicine / Batch</th>
                      <th className="py-2 pr-3 font-medium text-right">Qty</th>
                      <th className="py-2 pr-3 font-medium">Approver</th>
                      <th className="py-2 pr-3 font-medium">Dispatch Status</th>
                      <th className="py-2 pr-3 font-medium">Receiver Confirmation</th>
                      <th className="py-2 font-medium">Final Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {reviewed.map((p) => (
                      <tr key={`ledger-${p.id}`} className="hover:bg-slate-900/40">
                        <td className="py-2 pr-3 font-mono text-cyan-300">{p.id}</td>
                        <td className="py-2 pr-3 text-slate-200 whitespace-nowrap">
                          {p.sourceFacilityCode} &rarr; {p.destinationFacilityCode}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">
                          <div>{p.medicineName}</div>
                          <div className="font-mono text-[11px] text-slate-400">{p.batchNumber}</div>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono text-slate-100 tabular-nums">
                          {p.transferQuantity} {p.unit}
                        </td>
                        <td className="py-2 pr-3 text-slate-300">{p.reviewedBy ?? 'Pending'}</td>
                        <td
                          className={`py-2 pr-3 font-mono font-semibold whitespace-nowrap ${
                            p.status === 'Delivered'
                              ? 'text-teal-300'
                              : p.status === 'Approved' || p.status === 'In Transit'
                                ? 'text-cyan-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {p.status}
                        </td>
                        <td className="py-2 pr-3 text-[11px] text-slate-300">
                          {p.receivedBy ? (
                            <>
                              <div>{p.receivedBy}</div>
                              <div className="font-mono text-slate-500">
                                {p.receivedAt?.slice(0, 16).replace('T', ' ')}
                              </div>
                            </>
                          ) : p.status === 'Approved' || p.status === 'In Transit' ? (
                            <span className="text-amber-300">Awaiting Physical Receipt</span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2 text-[11px] text-slate-400 max-w-xs">
                          {p.finalOutcome ?? p.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

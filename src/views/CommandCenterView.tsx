import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  AreaChart,
  Area,
} from 'recharts';
import { AlertOctagon, ArrowRight, ShieldCheck, Siren } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';
import type { NavTab } from '../components/LiveDemoBar';
import { IndiaNetworkMap } from '../components/IndiaNetworkMap';
import { RiskIndicator } from '../components/RiskIndicator';

interface CommandCenterViewProps {
  overview: NetworkOverview;
  onNavigate: (tab: NavTab) => void;
  onSelectPrediction: (facilityId: string, medicineId: string) => void;
  onStartLiveDemo: () => void;
  onStartCrisisMission: () => void;
  busy?: boolean;
}

const RISK_COLORS: Record<string, string> = {
  Critical: '#EF4444',
  High: '#F59E0B',
  Moderate: '#22D3EE',
  Healthy: '#14B8A6',
};

export function CommandCenterView({
  overview,
  onNavigate,
  onSelectPrediction,
  onStartLiveDemo,
  onStartCrisisMission,
  busy,
}: CommandCenterViewProps) {
  const { kpis, riskDistribution, recentAlerts, predictions, digitalTwin } = overview;

  const topRiskRankings = [...predictions]
    .filter((p) => p.riskCategory === 'Critical' || p.riskCategory === 'High')
    .sort((a, b) => a.estimatedDaysRemaining - b.estimatedDaysRemaining)
    .slice(0, 7);

  const kpiCards = [
    {
      label: 'Connected Hospitals',
      value: kpis.totalConnectedHospitals.toLocaleString('en-IN'),
      sub: 'Simulated national nodes',
      onClick: () => onNavigate('network'),
    },
    {
      label: 'Total Medicine Inventory',
      value: kpis.totalMedicineInventoryUnits.toLocaleString('en-IN'),
      sub: `${kpis.totalDistinctMedicines} SKUs · ${overview.unitBreakdowns.length} discrete unit types`,
      onClick: () => onNavigate('medicines'),
    },
    {
      label: 'Medicines at Critical Risk',
      value: kpis.medicinesAtCriticalRisk.toLocaleString('en-IN'),
      sub: `${kpis.predictedStockoutEvents} total stockout events`,
      onClick: () => onNavigate('risk-radar'),
    },
    {
      label: 'Expiring Medicine Batches',
      value: kpis.expiringMedicineBatches.toLocaleString('en-IN'),
      sub: 'FEFO rescue window (<45d)',
      onClick: () => onNavigate('expiry-rescue'),
    },
    {
      label: 'Transferable Surplus',
      value: kpis.availableSurplusUnits.toLocaleString('en-IN'),
      sub: 'Packs above safety floor (see unit ledger)',
      onClick: () => onNavigate('redistribution'),
    },
    {
      label: 'Pending Transfer Proposals',
      value: kpis.pendingTransferProposals.toLocaleString('en-IN'),
      sub: `${kpis.approvedTransferProposals} human-approved`,
      onClick: () => onNavigate('redistribution'),
    },
    {
      label: 'Est. Wastage Avoided',
      value:
        kpis.estimatedWastageAvoidedInr >= 100000
          ? `₹${(kpis.estimatedWastageAvoidedInr / 100000).toFixed(2)}L`
          : `₹${kpis.estimatedWastageAvoidedInr.toLocaleString('en-IN')}`,
      sub: `${kpis.estimatedWastageAvoidedUnits.toLocaleString('en-IN')} rescueable packs across SKUs`,
      onClick: () => onNavigate('analytics'),
    },
    {
      label: 'Network Coverage Gain',
      value: `${digitalTwin.afterMetrics.avgCoverageDays}d`,
      sub: `Up from ${digitalTwin.beforeMetrics.avgCoverageDays}d baseline`,
      onClick: () => onNavigate('simulator'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Hero Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            National Predictive Healthcare Supply Command Center · {overview.currentDate} (Simulated Network)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Real-Time Supply Intelligence Overview
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            AUSHADHI NETRA AI does not wait for medicines to run out. It predicts risk, finds hidden supply, and coordinates intelligent action before a shortage becomes a healthcare crisis.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onStartCrisisMission}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-red-400 disabled:opacity-50 whitespace-nowrap"
          >
            <Siren className="h-3.5 w-3.5" />
            START NATIONAL MEDICINE CRISIS
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onStartLiveDemo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
          >
            JUDGE MODE – LIVE CRISIS DEMONSTRATION
          </button>
          <button
            type="button"
            onClick={() => onNavigate('simulator')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B172B] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-200 whitespace-nowrap"
          >
            Crisis Digital Twin <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('redistribution')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
          >
            Review {kpis.pendingTransferProposals} Proposals
          </button>
        </div>
      </div>

      {/* Truth Confidence & Outbreak Status Intelligence Strip */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
        <button
          type="button"
          onClick={() => onNavigate('truth-engine')}
          className="rounded-xl border border-cyan-500/30 bg-[#09182D]/85 p-3.5 text-left hover:border-cyan-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-cyan-300">AI Inventory Truth Engine</span>
            <span className="font-mono font-bold text-teal-300 tabular-nums">
              {overview.truthEngine.overallTruthConfidencePct}% Confidence
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {overview.truthEngine.excludedUnverifiedUnits} unverified/corrupt units excluded across {overview.truthEngine.openAnomaliesCount} flagged anomalies
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('risk-radar')}
          className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-3.5 text-left hover:border-cyan-500/45 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Outbreak Demand Forecaster</span>
            <span
              className={`font-mono font-bold ${
                overview.outbreakState.activeOutbreak === 'none' ? 'text-teal-300' : 'text-amber-300'
              }`}
            >
              {overview.outbreakState.severityMultiplier.toFixed(2)}x
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate">
            {overview.outbreakState.label}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('validation-lab')}
          className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-3.5 text-left hover:border-cyan-500/45 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Impact Validation Lab</span>
            <span className="font-mono font-bold text-cyan-300 tabular-nums">
              {overview.validationLab.methods[2].transferSafetyCompliancePct}% Verified
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            14d sim stockout {overview.validationLab.methods[2].stockoutRatePct}% vs {overview.validationLab.methods[0].stockoutRatePct}% Baseline
          </div>
        </button>
      </div>

      {/* 8 Live KPI Cards (All computed directly from SQLite state) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="group rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 text-left transition-colors hover:border-cyan-500/45 hover:bg-[#0E1E36]"
          >
            <div className="text-xs font-medium text-slate-400 group-hover:text-cyan-300 transition-colors">
              {card.label}
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
              {card.value}
            </div>
            <div className="mt-1 text-xs text-slate-400">{card.sub}</div>
          </button>
        ))}
      </div>

      {/* Unit-Safe Physical Inventory Ledger & Cold Chain Guardian Status */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-slate-100">
                Unit-Safe Physical Inventory Breakdown (Vials, Strips, Pens &amp; Cylinders Never Conflated)
              </h2>
              <p className="text-[11px] text-slate-400">
                Disaggregated physical totals by dosage form + INR inventory valuation across all {overview.unitBreakdowns.length} unit types
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {overview.unitBreakdowns.slice(0, 10).map((u) => (
              <div key={u.unit} className="rounded-lg border border-slate-800/80 bg-[#071020] px-2.5 py-2 text-[11px]">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="font-semibold text-cyan-300 uppercase">{u.unit}</span>
                  <span className="font-mono">{u.skuCount} SKU</span>
                </div>
                <div className="mt-1 font-mono font-semibold text-slate-100 tabular-nums">
                  {u.totalUsableStock.toLocaleString('en-IN')}
                </div>
                <div className="font-mono text-[10px] text-teal-300 tabular-nums">
                  +{u.transferableSurplus.toLocaleString('en-IN')} surplus
                </div>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('proof-network')}
          className="lg:col-span-4 flex flex-col justify-between rounded-xl border border-cyan-500/35 bg-[#09182D]/90 p-4 text-left transition-colors hover:border-cyan-400"
        >
          <div>
            <div className="text-xs font-semibold text-cyan-300">
              Proof-Carrying Medicine Rescue &amp; Cold Chain Guardian
            </div>
            <div className="mt-1.5 text-sm font-bold text-slate-100">
              {overview.proofNetwork.coldChainAlerts.length} Quarantine / Excursion / Unknown Blocks Active
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Every rescue transfer enforces 8 proof checks, DNA batch passports, butterfly cascade stress tests, and an immutable Evidence Vault.
            </p>
          </div>
          <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
            Open Proof-Carrying Network <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </button>
      </div>

      {/* Primary Visual Row: Interactive India Network Map + Critical Notifications & AI Alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              India Hospital Supply &amp; Redistribution Network
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('network')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Expand Full Network &rarr;
            </button>
          </div>
          <IndiaNetworkMap
            facilities={overview.facilities}
            predictions={overview.predictions}
            proposals={overview.proposals}
            routes={overview.routes}
            focusDemoOnly={digitalTwin.liveDemoMode}
            onSelectFacility={() => onNavigate('network')}
            heightClass="h-[360px]"
          />
        </div>

        <div className="lg:col-span-5 flex flex-col rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Critical Shortage &amp; AI Alerts
              </h2>
              <p className="text-xs text-slate-400">
                Actionable risks detected from 90-day consumption telemetry
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai-decision')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Explain All
            </button>
          </div>

          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {recentAlerts.length === 0 ? (
              <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-6 text-center text-xs text-slate-400">
                No active critical shortages detected across monitored facilities.
              </div>
            ) : (
              recentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border border-slate-800/80 bg-[#071020] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      {alert.severity === 'Critical' ? (
                        <AlertOctagon className="h-3.5 w-3.5 text-red-400 shrink-0" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      )}
                      {alert.title}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {alert.timestamp}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-medium text-cyan-300">
                    {alert.facilityName} · {alert.medicineName}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">{alert.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Charts Row: Network Risk Distribution + 14-Day Stockout Projection */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-100">
              Network Inventory Risk Classification
            </h2>
            <p className="text-xs text-slate-400">
              All {predictions.length} monitored facility-medicine pairs
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskDistribution} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="category" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Facility-Medicine Pairs" radius={[4, 4, 0, 0]}>
                  {riskDistribution.map((entry) => (
                    <Cell key={entry.category} fill={RISK_COLORS[entry.category] ?? '#38BDF8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                14-Day Projected Stockout Trajectory (Baseline vs AI Intervention)
              </h2>
              <p className="text-xs text-slate-400">
                Simulated estimates comparing no intervention against combined redistribution &amp; procurement
              </p>
            </div>
            <span className="text-xs text-slate-500">Scenario: {digitalTwin.scenarioTitle}</span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={digitalTwin.timeline} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="noInterventionStockouts"
                  name="No Intervention Stockouts"
                  stroke="#EF4444"
                  fill="#EF4444"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="combinedInterventionStockouts"
                  name="With AI Intervention"
                  stroke="#14B8A6"
                  fill="#14B8A6"
                  fillOpacity={0.22}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Medicine Risk Rankings Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Top Medicine Risk Rankings
            </h2>
            <p className="text-xs text-slate-400">
              Click any row to inspect the full 90-day consumption &amp; Holt&apos;s exponential smoothing forecast
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('risk-radar')}
            className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
          >
            View All Forecasts &rarr;
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Facility</th>
                <th className="py-2.5 pr-4 font-medium">Medicine</th>
                <th className="py-2.5 pr-4 font-medium text-right">On Hand</th>
                <th className="py-2.5 pr-4 font-medium text-right">Daily Demand</th>
                <th className="py-2.5 pr-4 font-medium text-right">Days Left</th>
                <th className="py-2.5 pr-4 font-medium text-right">Shortage Prob</th>
                <th className="py-2.5 pr-4 font-medium">Risk State</th>
                <th className="py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {topRiskRankings.map((item) => (
                <tr
                  key={`${item.facilityId}-${item.medicineId}`}
                  className="hover:bg-slate-900/50 transition-colors"
                >
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{item.facilityName}</td>
                  <td className="py-2.5 pr-4 text-slate-300">{item.medicineName}</td>
                  <td className="py-2.5 pr-4 text-right font-mono text-slate-200 tabular-nums">
                    {item.currentStock} {item.unit}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono text-slate-300 tabular-nums">
                    {item.avgDailyDemand}/d
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono font-semibold text-red-300 tabular-nums">
                    {item.estimatedDaysRemaining}d
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono text-slate-200 tabular-nums">
                    {Math.round(item.shortageProbability * 100)}%
                  </td>
                  <td className="py-2.5 pr-4">
                    <RiskIndicator category={item.riskCategory} />
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPrediction(item.facilityId, item.medicineId);
                        onNavigate('risk-radar');
                      }}
                      className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
                    >
                      Inspect Forecast
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { NetworkOverview } from '../../shared/types';

interface ImpactAnalyticsViewProps {
  overview: NetworkOverview;
}

export function ImpactAnalyticsView({ overview }: ImpactAnalyticsViewProps) {
  const { impactAnalytics } = overview;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-medium text-cyan-400">
          {impactAnalytics.simulatedNotice}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
          Simulated Network Impact Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Quantifies simulated operational gains from predictive shortage detection, FEFO expiry rescue, and pooled procurement across {overview.kpis.totalConnectedHospitals} facilities.
        </p>
      </div>

      {/* 6 Simulated Impact KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Potential Stockout Events Prevented</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-teal-300 tabular-nums">
            {impactAnalytics.potentialStockoutsPrevented} events
          </div>
          <div className="mt-1 text-xs text-slate-400">Simulated shortages bridged prior to depletion</div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Medicine Wastage Potentially Avoided</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            ₹{impactAnalytics.medicineWastageAvoidedInr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {impactAnalytics.medicineWastageAvoidedUnits} near-expiry units rescued via FEFO
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Over-Purchasing Expenditure Avoided</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-teal-300 tabular-nums">
            ₹{impactAnalytics.overPurchasingAvoidedInr.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Net 30d procurement estimate: ₹{(impactAnalytics.procurementExpenditureEstimateInr / 100000).toFixed(2)}L
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Safety-Validated Transfer Efficiency</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {impactAnalytics.transferEfficiencyPct}%
          </div>
          <div className="mt-1 text-xs text-slate-400">Proposals passing all 5 cold-chain &amp; safety checks</div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Critical Facilities Protected</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            {impactAnalytics.criticalFacilitiesProtected} / {overview.kpis.totalConnectedHospitals}
          </div>
          <div className="mt-1 text-xs text-slate-400">Hospitals receiving priority fairness-weighted stock</div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Est. Decision Time Saved</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {impactAnalytics.estimatedDecisionTimeSavedHours} hrs
          </div>
          <div className="mt-1 text-xs text-slate-400">Compared to manual spreadsheet phone reconciliation</div>
        </div>
      </div>

      {/* Charts: Baseline vs Intervention + Wastage Rescue by Category */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Baseline vs AI-Coordinated Intervention (Simulated)
          </h2>
          <p className="mb-3 text-xs text-slate-400">
            Direct comparison of critical shortages, waste units, and procurement outlay
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={impactAnalytics.baselineVsIntervention} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="metric" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="baseline" name="Baseline (Unassisted)" fill="#64748B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="withIntervention" name="With Aushadhi Netra AI" fill="#14B8A6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Expiry Wastage Exposure vs Rescued Units by Category
          </h2>
          <p className="mb-3 text-xs text-slate-400">
            FEFO redistribution impact across therapeutic classes
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={impactAnalytics.wastageBreakdown} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="category" stroke="#94A3B8" fontSize={10} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="atRiskUnits" name="At-Risk Expiry Units" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rescuedUnits" name="Units Rescued via FEFO" fill="#22D3EE" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#071020] p-4 text-xs text-slate-400">
        <strong className="text-slate-200">Methodological Note: </strong>
        All impact numbers above are derived deterministically from simulated facility stock, consumption trajectories, and transport routes in the local SQLite database. They represent projected operational and financial efficiencies and do not claim clinical patient outcomes without prospective hospital validation.
      </div>
    </div>
  );
}

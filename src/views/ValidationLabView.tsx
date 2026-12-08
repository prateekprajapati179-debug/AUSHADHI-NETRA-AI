import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FlaskConical, ShieldCheck } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';

interface ValidationLabViewProps {
  overview: NetworkOverview;
}

export function ValidationLabView({ overview }: ValidationLabViewProps) {
  const { validationLab } = overview;

  const chartData = [
    {
      metric: 'Stockout Rate %',
      Traditional: validationLab.methods[0].stockoutRatePct,
      Threshold: validationLab.methods[1].stockoutRatePct,
      AushadhiAI: validationLab.methods[2].stockoutRatePct,
    },
    {
      metric: 'Expiry Waste %',
      Traditional: validationLab.methods[0].expiryWastePct,
      Threshold: validationLab.methods[1].expiryWastePct,
      AushadhiAI: validationLab.methods[2].expiryWastePct,
    },
    {
      metric: 'Unsolved Deficit %',
      Traditional: validationLab.methods[0].unmetDemandPct,
      Threshold: validationLab.methods[1].unmetDemandPct,
      AushadhiAI: validationLab.methods[2].unmetDemandPct,
    },
    {
      metric: 'Rural Coverage %',
      Traditional: validationLab.methods[0].ruralEquityCoveragePct,
      Threshold: validationLab.methods[1].ruralEquityCoveragePct,
      AushadhiAI: validationLab.methods[2].ruralEquityCoveragePct,
    },
  ];

  const accuracyData = validationLab.methods.map((m) => ({
    name: m.methodName.replace('Traditional Inventory Management', 'Traditional ERP').replace('Basic Threshold Alerts', 'Threshold Alerts').replace('AUSHADHI NETRA AI (Predictive + Proof-Carrying)', 'AUSHADHI AI'),
    MAE: m.forecastMae,
    RMSE: m.forecastRmse,
    SafetyRate: m.transferSafetyCompliancePct,
  }));

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-medium text-cyan-400">
          Reproducible Simulation Validation · Walk-Forward Empirical Backtest + Policy Counterfactuals
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
          Impact Validation Lab (3-Policy Benchmark)
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Compares Traditional Periodic ERP, Static Threshold Alerts, and AUSHADHI NETRA AI identically on the active {overview.facilities.length}-facility &times; {overview.medicines.length}-medicine simulated network.
        </p>
      </div>

      {/* Key Delta Callouts */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <div className="rounded-xl border border-cyan-500/35 bg-[#0B172B]/90 p-4">
          <div className="text-xs text-slate-400">AI Stockout Reduction vs Traditional</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-300 tabular-nums">
            -
            {Math.max(
              0,
              Number(
                (
                  validationLab.methods[0].stockoutRatePct -
                  validationLab.methods[2].stockoutRatePct
                ).toFixed(1)
              )
            )}
            %
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Down from {validationLab.methods[0].stockoutRatePct}% to{' '}
            {validationLab.methods[2].stockoutRatePct}%
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Forecast MAE Gain (Holt-Winters/GBDT vs MA)</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {validationLab.methods[2].forecastMae} vs {validationLab.methods[0].forecastMae}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            14-day walk-forward holdout mean absolute error
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Safety Gate &amp; Rural Equity Compliance</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-300 tabular-nums">
            {validationLab.methods[2].transferSafetyCompliancePct}% ·{' '}
            {validationLab.methods[2].ruralEquityCoveragePct}%
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Proof-checked dispatches &amp; rural PHC/CHC priority coverage
          </div>
        </div>
      </div>

      {/* 8-Metric Comparison Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <FlaskConical className="h-4 w-4 text-cyan-300" />
          8-Metric Reproducible Comparison Table
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Policy / Method</th>
                <th className="py-2.5 pr-3 font-medium text-right">MAE</th>
                <th className="py-2.5 pr-3 font-medium text-right">RMSE</th>
                <th className="py-2.5 pr-3 font-medium text-right">Stockout Rate</th>
                <th className="py-2.5 pr-3 font-medium text-right">Expiry Waste</th>
                <th className="py-2.5 pr-3 font-medium text-right">Unmet Demand</th>
                <th className="py-2.5 pr-3 font-medium text-right">Avg Response</th>
                <th className="py-2.5 pr-3 font-medium text-right">Rural Coverage</th>
                <th className="py-2.5 font-medium text-right">Safety Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {validationLab.methods.map((m) => (
                <tr
                  key={m.methodId}
                  className={
                    m.methodId === 'aushadhi_netra_ai'
                      ? 'bg-cyan-500/10 hover:bg-cyan-500/15'
                      : 'hover:bg-slate-900/40'
                  }
                >
                  <td className="py-2.5 pr-3 font-semibold text-slate-100">
                    <div>{m.methodName}</div>
                    <div className="text-[11px] font-normal text-slate-400">{m.notes}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                    {m.forecastMae}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                    {m.forecastRmse}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-amber-300 tabular-nums">
                    {m.stockoutRatePct}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                    {m.expiryWastePct}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                    {m.unmetDemandPct}%
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                    {m.avgResponseHours}h
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-teal-300 tabular-nums">
                    {m.ruralEquityCoveragePct}%
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-cyan-300 tabular-nums">
                    {m.transferSafetyCompliancePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Comparative Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            Operational Outcome Comparison (%)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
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
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Traditional" name="Traditional ERP" fill="#64748B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Threshold" name="Threshold Alerts" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="AushadhiAI" name="AUSHADHI NETRA AI" fill="#14B8A6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            Walk-Forward Forecast Error (Lower MAE/RMSE = Better)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={accuracyData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="MAE" name="14d Walk-Forward MAE" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RMSE" name="14d Walk-Forward RMSE" fill="#38BDF8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Scientific Assumptions & Limitations */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-cyan-300">
          <ShieldCheck className="h-4 w-4" />
          Methodology, Reproducibility Seed &amp; Scientific Limitations
        </div>
        <p className="text-slate-400">Reproducibility Tag: <span className="font-mono text-slate-200">{validationLab.reproducibilitySeed}</span></p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 pt-1">
          <div>
            <div className="font-semibold text-slate-200 mb-1">Assumptions</div>
            <ul className="list-disc pl-4 space-y-1 text-slate-400">
              {validationLab.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="font-semibold text-slate-200 mb-1">Known Limitations</div>
            <ul className="list-disc pl-4 space-y-1 text-slate-400">
              {validationLab.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

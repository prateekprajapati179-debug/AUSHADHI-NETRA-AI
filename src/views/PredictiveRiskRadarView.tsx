import { useEffect, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Biohazard, Cpu } from 'lucide-react';
import type { NetworkOverview, OutbreakType, RiskCategory } from '../../shared/types';
import { RiskIndicator } from '../components/RiskIndicator';

interface PredictiveRiskRadarViewProps {
  overview: NetworkOverview;
  initialFacilityId?: string;
  initialMedicineId?: string;
  onSimulateOutbreak?: (outbreakType: OutbreakType, multiplier?: number) => Promise<void>;
  busy?: boolean;
}

export function PredictiveRiskRadarView({
  overview,
  initialFacilityId,
  initialMedicineId,
  onSimulateOutbreak,
  busy,
}: PredictiveRiskRadarViewProps) {
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskCategory>('ALL');
  const [selectedPair, setSelectedPair] = useState<{ facilityId: string; medicineId: string }>({
    facilityId: initialFacilityId ?? 'FAC-A',
    medicineId: initialMedicineId ?? 'MED-X',
  });

  useEffect(() => {
    if (initialFacilityId || initialMedicineId) {
      setSelectedPair((prev) => ({
        facilityId: initialFacilityId ?? prev.facilityId,
        medicineId: initialMedicineId ?? prev.medicineId,
      }));
    }
  }, [initialFacilityId, initialMedicineId]);

  const sortedPredictions = [...overview.predictions]
    .filter((p) => (riskFilter === 'ALL' ? true : p.riskCategory === riskFilter))
    .sort((a, b) => a.estimatedDaysRemaining - b.estimatedDaysRemaining);

  const active =
    overview.predictions.find(
      (p) => p.facilityId === selectedPair.facilityId && p.medicineId === selectedPair.medicineId
    ) ?? sortedPredictions[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Holt&apos;s Double Exponential Smoothing &amp; Lead-Time Normal CDF Probability
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Predictive Risk Radar — Shortage Early Warning System
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Empirical 90-day consumption forecasting with transparent safety stock formulas, lead-time probability derivations, and projected depletion trajectories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B172B] p-1">
          {(['ALL', 'Critical', 'High', 'Moderate', 'Healthy'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setRiskFilter(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                riskFilter === tab
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab === 'ALL' ? 'All Pairs' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Outbreak Demand Forecaster Controls */}
      {onSimulateOutbreak && (
        <div className="rounded-xl border border-cyan-500/30 bg-[#09182D]/90 p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-cyan-300">
              <Biohazard className="h-4 w-4" />
              Outbreak Demand Forecaster ({overview.outbreakState.label} · {overview.outbreakState.severityMultiplier.toFixed(2)}x)
            </div>
            <span className="text-[11px] text-amber-300">
              {overview.outbreakState.nonDiagnosticDisclaimer}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'dengue', label: 'Dengue Surge (1.85x)' },
                { id: 'malaria', label: 'Malaria Spike (1.75x)' },
                { id: 'seasonal_respiratory', label: 'Seasonal Respiratory (1.95x)' },
                { id: 'custom_spike', label: 'Custom Multi-Drug Surge (2.10x)' },
                { id: 'none', label: 'Clear Outbreak Mode' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                disabled={busy}
                onClick={() => void onSimulateOutbreak(btn.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  overview.outbreakState.activeOutbreak === btn.id
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 font-semibold'
                    : 'border-slate-700 bg-[#071020] text-slate-300 hover:border-cyan-500/50'
                }`}
              >
                {btn.label}
              </button>
            ))}
            {overview.outbreakState.activeOutbreak !== 'none' && (
              <span className="ml-auto font-mono text-[11px] text-amber-300 tabular-nums">
                +{overview.outbreakState.forecastedExtraUnits7d} extra 7d units across{' '}
                {overview.outbreakState.affectedFacilityCount} facilities
              </span>
            )}
          </div>
        </div>
      )}

      {/* Quick Facility + Medicine Selector */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-3.5">
        <label className="block text-xs">
          <span className="text-slate-400">Inspect Facility</span>
          <select
            value={selectedPair.facilityId}
            onChange={(e) => setSelectedPair((prev) => ({ ...prev, facilityId: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          >
            {overview.facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.code})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs">
          <span className="text-slate-400">Inspect Essential Medicine</span>
          <select
            value={selectedPair.medicineId}
            onChange={(e) => setSelectedPair((prev) => ({ ...prev, medicineId: e.target.value }))}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#060D1A] px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
          >
            {overview.medicines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.code})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Selected Pair Deep Forecast Panel */}
      {active && (
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/90 p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-cyan-400">{active.facilityName}</span>
                <RiskIndicator category={active.riskCategory} />
              </div>
              <h2 className="mt-1 text-xl font-bold text-slate-50">{active.medicineName}</h2>
              <p className="mt-1 text-xs text-slate-400">
                Forecast Method: {active.forecastMethod}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
              <div>
                <div className="text-slate-400">On-Hand Stock</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-slate-100 tabular-nums">
                  {active.currentStock} {active.unit}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Avg Daily Demand</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-cyan-300 tabular-nums">
                  {active.avgDailyDemand}/day
                </div>
              </div>
              <div>
                <div className="text-slate-400">Days Remaining</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-red-400 tabular-nums">
                  {active.estimatedDaysRemaining}d
                </div>
              </div>
              <div>
                <div className="text-slate-400">Reorder Point</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-slate-100 tabular-nums">
                  {active.reorderPoint} {active.unit}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Safety Stock</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-teal-300 tabular-nums">
                  {active.safetyStock} {active.unit}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Lead-Time Risk</div>
                <div className="mt-0.5 font-mono text-base font-semibold text-amber-300 tabular-nums">
                  {(active.shortageProbability * 100).toFixed(1)}%
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Historical + Future Demand Chart */}
            <div className="lg:col-span-7">
              <h3 className="mb-2 text-xs font-semibold text-slate-200">
                Historical Daily Consumption &amp; 21-Day Demand Forecast ({active.unit}/day)
              </h3>
              <div className="h-64 w-full rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={active.timeSeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                    <XAxis dataKey="date" stroke="#64748B" fontSize={10} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis stroke="#64748B" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070F1E',
                        borderColor: '#1E293B',
                        color: '#F1F5F9',
                        fontSize: '12px',
                      }}
                    />
                    <ReferenceLine x={overview.currentDate} stroke="#38BDF8" strokeDasharray="3 3" />
                    <Area
                      type="monotone"
                      dataKey="upperBound"
                      name="95% Upper Bound"
                      stroke="none"
                      fill="#22D3EE"
                      fillOpacity={0.1}
                    />
                    <Line
                      type="monotone"
                      dataKey="historicalUnits"
                      name="Historical Consumption"
                      stroke="#94A3B8"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecastUnits"
                      name="Forecasted Demand"
                      stroke="#22D3EE"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Projected Stock Depletion & Transparent Formula Breakdown */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="mb-2 text-xs font-semibold text-slate-200">
                  Projected Inventory Depletion Trajectory
                </h3>
                <div className="h-40 w-full rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={active.timeSeries.filter((p) => p.dayOffset > 0)}
                      margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="date" stroke="#64748B" fontSize={10} tickFormatter={(v) => String(v).slice(5)} />
                      <YAxis stroke="#64748B" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#070F1E',
                          borderColor: '#1E293B',
                          color: '#F1F5F9',
                          fontSize: '12px',
                        }}
                      />
                      <ReferenceLine y={active.safetyStock} stroke="#14B8A6" strokeDasharray="4 4" />
                      <Area
                        type="monotone"
                        dataKey="projectedStock"
                        name="Projected Stock"
                        stroke="#F59E0B"
                        fill="#F59E0B"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-cyan-300">Transparent Alert Rationale</span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      active.demandAnomaly.severity === 'Spike'
                        ? 'text-red-400'
                        : active.demandAnomaly.severity === 'Elevated'
                          ? 'text-amber-300'
                          : 'text-teal-300'
                    }`}
                  >
                    Demand Anomaly: {active.demandAnomaly.severity} (z={active.demandAnomaly.zScore})
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">{active.riskExplanation}</p>
                <p className="text-[11px] text-slate-400">{active.demandAnomaly.reason}</p>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  <div>
                    Expected Stockout:{' '}
                    <span className="font-mono text-slate-200">
                      {active.expectedStockoutDate ?? '>30 days'}
                    </span>
                  </div>
                  <div>
                    7-Day Forecast Total:{' '}
                    <span className="font-mono text-cyan-300">
                      {active.forecast7DayTotal} {active.unit}
                    </span>
                  </div>
                  <div>
                    Lead-Time Demand:{' '}
                    <span className="font-mono text-slate-200">{active.calculationBreakdown.leadTimeDemand}</span>
                  </div>
                  <div>
                    Normal Z-Score:{' '}
                    <span className="font-mono text-amber-300">{active.calculationBreakdown.zScore}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 7-Day Daily Forecast Strip + Supplier Delay Sensitivity Impact */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-lg border border-slate-800/80 bg-[#071020] p-3.5 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">
                  7-Day Demand Forecast Breakdown ({active.forecast7DayTotal} {active.unit} total)
                </span>
                <span className="text-[11px] text-slate-400">Daily point forecast ±95% interval</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
                {active.forecast7DayDaily.map((d) => (
                  <div
                    key={d.date}
                    className="rounded-md border border-slate-800/80 bg-[#060D1A] px-2 py-2 text-center"
                  >
                    <div className="text-[10px] text-slate-400">{d.dayLabel}</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-cyan-300 tabular-nums">
                      {d.units}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {d.lowerBound}–{d.upperBound}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-lg border border-slate-800/80 bg-[#071020] p-3.5 text-xs space-y-2">
              <div className="font-semibold text-amber-300">
                Supplier Delay Impact Analysis (+5d Sensitivity)
              </div>
              <p className="text-slate-300 leading-relaxed">{active.supplierDelayImpact.note}</p>
              <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-2 text-[11px]">
                <div>
                  <div className="text-slate-400">Lead Time Shift</div>
                  <div className="font-mono text-slate-100 tabular-nums">
                    {active.supplierDelayImpact.baseLeadTimeDays}d &rarr; {active.supplierDelayImpact.stressedLeadTimeDays}d
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Added Exposure</div>
                  <div className="font-mono text-amber-300 tabular-nums">
                    +{active.supplierDelayImpact.addedDeficitUnits} {active.unit}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Risk Shift</div>
                  <div className="font-mono text-red-400 tabular-nums">
                    {(active.supplierDelayImpact.baseProbability * 100).toFixed(0)}% &rarr;{' '}
                    {(active.supplierDelayImpact.stressedProbability * 100).toFixed(0)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Trust, Data Quality, Forecast Backtest Metrics, Formulas & Limitations */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 rounded-lg border border-slate-800/80 bg-[#071020] p-3.5 text-xs">
            <div>
              <div className="font-semibold text-teal-300 mb-1">Mathematical Derivations</div>
              <div className="space-y-1 font-mono text-[11px] text-slate-300">
                <div>Safety Stock = {active.calculationBreakdown.safetyStockFormula}</div>
                <div>Reorder Point = {active.calculationBreakdown.reorderPointFormula}</div>
                <div>
                  P(Stockout) = Φ(({active.calculationBreakdown.leadTimeDemand} - {active.calculationBreakdown.availableWithinLead}) / {active.calculationBreakdown.leadTimeStdDev}) ={' '}
                  {(active.shortageProbability * 100).toFixed(1)}%
                </div>
                <div className="pt-1 font-sans text-slate-400">Source: {active.dataSource}</div>
              </div>
            </div>

            <div>
              <div className="font-semibold text-cyan-300 mb-1">
                Trust · Backtest &amp; Data Quality ({active.dataQuality.status})
              </div>
              <div className="space-y-1 text-[11px] text-slate-300">
                <div className="font-mono tabular-nums">
                  14d Walk-Forward MAE: {active.forecastEvaluation.mae} {active.unit}/d · RMSE:{' '}
                  {active.forecastEvaluation.rmse} · MAPE: {active.forecastEvaluation.mapePct}%
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  Telemetry: {active.dataQuality.observationDays}/90d ({active.dataQuality.completenessPct}%) ·{' '}
                  {active.dataQuality.outlierDays} anomaly days
                </div>
                {active.dataQuality.missingDataWarning && (
                  <div className="text-amber-300">Warning: {active.dataQuality.missingDataWarning}</div>
                )}
              </div>
            </div>

            <div>
              <div className="font-semibold text-slate-200 mb-1">Assumptions &amp; Limitations</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-400">
                {active.assumptions.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
                {active.limitations.map((l, idx) => (
                  <li key={`lim-${idx}`} className="text-slate-500">
                    Limitation: {l}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Multi-Model ML Comparison (Holt-Winters vs GBDT vs MA Baseline) & Feature Importance */}
          {active.mlModelComparison && (
            <div className="rounded-lg border border-cyan-500/25 bg-[#071020] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2 font-semibold text-cyan-300">
                  <Cpu className="h-4 w-4" />
                  Multi-Model ML Demand Engine Comparison ({active.mlModelComparison.selectedModel} Selected)
                </div>
                <span className="font-mono text-[11px] text-teal-300">
                  {active.mlModelComparison.confidenceLabel}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7 overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-1.5 pr-3 font-medium">Forecasting Model</th>
                        <th className="py-1.5 pr-3 font-medium text-right">Daily Est.</th>
                        <th className="py-1.5 pr-3 font-medium text-right">7d Total</th>
                        <th className="py-1.5 pr-3 font-medium text-right">14d MAE</th>
                        <th className="py-1.5 pr-3 font-medium text-right">14d RMSE</th>
                        <th className="py-1.5 font-medium text-right">Accuracy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {active.mlModelComparison.models.map((m) => (
                        <tr key={m.modelId} className={m.isSelected ? 'bg-cyan-500/10' : ''}>
                          <td className="py-1.5 pr-3">
                            <div className="font-semibold text-slate-100">
                              {m.modelName} {m.isSelected ? '(Active)' : ''}
                            </div>
                            <div className="text-[10px] text-slate-400">{m.rationale}</div>
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                            {m.dailyForecast}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-cyan-300 tabular-nums">
                            {m.forecast7DayTotal}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                            {m.backtestMae}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                            {m.backtestRmse}
                          </td>
                          <td className="py-1.5 text-right font-mono font-semibold text-teal-300 tabular-nums">
                            {m.empiricalConfidencePct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="lg:col-span-5 space-y-2">
                  <div className="font-semibold text-slate-200 text-[11px]">
                    GBDT Top Lag &amp; Covariate Feature Contributions
                  </div>
                  {active.mlModelComparison.featureContributions.map((fc) => (
                    <div key={fc.featureName} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-300">{fc.featureName}</span>
                        <span className="font-mono text-cyan-300 tabular-nums">
                          {fc.contributionPct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded bg-slate-800">
                        <div
                          className="h-1.5 rounded bg-cyan-400"
                          style={{ width: `${Math.min(100, fc.contributionPct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 12-Item Explainable AI Recommendation Card */}
          {active.explainability12 && (
            <div className="rounded-lg border border-teal-500/35 bg-[#061121] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <span className="font-semibold text-teal-300">
                  12-Item Explainable AI Recommendation Card
                </span>
                <span className="font-mono text-[11px] text-amber-300">
                  Stockout Prob {active.explainability12.shortageProbabilityPct}% · Empirical Conf{' '}
                  {active.explainability12.empiricalConfidencePct}%
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <div className="text-slate-400">1. Problem Detected</div>
                  <div className="text-slate-100 font-medium">{active.explainability12.problemDetected}</div>
                </div>
                <div>
                  <div className="text-slate-400">2. Hospital Affected &amp; 3. Medicine</div>
                  <div className="text-slate-100 font-medium">
                    {active.explainability12.hospitalAffected} · {active.explainability12.medicineName}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">4. Current Stock &amp; 5. Daily Burn</div>
                  <div className="font-mono text-cyan-300">
                    {active.explainability12.currentStockLabel} · {active.explainability12.dailyConsumptionLabel}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">6. Predicted Stockout Date</div>
                  <div className="font-mono text-red-400 font-semibold">
                    {active.explainability12.predictedStockoutDate}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-400">9. Primary Reasons Detected</div>
                  <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                    {active.explainability12.reasonsDetected.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div className="md:col-span-2">
                  <div className="text-slate-400">10. Alternatives Evaluated &amp; 11. Expected Benefits</div>
                  <div className="text-teal-300">{active.explainability12.expectedBenefits}</div>
                  <ul className="list-disc pl-4 text-slate-400 mt-1 space-y-0.5">
                    {active.explainability12.alternativesEvaluated.map((al, i) => (
                      <li key={i}>{al}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="text-slate-400">12. Risks &amp; Assumptions</div>
                  <div className="text-slate-400">{active.explainability12.risksAndAssumptions}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Forecast Matrix Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-100">
          Monitored Facility-Medicine Risk Matrix ({sortedPredictions.length} pairs)
        </h2>
        {sortedPredictions.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-8 text-center text-xs text-slate-400">
            <div>No facility-medicine pairs currently fall into the &ldquo;{riskFilter}&rdquo; risk state.</div>
            <button
              type="button"
              onClick={() => setRiskFilter('ALL')}
              className="mt-3 rounded-lg bg-cyan-500 px-3.5 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Show All Pairs
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="sticky top-0 bg-[#0B172B]">
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Facility</th>
                  <th className="py-2.5 pr-3 font-medium">Medicine</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Stock</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Daily Burn</th>
                  <th className="py-2.5 pr-3 font-medium text-right">7d Forecast</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Anomaly</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Reorder Pt</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Days Left</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Prob</th>
                  <th className="py-2.5 font-medium">Risk State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {sortedPredictions.slice(0, 60).map((p) => {
                  const isSelected =
                    active?.facilityId === p.facilityId && active?.medicineId === p.medicineId;
                  return (
                    <tr
                      key={`${p.facilityId}-${p.medicineId}`}
                      onClick={() => setSelectedPair({ facilityId: p.facilityId, medicineId: p.medicineId })}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedPair({ facilityId: p.facilityId, medicineId: p.medicineId });
                        }
                      }}
                      className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        isSelected ? 'bg-cyan-500/12' : 'hover:bg-slate-900/50'
                      }`}
                    >
                      <td className="py-2 pr-3 font-medium text-slate-200">{p.facilityCode}</td>
                      <td className="py-2 pr-3 text-slate-300">{p.medicineName}</td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-100 tabular-nums">
                        {p.currentStock}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {p.avgDailyDemand}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-cyan-300 tabular-nums">
                        {p.forecast7DayTotal}
                      </td>
                      <td
                        className={`py-2 pr-3 text-right font-mono tabular-nums ${
                          p.demandAnomaly.severity === 'Spike'
                            ? 'text-red-400 font-semibold'
                            : p.demandAnomaly.severity === 'Elevated'
                              ? 'text-amber-300'
                              : 'text-slate-400'
                        }`}
                      >
                        {p.demandAnomaly.severity}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-400 tabular-nums">
                        {p.reorderPoint}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono font-semibold text-slate-100 tabular-nums">
                        {p.estimatedDaysRemaining}d
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {(p.shortageProbability * 100).toFixed(1)}%
                      </td>
                      <td className="py-2">
                        <RiskIndicator category={p.riskCategory} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

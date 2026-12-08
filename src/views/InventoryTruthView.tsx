import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldAlert } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';

interface InventoryTruthViewProps {
  overview: NetworkOverview;
  onReconcilePhysicalCount: (params: {
    facilityId: string;
    medicineId: string;
    physicalQty: number;
    notes?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  busy: boolean;
}

export function InventoryTruthView({
  overview,
  onReconcilePhysicalCount,
  busy,
}: InventoryTruthViewProps) {
  const { truthEngine, facilities, medicines } = overview;

  const firstDiscrepancy = truthEngine.anomalies.find(
    (a) => a.anomalyType === 'PHYSICAL_DIGITAL_DISCREPANCY'
  );
  const [facilityId, setFacilityId] = useState<string>(
    firstDiscrepancy?.facilityId ?? 'FAC-J'
  );
  const [medicineId, setMedicineId] = useState<string>(
    firstDiscrepancy?.medicineId ?? 'MED-04'
  );
  const [physicalQty, setPhysicalQty] = useState<number>(
    firstDiscrepancy?.verifiedPhysicalQty ?? 68
  );
  const [notes, setNotes] = useState<string>('Physical cycle-count audited by QA team');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await onReconcilePhysicalCount({
      facilityId,
      medicineId,
      physicalQty,
      notes,
    });
    setFeedback(res);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-medium text-cyan-400">
          Module A · Anti-Corrupt Telemetry, Duplicate Lot Guard &amp; Physical Cycle-Count Verification
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
          AI Inventory Truth Engine
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {truthEngine.auditPolicyNote}
        </p>
      </div>

      {/* Top Truth KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-6">
        <div className="rounded-xl border border-cyan-500/35 bg-[#0B172B]/90 p-4">
          <div className="text-xs text-slate-400">Truth Confidence</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {truthEngine.overallTruthConfidencePct}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Network reliability</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Data Quality Score</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-300 tabular-nums">
            {truthEngine.dataQualityScorePct}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            {truthEngine.verifiedCleanBatches}/{truthEngine.totalBatchesScanned} clean lots
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Excluded Lots</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-300 tabular-nums">
            {truthEngine.quarantinedOrExcludedBatches}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Blocked from transfers</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Excluded Units</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-red-400 tabular-nums">
            {truthEngine.excludedUnverifiedUnits}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Not counted as usable</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Open Anomalies</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-100 tabular-nums">
            {truthEngine.openAnomaliesCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Flagged for QA review</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
          <div className="text-xs text-slate-400">Cycle Reconciled</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-300 tabular-nums">
            {truthEngine.reconciledCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">Verified counts logged</div>
        </div>
      </div>

      {/* Physical Cycle-Count Reconciliation Control (ADMIN / QA_OFFICER) */}
      <div className="rounded-xl border border-cyan-500/30 bg-[#09182D]/90 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
          <ClipboardCheck className="h-4 w-4" />
          Physical vs Digital Cycle-Count Reconciliation (QA Officer / Admin)
        </div>
        <form onSubmit={handleReconcile} className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end text-xs">
          <label className="sm:col-span-3 space-y-1">
            <span className="text-slate-400">Facility</span>
            <select
              value={facilityId}
              onChange={(e) => setFacilityId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} · {f.name}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-3 space-y-1">
            <span className="text-slate-400">Medicine</span>
            <select
              value={medicineId}
              onChange={(e) => setMedicineId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.unit})
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2 space-y-1">
            <span className="text-slate-400">Verified Physical Qty</span>
            <input
              type="number"
              min={0}
              value={physicalQty}
              onChange={(e) => setPhysicalQty(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 font-mono text-xs text-cyan-300 tabular-nums focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <label className="sm:col-span-2 space-y-1">
            <span className="text-slate-400">Audit Note</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-teal-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
            >
              Reconcile Physical Count
            </button>
          </div>
        </form>
        {feedback && (
          <div className={`text-xs ${feedback.ok ? 'text-teal-300' : 'text-red-400'}`}>
            {feedback.message}
          </div>
        )}
      </div>

      {/* Flagged Inventory Anomalies Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Detected Inventory Anomalies &amp; Excluded Unverified Lots ({truthEngine.anomalies.length})
          </h2>
          <p className="text-xs text-slate-400">
            Automatic enforcement prevents phantom, duplicate, negative, expired, damaged, or excursion-compromised lots from entering forecasts or rescue optimizations.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-medium">Severity &amp; Rule</th>
                <th className="py-2 pr-3 font-medium">Facility</th>
                <th className="py-2 pr-3 font-medium">Medicine / Batch</th>
                <th className="py-2 pr-3 font-medium text-right">Digital Qty</th>
                <th className="py-2 pr-3 font-medium text-right">Verified Physical</th>
                <th className="py-2 pr-3 font-medium text-right">Excluded Units</th>
                <th className="py-2 font-medium">Audit Finding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {truthEngine.anomalies.map((a) => (
                <tr key={a.id} className="hover:bg-slate-900/40">
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {a.severity === 'Critical' ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-red-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                      )}
                      <span
                        className={
                          a.severity === 'Critical'
                            ? 'text-red-400'
                            : a.severity === 'High'
                              ? 'text-amber-300'
                              : 'text-cyan-300'
                        }
                      >
                        {a.severity} · {a.anomalyType}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-200 whitespace-nowrap">
                    {a.facilityCode} · {a.facilityName}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    <div>{a.medicineName}</div>
                    <div className="font-mono text-[11px] text-slate-400">{a.batchNumber}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                    {a.digitalQty}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-teal-300 tabular-nums">
                    {a.verifiedPhysicalQty}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-semibold text-red-400 tabular-nums">
                    {a.excludedUnits}
                  </td>
                  <td className="py-2.5 text-slate-400 max-w-sm">{a.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Facility-by-Facility Truth Scorecard */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
        <h2 className="text-sm font-semibold text-slate-100">
          Facility Truth Confidence &amp; Data Quality Scorecard ({truthEngine.facilityScores.length} Facilities)
        </h2>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {truthEngine.facilityScores.map((fs) => (
            <div
              key={fs.facilityId}
              className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">
                  {fs.facilityCode} · {fs.facilityName}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-cyan-300 tabular-nums">
                  <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                  {fs.truthConfidencePct}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>Usable: {fs.verifiedUnits}</span>
                <span>Excluded: {fs.excludedUnits}</span>
                <span>Anomalies: {fs.anomalyCount}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

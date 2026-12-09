import { useState } from 'react';
import { CheckCircle2, QrCode, Search, ShieldAlert } from 'lucide-react';
import type { NetworkOverview, QrScanVerificationResult } from '../../shared/types';
import { scanPassportQrApi } from '../api';
import { RiskIndicator } from '../components/RiskIndicator';
import { BatchQrCode } from '../components/BatchQrCode';

interface MedicineIntelligenceViewProps {
  overview: NetworkOverview;
  onQuarantineOrReleaseBatch: (
    batchId: string,
    action: 'Quarantine' | 'ReleaseQA',
    reason: string
  ) => Promise<{ ok: boolean; message: string }>;
  busy: boolean;
}

export function MedicineIntelligenceView({
  overview,
  onQuarantineOrReleaseBatch,
  busy,
}: MedicineIntelligenceViewProps) {
  const [search, setSearch] = useState('');
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('MED-X');
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [qaReason, setQaReason] = useState('Operator cold-chain & package verification check');
  const [qaFeedback, setQaFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [qrScanInput, setQrScanInput] = useState('');
  const [qrScanResult, setQrScanResult] = useState<QrScanVerificationResult | null>(null);
  const [qrScanError, setQrScanError] = useState<string | null>(null);
  const [scanningQr, setScanningQr] = useState(false);

  const runQrScan = async (payloadToScan: string) => {
    if (!payloadToScan.trim()) {
      setQrScanError('Enter or select an ANAI-QR passport payload or batch number before verifying.');
      return;
    }
    setScanningQr(true);
    setQrScanError(null);
    try {
      const res = await scanPassportQrApi(payloadToScan.trim());
      setQrScanResult(res);
    } catch (err: any) {
      setQrScanResult(null);
      setQrScanError(err?.message || 'Unable to verify QR passport signature.');
    } finally {
      setScanningQr(false);
    }
  };

  const filteredMeds = overview.medicines.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.category.toLowerCase().includes(search.toLowerCase()) ||
      m.code.toLowerCase().includes(search.toLowerCase())
  );

  const selectedMed =
    overview.medicines.find((m) => m.id === selectedMedicineId) ?? overview.medicines[0];

  const medPredictions = overview.predictions
    .filter((p) => p.medicineId === selectedMed?.id)
    .sort((a, b) => a.estimatedDaysRemaining - b.estimatedDaysRemaining);

  const medBatches = overview.batches
    .filter((b) => b.medicineId === selectedMed?.id)
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

  const selectedPassport =
    overview.proofNetwork.passports.find(
      (p) => p.medicineId === selectedMed?.id && p.batchId === (selectedBatchId ?? medBatches[0]?.id)
    ) ??
    overview.proofNetwork.passports.find((p) => p.medicineId === selectedMed?.id);

  const facMap = new Map(overview.facilities.map((f) => [f.id, f]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Essential Medicine Catalog &amp; Batch-Level Telemetry
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Medicine Intelligence ({overview.medicines.length} Essential Products)
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect storage constraints, lead times, hospital-by-hospital stock distribution, and batch lineage.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter medicine or therapeutic class..."
            className="w-full rounded-lg border border-slate-700 bg-[#0B172B] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Medicine Selector List */}
        <div className="lg:col-span-4 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-3 space-y-1.5 max-h-[580px] overflow-y-auto">
          {filteredMeds.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-6 text-center text-xs text-slate-400 space-y-2.5">
              <div>No medicines match &ldquo;{search}&rdquo;.</div>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="rounded-md bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Reset Search
              </button>
            </div>
          ) : (
            filteredMeds.map((med) => {
              const preds = overview.predictions.filter((p) => p.medicineId === med.id);
              const crit = preds.filter((p) => p.riskCategory === 'Critical').length;
              const totalUnits = preds.reduce((a, b) => a + b.currentStock, 0);
              const active = med.id === selectedMed?.id;

              return (
                <button
                  key={med.id}
                  type="button"
                  onClick={() => {
                    setSelectedMedicineId(med.id);
                    setSelectedBatchId(null);
                    setQaFeedback(null);
                  }}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-800/70 bg-[#071020] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">{med.name}</span>
                    <span className="font-mono text-[11px] text-slate-400">{med.code}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{med.category} · {med.storageRequirement}</span>
                    <span className="font-mono tabular-nums">{totalUnits} {med.unit}</span>
                  </div>
                  {crit > 0 && (
                    <div className="mt-1.5 text-[11px] font-medium text-red-400">
                      {crit} facilities at Critical shortage risk
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Right: Selected Medicine Network View & Batch Table */}
        {selectedMed && (
          <div className="lg:col-span-8 space-y-5">
            <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-cyan-400">
                    {selectedMed.code} · {selectedMed.category} ·{' '}
                    {selectedMed.isEssential ? 'NLEM Essential Medicine' : 'Standard Formulary'}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-100">{selectedMed.name}</h2>
                  <p className="text-xs text-slate-400">
                    Generic: {selectedMed.genericName} · {selectedMed.strength} · {selectedMed.dosageForm} · Compatible Packs: {selectedMed.compatiblePackUnits.join(', ')}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <div className="text-slate-400">Storage</div>
                    <div className="mt-0.5 font-medium text-slate-100">{selectedMed.storageRequirement}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Min Transfer Shelf Life</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                      {selectedMed.minShelfLifeDaysForTransfer} days
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Default Lead Time</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                      {selectedMed.defaultLeadTimeDays} days
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Unit Cost</div>
                    <div className="mt-0.5 font-mono font-semibold text-teal-300 tabular-nums">
                      ₹{selectedMed.unitCostInr} / {selectedMed.unit}
                    </div>
                  </div>
                </div>
              </div>

              <h3 className="mt-4 mb-2 text-xs font-semibold text-slate-200">
                Network-Wide Facility Position ({selectedMed.name})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Facility</th>
                      <th className="py-2 pr-3 font-medium text-right">Stock</th>
                      <th className="py-2 pr-3 font-medium text-right">Safety Stock</th>
                      <th className="py-2 pr-3 font-medium text-right">Surplus / Deficit</th>
                      <th className="py-2 pr-3 font-medium text-right">Daily Demand</th>
                      <th className="py-2 pr-3 font-medium text-right">Days Left</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {medPredictions.map((p) => {
                      const delta = p.currentStock - p.safetyStock;
                      return (
                        <tr key={p.facilityId} className="hover:bg-slate-900/40">
                          <td className="py-2 pr-3 font-medium text-slate-200">{p.facilityName}</td>
                          <td className="py-2 pr-3 text-right font-mono text-slate-100 tabular-nums">
                            {p.currentStock} {p.unit}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono text-slate-400 tabular-nums">
                            {p.safetyStock}
                          </td>
                          <td
                            className={`py-2 pr-3 text-right font-mono tabular-nums ${
                              delta >= 0 ? 'text-teal-300' : 'text-red-400'
                            }`}
                          >
                            {delta >= 0 ? `+${delta}` : delta}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono text-slate-300 tabular-nums">
                            {p.avgDailyDemand}/d
                          </td>
                          <td className="py-2 pr-3 text-right font-mono text-slate-200 tabular-nums">
                            {p.estimatedDaysRemaining}d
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
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">
                    Active Batch Ledger (FEFO Sorted) — Click any batch to inspect Medicine DNA Passport
                  </h3>
                </div>
                <span className="text-[11px] text-cyan-300">
                  {medBatches.length} batches · DNA Lineage Active
                </span>
              </div>
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3 font-medium">Batch #</th>
                      <th className="py-2 pr-3 font-medium">Facility</th>
                      <th className="py-2 pr-3 font-medium text-right">Qty</th>
                      <th className="py-2 pr-3 font-medium">Mfg Date</th>
                      <th className="py-2 pr-3 font-medium">Expiry Date</th>
                      <th className="py-2 pr-3 font-medium text-right">Days Left</th>
                      <th className="py-2 font-medium">QA / Cold Chain</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {medBatches.map((b) => {
                      const pass = overview.proofNetwork.passports.find((p) => p.batchId === b.id);
                      const isSel = selectedPassport?.batchId === b.id;
                      return (
                        <tr
                          key={b.id}
                          onClick={() => setSelectedBatchId(b.id)}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-cyan-500/12' : 'hover:bg-slate-900/40'
                          }`}
                        >
                          <td className="py-2 pr-3 font-mono text-cyan-300">{b.batchNumber}</td>
                          <td className="py-2 pr-3 text-slate-200">{facMap.get(b.facilityId)?.code ?? b.facilityId}</td>
                          <td className="py-2 pr-3 text-right font-mono text-slate-100 tabular-nums">
                            {b.quantity} {selectedMed.unit}
                          </td>
                          <td className="py-2 pr-3 font-mono text-slate-400">{b.manufacturedDate}</td>
                          <td className="py-2 pr-3 font-mono text-slate-300">{b.expiryDate}</td>
                          <td
                            className={`py-2 pr-3 text-right font-mono tabular-nums ${
                              b.daysUntilExpiry <= 0
                                ? 'text-red-400 font-semibold'
                                : b.daysUntilExpiry <= 35
                                  ? 'text-amber-400 font-semibold'
                                  : 'text-slate-300'
                            }`}
                          >
                            {b.daysUntilExpiry}d
                          </td>
                          <td className="py-2 font-mono text-[11px]">
                            <span
                              className={
                                pass?.coldChainStatus === 'FAIL'
                                  ? 'text-red-400 font-semibold'
                                  : pass?.coldChainStatus === 'UNKNOWN'
                                    ? 'text-amber-300 font-semibold'
                                    : 'text-teal-300'
                              }
                            >
                              {pass?.coldChainStatus ?? 'PASS'} · {b.qualityStatus}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selectedPassport && (
                <div className="rounded-lg border border-cyan-500/35 bg-[#071020] p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-[11px] font-semibold text-cyan-400">
                        MEDICINE DNA PASSPORT · {selectedPassport.batchId}
                      </div>
                      <h4 className="mt-0.5 text-sm font-bold text-slate-100">
                        Batch {selectedPassport.batchNumber} — {selectedPassport.medicineName}
                      </h4>
                      <div className="mt-0.5 text-xs text-slate-400">
                        Formulation: <strong className="text-slate-200">{selectedPassport.strength} {selectedPassport.dosageForm} ({selectedPassport.packUnit})</strong> ·
                        Manufacturer: <strong className="text-slate-200">{selectedPassport.manufacturer}</strong> ·
                        Facility: <strong className="text-slate-200">{selectedPassport.currentFacilityName}</strong>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs">
                      <div
                        className={`font-bold ${
                          selectedPassport.coldChainStatus === 'PASS'
                            ? 'text-teal-300'
                            : selectedPassport.coldChainStatus === 'UNKNOWN'
                              ? 'text-amber-300'
                              : 'text-red-400'
                        }`}
                      >
                        Cold Chain Guardian: {selectedPassport.coldChainStatus}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Recall: {selectedPassport.recallStatus} · QA: {selectedPassport.qualityStatus}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div>
                      <div className="text-slate-400">Quantity on Hand</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                        {selectedPassport.quantity} {selectedPassport.unit}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Mfg / Expiry Dates</div>
                      <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                        {selectedPassport.manufacturedDate} &rarr; {selectedPassport.expiryDate}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Storage Spec</div>
                      <div className="mt-0.5 text-slate-200">{selectedPassport.storageRequirement}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Configured Safe Range</div>
                      <div className="mt-0.5 font-mono text-cyan-300">
                        {selectedPassport.configuredTempRange.minTempC}°C to {selectedPassport.configuredTempRange.maxTempC}°C
                      </div>
                    </div>
                  </div>

                  <BatchQrCode
                    qrPayload={selectedPassport.qrPayload}
                    qrDisclaimer={selectedPassport.qrDisclaimer}
                    batchNumber={selectedPassport.batchNumber}
                  />

                  {/* Simulated QR Verification Scanner & Tamper Check */}
                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
                        <QrCode className="h-3.5 w-3.5" />
                        Simulated QR Passport Scanner &amp; Signature Tamper Check
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setQrScanInput(selectedPassport.qrPayload);
                            void runQrScan(selectedPassport.qrPayload);
                          }}
                          className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
                        >
                          Scan Selected Passport QR
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const tampered = selectedPassport.qrPayload.slice(0, -4) + 'FAKE';
                            setQrScanInput(tampered);
                            void runQrScan(tampered);
                          }}
                          className="rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/20"
                        >
                          Test Tampered QR
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={qrScanInput}
                        onChange={(e) => setQrScanInput(e.target.value)}
                        placeholder="Paste ANAI-QR|... passport string or batch number to verify..."
                        className="flex-1 rounded-md border border-slate-700 bg-[#071020] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={scanningQr}
                        onClick={() => void runQrScan(qrScanInput)}
                        className="rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
                      >
                        {scanningQr ? 'Scanning...' : 'Verify QR'}
                      </button>
                    </div>
                    {qrScanError && (
                      <div className="rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-300">
                        {qrScanError}
                      </div>
                    )}
                    {qrScanResult && (
                      <div
                        className={`rounded-md border p-2.5 space-y-1 ${
                          qrScanResult.verified
                            ? 'border-teal-500/45 bg-teal-500/10'
                            : 'border-red-500/45 bg-red-500/10'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono font-bold">
                          <span className={qrScanResult.verified ? 'text-teal-300' : 'text-red-300'}>
                            {qrScanResult.verdictLabel}
                          </span>
                          <span className="text-[11px] text-slate-300">
                            {qrScanResult.batchNumber} · {qrScanResult.medicineName}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {qrScanResult.reasons.join(' ')}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* QA Quarantine / Release Controls */}
                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200">
                        Batch QA &amp; Quarantine Control Gate (Logged to Hash-Chained Vault)
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Current: {selectedPassport.qualityStatus}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={qaReason}
                        onChange={(e) => setQaReason(e.target.value)}
                        placeholder="Enter inspection or quarantine note..."
                        className="min-w-[200px] flex-1 rounded-md border border-slate-700 bg-[#071020] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy || selectedPassport.qualityStatus === 'Quality Hold'}
                        onClick={async () => {
                          const res = await onQuarantineOrReleaseBatch(
                            selectedPassport.batchId,
                            'Quarantine',
                            qaReason
                          );
                          setQaFeedback(res);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-500/45 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Quarantine Batch
                      </button>
                      <button
                        type="button"
                        disabled={busy || selectedPassport.qualityStatus === 'Verified QA'}
                        onClick={async () => {
                          const res = await onQuarantineOrReleaseBatch(
                            selectedPassport.batchId,
                            'ReleaseQA',
                            qaReason
                          );
                          setQaFeedback(res);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verify &amp; Release QA
                      </button>
                    </div>
                    {qaFeedback && (
                      <div
                        className={`text-xs ${
                          qaFeedback.ok ? 'text-teal-300' : 'text-red-300'
                        }`}
                      >
                        {qaFeedback.message}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3 space-y-2">
                      <div className="text-xs font-semibold text-slate-200">
                        Temperature Telemetry History ({selectedPassport.configuredTempRange.policySource})
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        {selectedPassport.temperatureHistory.map((t, i) => (
                          <div key={i} className="flex items-start justify-between gap-2 border-b border-slate-800/50 pb-1 last:border-b-0 last:pb-0">
                            <div>
                              <div className="font-mono text-slate-300">{t.timestamp}</div>
                              <div className="text-slate-500">{t.sensorNote}</div>
                            </div>
                            <span
                              className={`font-mono font-semibold shrink-0 tabular-nums ${
                                t.status === 'OK'
                                  ? 'text-teal-300'
                                  : t.status === 'Missing'
                                    ? 'text-amber-300'
                                    : 'text-red-400'
                              }`}
                            >
                              {t.tempC !== null ? `${t.tempC}°C` : 'MISSING'} ({t.status})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3 space-y-2">
                      <div className="text-xs font-semibold text-slate-200">
                        Custody &amp; QA Verification History
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        {selectedPassport.transferHistory.map((h, i) => (
                          <div key={i} className="flex items-center justify-between gap-2 border-b border-slate-800/50 pb-1 last:border-b-0 last:pb-0">
                            <div>
                              <div className="font-medium text-slate-200">
                                {h.fromFacilityCode} &rarr; {h.toFacilityCode}
                              </div>
                              <div className="font-mono text-slate-500">
                                {h.timestamp} · {h.proposalId}
                              </div>
                            </div>
                            <span className="font-mono text-cyan-300 tabular-nums shrink-0">
                              {h.quantity} {selectedPassport.unit} ({h.status})
                            </span>
                          </div>
                        ))}
                        {selectedPassport.verificationHistory.map((vh, i) => (
                          <div key={`vh-${i}`} className="flex items-start justify-between gap-2 border-b border-slate-800/50 pb-1 last:border-b-0 last:pb-0">
                            <div>
                              <div className="font-medium text-teal-300">
                                QA {vh.action} · {vh.verifier}
                              </div>
                              <div className="text-slate-400">{vh.note}</div>
                            </div>
                            <span className="font-mono text-slate-400 shrink-0">{vh.timestamp}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

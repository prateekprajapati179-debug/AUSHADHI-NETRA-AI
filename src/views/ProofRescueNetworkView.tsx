import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileCheck2,
  Flame,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  ThermometerSnowflake,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ButterflyShockType,
  EvidenceVaultChainStatus,
  MedicineDnaPassport,
  NetworkOverview,
} from '../../shared/types';
import type { NavTab } from '../components/LiveDemoBar';
import { BatchQrCode } from '../components/BatchQrCode';

interface ProofRescueNetworkViewProps {
  overview: NetworkOverview;
  onRunButterfly: (shocks: ButterflyShockType[]) => Promise<void>;
  onRunEmergency: (crises: ButterflyShockType[]) => Promise<void>;
  onQuarantineOrReleaseBatch: (
    batchId: string,
    action: 'Quarantine' | 'ReleaseQA',
    reason: string
  ) => Promise<{ ok: boolean; message: string }>;
  onVerifyLedger: () => Promise<EvidenceVaultChainStatus | null>;
  onNavigate: (tab: NavTab) => void;
  busy: boolean;
}

const SHOCK_OPTIONS: { id: ButterflyShockType; label: string; desc: string }[] = [
  { id: 'supplier_shutdown', label: 'Supplier Shutdown', desc: '+10d vendor PO pipeline halt' },
  { id: 'dc_failure', label: 'Distribution Hub Failure', desc: 'Mumbai & Kolkata depots -75% vault' },
  { id: 'transport_disruption', label: 'Transport Corridor Cut', desc: 'Major inter-state trunk roads blocked' },
  { id: 'demand_surge', label: 'Sudden Demand Surge', desc: '+140% acute ICU consumption spike' },
  { id: 'cold_chain_failure', label: 'Cold-Chain Failure', desc: 'Regional chiller outage hits 2-8°C stock' },
  { id: 'expiry_spike', label: 'Regional Expiry Wave', desc: 'Accelerated batch shelf-life shrinkage' },
];

export function ProofRescueNetworkView({
  overview,
  onRunButterfly,
  onRunEmergency,
  onQuarantineOrReleaseBatch,
  onVerifyLedger,
  onNavigate,
  busy,
}: ProofRescueNetworkViewProps) {
  const { proofNetwork } = overview;
  const [subTab, setSubTab] = useState<
    'cold-chain' | 'butterfly' | 'emergency' | 'evidence-vault'
  >('cold-chain');
  const [selectedShocks, setSelectedShocks] = useState<ButterflyShockType[]>(
    proofNetwork.butterflyEffect.activeShocks
  );
  const [selectedCrises, setSelectedCrises] = useState<ButterflyShockType[]>(
    proofNetwork.nationalEmergency.activeCrises
  );
  const [selectedPassportId, setSelectedPassportId] = useState<string>(
    proofNetwork.passports.find((p) => p.batchId === 'BAT-UNSAFE-EXCURSION')?.batchId ??
      proofNetwork.passports[0]?.batchId ??
      ''
  );
  const [selectedVaultId, setSelectedVaultId] = useState<string>(
    proofNetwork.evidenceVault[0]?.id ?? ''
  );
  const [qaReason, setQaReason] = useState('Cold-chain sensor & package inspection audit');
  const [qaFeedback, setQaFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [chainVerification, setChainVerification] = useState<EvidenceVaultChainStatus | null>(null);

  const selectedPassport: MedicineDnaPassport | null =
    proofNetwork.passports.find((p) => p.batchId === selectedPassportId) ??
    proofNetwork.passports[0] ??
    null;

  const activeVault =
    proofNetwork.evidenceVault.find((v) => v.id === selectedVaultId) ??
    proofNetwork.evidenceVault[0];

  const liveChainStatus = chainVerification ?? proofNetwork.evidenceVaultChain;

  const toggleShock = (id: ButterflyShockType) => {
    setSelectedShocks((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((s) => s !== id)
          : prev
        : [...prev, id]
    );
  };

  const toggleCrisis = (id: ButterflyShockType) => {
    setSelectedCrises((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((s) => s !== id)
          : prev
        : [...prev, id]
    );
  };

  const emergencyChartData = proofNetwork.nationalEmergency.strategies.map((s) => ({
    name: s.strategyName.split(' (')[0].replace(/^\d+\s·\s/, ''),
    stockouts: s.projectedStockouts,
    unmet: s.unmetDemandUnits,
    redistributed: s.redistributedUnits,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            NO MEDICINE RESCUE WITHOUT EVIDENCE · NO TRANSFER WITHOUT SAFETY VALIDATION
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Proof-Carrying Medicine Rescue Network
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Enforces Cold Chain Guardian telemetry verification, 10-point mathematical transfer proofs, multi-stage Butterfly cascading simulation, 5-strategy National Emergency War-Room modeling, and a simulated hash-chained Evidence Vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B172B] p-1">
          <button
            type="button"
            onClick={() => setSubTab('cold-chain')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'cold-chain'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Cold Chain &amp; DNA Passports ({proofNetwork.coldChainAlerts.length} Alerts)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('butterfly')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'butterfly'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Butterfly Effect Cascade
          </button>
          <button
            type="button"
            onClick={() => setSubTab('emergency')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'emergency'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            National Emergency Mode (5 Strategies)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('evidence-vault')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              subTab === 'evidence-vault'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            AI Evidence Vault ({proofNetwork.evidenceVault.length})
          </button>
        </div>
      </div>

      {/* SECTION 1: COLD CHAIN GUARDIAN & DNA PASSPORT */}
      {subTab === 'cold-chain' && (
        <div className="space-y-5">
          {/* Configured Product Storage Thresholds (explicit simulated specs, never invented) */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <ThermometerSnowflake className="h-4 w-4 text-cyan-400" />
                Cold Chain Guardian — Explicitly Configured Simulated Product Storage Limits
              </div>
              <span className="text-[11px] text-slate-400">
                Thresholds loaded from configured formulary specification (unknown/missing logs fail safety gates)
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {proofNetwork.tempSpecs.map((spec) => (
                <div
                  key={spec.storageType}
                  className="rounded-lg border border-slate-800 bg-[#071020] p-3 text-xs"
                >
                  <div className="font-semibold text-cyan-300">{spec.storageType}</div>
                  <div className="mt-1 font-mono text-sm font-bold text-slate-100 tabular-nums">
                    {spec.minTempC}°C to {spec.maxTempC}°C
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">{spec.policySource}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Flagged Cold Chain Alerts */}
            <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Blocked Batches — Excursions, Missing Telemetry &amp; Holds
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click any flagged lot to inspect its complete Medicine DNA Passport &amp; sensor history
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('redistribution')}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
                >
                  View Transfer Proofs &rarr;
                </button>
              </div>

              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {proofNetwork.coldChainAlerts.map((al, idx) => {
                  const matchingPassport = proofNetwork.passports.find(
                    (p) => p.batchId === al.batchId
                  );
                  return (
                    <button
                      key={`${al.batchId}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (matchingPassport) {
                          setSelectedPassportId(matchingPassport.batchId);
                          setQaFeedback(null);
                        }
                      }}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        selectedPassport?.batchId === al.batchId
                          ? 'border-cyan-500/60 bg-cyan-500/10'
                          : 'border-slate-800 bg-[#071020] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
                          <ShieldAlert
                            className={`h-3.5 w-3.5 ${
                              al.status === 'UNKNOWN' ? 'text-amber-300' : 'text-red-400'
                            }`}
                          />
                          {al.issueType}
                        </span>
                        <span
                          className={`font-mono font-bold ${
                            al.status === 'UNKNOWN' ? 'text-amber-300' : 'text-red-400'
                          }`}
                        >
                          {al.status} · TRANSFER BLOCKED
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-cyan-300">
                        {al.medicineName} · Batch {al.batchNumber} ({al.quantity} {al.unit})
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        {al.facilityName} · {al.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Medicine DNA Passport */}
            <div className="lg:col-span-6 rounded-xl border border-cyan-500/35 bg-[#0B172B]/90 p-4 space-y-4">
              {selectedPassport ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-[11px] font-semibold text-cyan-400">
                        MEDICINE DNA PASSPORT · {selectedPassport.batchId}
                      </div>
                      <h3 className="mt-0.5 text-base font-bold text-slate-50">
                        {selectedPassport.medicineName} ({selectedPassport.batchNumber})
                      </h3>
                      <p className="text-xs text-slate-400">
                        Formulation: <strong className="text-slate-200">{selectedPassport.strength} {selectedPassport.dosageForm} ({selectedPassport.packUnit})</strong> ·
                        Manufacturer: <strong className="text-slate-200">{selectedPassport.manufacturer}</strong> ·
                        Facility: <strong className="text-slate-200">{selectedPassport.currentFacilityCode}</strong>
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold ${
                        selectedPassport.coldChainStatus === 'PASS'
                          ? 'text-teal-300'
                          : selectedPassport.coldChainStatus === 'UNKNOWN'
                            ? 'text-amber-300'
                            : 'text-red-400'
                      }`}
                    >
                      Guardian: {selectedPassport.coldChainStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-800 bg-[#071020] p-2.5">
                      <div className="text-slate-400">Batch Quantity</div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                        {selectedPassport.quantity} {selectedPassport.unit}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#071020] p-2.5">
                      <div className="text-slate-400">Mfg / Expiry</div>
                      <div className="mt-0.5 font-mono text-slate-200 tabular-nums">
                        {selectedPassport.manufacturedDate} &rarr; {selectedPassport.expiryDate}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#071020] p-2.5">
                      <div className="text-slate-400">Recall / QA Status</div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {selectedPassport.recallStatus} · {selectedPassport.qualityStatus}
                      </div>
                    </div>
                  </div>

                  <BatchQrCode
                    qrPayload={selectedPassport.qrPayload}
                    qrDisclaimer={selectedPassport.qrDisclaimer}
                    batchNumber={selectedPassport.batchNumber}
                  />

                  <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-200">
                        Quarantine &amp; QA Release Workflow
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Status: {selectedPassport.qualityStatus}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={qaReason}
                        onChange={(e) => setQaReason(e.target.value)}
                        placeholder="Inspection or hold reason..."
                        className="min-w-[180px] flex-1 rounded-md border border-slate-700 bg-[#071020] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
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
                        Quarantine Lot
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
                        Release QA
                      </button>
                    </div>
                    {qaFeedback && (
                      <div className={`text-xs ${qaFeedback.ok ? 'text-teal-300' : 'text-red-300'}`}>
                        {qaFeedback.message}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-200">
                      Temperature Log Readings (Configured Limit: {selectedPassport.configuredTempRange.minTempC}°C to {selectedPassport.configuredTempRange.maxTempC}°C)
                    </div>
                    <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#060D1A] p-3 text-xs">
                      {selectedPassport.temperatureHistory.map((r, i) => (
                        <div key={i} className="flex items-start justify-between gap-2 border-b border-slate-800/60 pb-1.5 last:border-b-0 last:pb-0">
                          <div>
                            <div className="font-mono text-slate-300">{r.timestamp}</div>
                            <div className="text-[11px] text-slate-400">{r.sensorNote}</div>
                          </div>
                          <span
                            className={`font-mono font-bold tabular-nums shrink-0 ${
                              r.status === 'OK'
                                ? 'text-teal-300'
                                : r.status === 'Missing'
                                  ? 'text-amber-300'
                                  : 'text-red-400'
                            }`}
                          >
                            {r.tempC !== null ? `${r.tempC}°C` : 'MISSING'} ({r.status})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-200">Transfer &amp; QA Verification History</div>
                    <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#060D1A] p-3 text-xs">
                      {selectedPassport.transferHistory.map((h, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-medium text-slate-200">
                              {h.fromFacilityCode} &rarr; {h.toFacilityCode}
                            </span>{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({h.timestamp} · {h.proposalId})
                            </span>
                          </div>
                          <span className="font-mono text-cyan-300 tabular-nums shrink-0">
                            {h.quantity} {selectedPassport.unit} · {h.status}
                          </span>
                        </div>
                      ))}
                      {selectedPassport.verificationHistory.map((vh, i) => (
                        <div key={`vh-${i}`} className="flex items-center justify-between gap-2 border-t border-slate-800/50 pt-1.5">
                          <div>
                            <span className="font-medium text-teal-300">QA {vh.action}</span>{' '}
                            <span className="text-slate-400">({vh.verifier}: {vh.note})</span>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 shrink-0">{vh.timestamp}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400">Select a batch to inspect its DNA Passport.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: SUPPLY CHAIN BUTTERFLY EFFECT */}
      {subTab === 'butterfly' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Trigger Compound Shock — Multi-Stage Cascading Simulation
                </h2>
                <p className="text-xs text-slate-400">
                  {proofNetwork.butterflyEffect.simulatedNotice}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onRunButterfly(selectedShocks)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                Simulate Cascading Butterfly Effect
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {SHOCK_OPTIONS.map((opt) => {
                const active = selectedShocks.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleShock(opt.id)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-slate-800 bg-[#071020] hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100">{opt.label}</div>
                    <div className="mt-1 text-[11px] text-slate-400">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage 1 -> Stage 2 -> Stage 3 Summary */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {proofNetwork.butterflyEffect.stageSummary.map((st) => (
              <div
                key={st.stage}
                className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-2"
              >
                <div className="text-xs font-semibold text-amber-300">{st.label}</div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-400">Hospitals</div>
                    <div className="font-mono text-lg font-bold text-slate-50 tabular-nums">
                      {st.hospitalsAffected}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">SKUs Hit</div>
                    <div className="font-mono text-lg font-bold text-cyan-300 tabular-nums">
                      {st.medicinesImpacted}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Unmet Packs</div>
                    <div className="font-mono text-lg font-bold text-red-400 tabular-nums">
                      {st.unmetUnits}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Dependency Graph + Alternative Rescue Plans */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Cascading Supply Dependency Chain (Stage 1 &rarr; Stage 2 &rarr; Stage 3)
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {proofNetwork.butterflyEffect.hospitalImpacts.map((imp) => (
                  <div
                    key={imp.facilityId}
                    className="rounded-lg border border-slate-800 bg-[#071020] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        Stage {imp.stage} · {imp.facilityName} ({imp.facilityCode})
                      </span>
                      <span className="font-mono font-semibold text-red-400 tabular-nums">
                        {imp.unmetUnits} unmet packs
                      </span>
                    </div>
                    <div className="text-slate-400">{imp.impactReason}</div>
                    <div className="text-[11px] text-cyan-300">
                      Affected SKUs: {imp.affectedMedicines.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Recommended Alternative Feasible Rescue Plans
              </h3>
              <div className="space-y-3">
                {proofNetwork.butterflyEffect.alternativePlans.map((pl, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-800 bg-[#071020] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-teal-300">{pl.label}</span>
                      <span
                        className={`font-mono font-bold ${
                          pl.feasible ? 'text-teal-300' : 'text-red-400'
                        }`}
                      >
                        {pl.feasible ? 'FEASIBLE' : 'CONSTRAINED'}
                      </span>
                    </div>
                    <p className="text-slate-300">{pl.planDescription}</p>
                    <div className="flex flex-wrap gap-3 font-mono text-[11px] text-slate-400 tabular-nums">
                      <span>Protected: {pl.hospitalsProtected} hospitals</span>
                      <span>ETA: {pl.estimatedEtaHours}h</span>
                      <span>Est. Cost: ₹{pl.costInr.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: NATIONAL MEDICINE EMERGENCY MODE (5 STRATEGIES) */}
      {subTab === 'emergency' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-red-500/35 bg-[#120F24]/90 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold text-red-400">
                  <Flame className="h-4 w-4" />
                  {proofNetwork.nationalEmergency.severityLabel}
                </div>
                <h2 className="mt-1 text-base font-bold text-slate-50">
                  National Medicine Emergency Mode — Multi-Crisis Simulator
                </h2>
                <p className="text-xs text-slate-400">
                  {proofNetwork.nationalEmergency.simulatedNotice}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onRunEmergency(selectedCrises)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-50 whitespace-nowrap"
              >
                Execute 5-Strategy Emergency Stress Test
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {SHOCK_OPTIONS.map((opt) => {
                const active = selectedCrises.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleCrisis(opt.id)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-red-500/60 bg-red-500/15'
                        : 'border-slate-800 bg-[#071020] hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100">{opt.label}</div>
                    <div className="mt-1 text-[11px] text-slate-400">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-4">
            <h3 className="text-sm font-semibold text-slate-100">
              5-Strategy Comparison: Network-Wide Outcomes &amp; Trade-Offs
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Response Strategy</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Stockouts</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Hospitals Hit</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Unmet Packs</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Redistributed</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Procured</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Avg Cover</th>
                    <th className="py-2.5 pr-3 font-medium text-right">Cost (₹)</th>
                    <th className="py-2.5 font-medium">Strategic Trade-Off</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {proofNetwork.nationalEmergency.strategies.map((st) => {
                    const isBest =
                      st.strategyId === proofNetwork.nationalEmergency.recommendedStrategyId;
                    return (
                      <tr key={st.strategyId} className={isBest ? 'bg-teal-500/10' : ''}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-100">
                          {st.strategyName}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-red-400 tabular-nums">
                          {st.projectedStockouts}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                          {st.facilitiesAffected}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-amber-300 tabular-nums">
                          {st.unmetDemandUnits.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-cyan-300 tabular-nums">
                          {st.redistributedUnits.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                          {st.procuredUnits.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-teal-300 tabular-nums">
                          {st.avgCoverageDays}d
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                          ₹{st.estimatedCostInr.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 text-slate-400 max-w-xs">{st.tradeOffNote}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="h-64 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={emergencyChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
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
                  <Bar dataKey="stockouts" name="Projected Stockout Pairs" fill="#EF4444" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="redistributed" name="Safely Redistributed Packs" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 14-Day Crisis Trajectory + Event Timeline */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Day 1–14 War-Room Stockout Trajectory Comparison
                </h3>
                <p className="text-xs text-slate-400">
                  Simulated active shortage events under No Intervention vs Emergency Procurement Only vs Combined AI Rescue
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={proofNetwork.nationalEmergency.dailyCurves}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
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
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line
                      type="monotone"
                      dataKey="noInterventionStockouts"
                      name="No Intervention Stockouts"
                      stroke="#EF4444"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="procurementOnlyStockouts"
                      name="Procurement Only Stockouts"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="aiCombinedStockouts"
                      name="Combined AI Rescue Stockouts"
                      stroke="#14B8A6"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Chronological War-Room Crisis Event Timeline
                </h3>
                <p className="text-xs text-slate-400">
                  Sequential operational phases from early shock detection to AI-assisted recovery
                </p>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
                {proofNetwork.nationalEmergency.eventTimeline.map((ev, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-slate-800 bg-[#071020] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-cyan-300">{ev.timeLabel} · {ev.phase}</span>
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          ev.severity === 'Resolved'
                            ? 'text-teal-300'
                            : ev.severity === 'Critical'
                              ? 'text-red-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {ev.severity}
                      </span>
                    </div>
                    <div className="font-medium text-slate-100">{ev.event}</div>
                    <div className="text-[11px] text-slate-400">{ev.impactSummary}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: AI EVIDENCE VAULT */}
      {subTab === 'evidence-vault' && (
        <div className="space-y-4">
          {/* Tamper-Evident Hash Chain Verification Banner */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/90 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <LockKeyhole
                  className={`h-4 w-4 shrink-0 ${
                    liveChainStatus.valid ? 'text-teal-300' : 'text-red-400'
                  }`}
                />
                <span className="font-semibold text-slate-100">
                  Hash Chain Status:{' '}
                  <span className={liveChainStatus.valid ? 'text-teal-300' : 'text-red-400'}>
                    {liveChainStatus.valid ? 'VERIFIED INTACT' : `BROKEN AT SEQ #${liveChainStatus.brokenAtSeq}`}
                  </span>
                </span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-slate-300 tabular-nums">
                  {liveChainStatus.totalCommittedRecords} committed records
                </span>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-cyan-300">
                  Head: {liveChainStatus.headHash.slice(0, 16)}…
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {liveChainStatus.disclaimer}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const status = await onVerifyLedger();
                if (status) setChainVerification(status);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify Hash Chain Integrity
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Database className="h-4 w-4 text-cyan-400" />
                Append-Only AI Decision Ledger
              </div>
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {proofNetwork.evidenceVault.map((ev) => {
                  const active = activeVault?.id === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedVaultId(ev.id)}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        active
                          ? 'border-cyan-500/60 bg-cyan-500/10'
                          : 'border-slate-800 bg-[#071020] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-cyan-300">
                          {ev.seqIndex ? `#${ev.seqIndex} · ` : ''}{ev.proposalId}
                        </span>
                        <span className="font-mono text-[11px] text-teal-300">{ev.eventType}</span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-slate-100">
                        {ev.medicineName} · {ev.routeLabel}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Decision: {ev.decisionStatus}</span>
                        <span className="font-mono">
                          {ev.recordHash ? `Hash ${ev.recordHash.slice(0, 12)}…` : `Digest ${ev.reproducibilityDigest}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-cyan-500/35 bg-[#0B172B]/90 p-5 space-y-4">
              {activeVault ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-[11px] font-semibold text-cyan-400 font-mono">
                        LEDGER ENTRY {activeVault.seqIndex ? `#${activeVault.seqIndex}` : 'PREVIEW'} · DIGEST {activeVault.reproducibilityDigest}
                      </div>
                      <h3 className="mt-0.5 text-base font-bold text-slate-50">
                        {activeVault.medicineName} ({activeVault.routeLabel})
                      </h3>
                      <div className="text-xs text-slate-400">
                        Proposal {activeVault.proposalId} · Event {activeVault.eventType} · {activeVault.createdAt}
                      </div>
                      {activeVault.recordHash && (
                        <div className="mt-1 font-mono text-[11px] text-slate-400 break-all">
                          prevHash: {activeVault.prevHash?.slice(0, 18)}… &rarr; recordHash: {activeVault.recordHash.slice(0, 18)}…
                        </div>
                      )}
                    </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-teal-300">
                    <FileCheck2 className="h-4 w-4" />
                    {activeVault.decisionStatus}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1">
                    <div className="font-semibold text-cyan-300">1. Original Inventory Snapshot</div>
                    <div className="text-slate-300">
                      Donor {activeVault.originalInventorySnapshot.donorFacilityCode}:{' '}
                      <span className="font-mono">
                        {activeVault.originalInventorySnapshot.donorStockBefore} {activeVault.unit}
                      </span>{' '}
                      (Floor {activeVault.originalInventorySnapshot.donorSafetyStock})
                    </div>
                    <div className="text-slate-300">
                      Receiver {activeVault.originalInventorySnapshot.receiverFacilityCode}:{' '}
                      <span className="font-mono">
                        {activeVault.originalInventorySnapshot.receiverStockBefore} {activeVault.unit}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      Batch {activeVault.originalInventorySnapshot.batchNumber} (Qty{' '}
                      {activeVault.originalInventorySnapshot.batchQtyBefore})
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1">
                    <div className="font-semibold text-cyan-300">2. Forecast Inputs</div>
                    <div className="text-slate-300">
                      Receiver Demand:{' '}
                      <span className="font-mono">
                        {activeVault.forecastInputs.receiverDailyDemand} {activeVault.unit}/d
                      </span>{' '}
                      (σ={activeVault.forecastInputs.demandStdDev})
                    </div>
                    <div className="text-slate-300">
                      Lead Time: <span className="font-mono">{activeVault.forecastInputs.leadTimeDays}d</span> ·
                      Multiplier: <span className="font-mono">{activeVault.forecastInputs.demandMultiplier}x</span>
                    </div>
                    <div className="text-[11px] text-slate-400">{activeVault.forecastInputs.method}</div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1">
                    <div className="font-semibold text-cyan-300">3. Calculation Results</div>
                    <div className="text-slate-300">
                      Lead-Time Risk: <span className="font-mono">{activeVault.calculationResults.probBeforePct}%</span>{' '}
                      &rarr;{' '}
                      <span className="font-mono text-teal-300">{activeVault.calculationResults.probAfterPct}%</span>{' '}
                      (-{activeVault.calculationResults.riskReductionPct}%)
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      Z-Score {activeVault.calculationResults.zScoreBefore} &rarr;{' '}
                      {activeVault.calculationResults.zScoreAfter} · Post-transfer safety margin: +
                      {activeVault.calculationResults.safetyMarginAfterUnits} {activeVault.unit}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1">
                    <div className="font-semibold text-cyan-300">4. Selected Recommendation</div>
                    <div className="text-slate-200">{activeVault.selectedRecommendation}</div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1 sm:col-span-2">
                    <div className="font-semibold text-amber-300">5. Rejected Alternatives &amp; Constraints</div>
                    <ul className="list-disc pl-4 text-slate-400 space-y-0.5">
                      {activeVault.rejectedAlternatives.map((rej, i) => (
                        <li key={i}>{rej}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1">
                    <div className="font-semibold text-teal-300">6. Human Approval &amp; Proof Gate</div>
                    <div className="text-slate-300">
                      Reviewer: <strong className="text-slate-100">{activeVault.humanApproval.reviewer}</strong>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      Decision: {activeVault.humanApproval.decision} · Proof Gate Passed:{' '}
                      {activeVault.humanApproval.proofGatePassed ? 'YES' : 'BLOCKED'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#071020] p-3 space-y-1">
                    <div className="font-semibold text-teal-300">7–8. Execution &amp; Final Inventory State</div>
                    <div className="text-slate-300">
                      Executed:{' '}
                      <span className="font-mono">
                        {activeVault.transferExecution.executed
                          ? `YES (${activeVault.transferExecution.quantityMoved} ${activeVault.unit} → ${activeVault.transferExecution.destBatchNumber})`
                          : 'NO (Pending / Rejected / Reversed)'}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-cyan-300">
                      Donor Final: {activeVault.finalInventoryState.donorStockAfter} · Receiver Final:{' '}
                      {activeVault.finalInventoryState.receiverStockAfter} {activeVault.unit}
                    </div>
                  </div>
                </div>
              </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <AlertTriangle className="h-4 w-4 text-amber-300" />
                  No Evidence Vault records recorded yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Principle Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#071020] px-4 py-3 text-xs text-slate-300">
        <span className="inline-flex items-center gap-2 font-semibold text-cyan-300">
          <ShieldCheck className="h-4 w-4" />
          NO MEDICINE RESCUE WITHOUT EVIDENCE · NO TRANSFER WITHOUT SAFETY VALIDATION · NO AI DECISION WITHOUT EXPLANATION
        </span>
        <button
          type="button"
          onClick={() => onNavigate('redistribution')}
          className="inline-flex items-center gap-1 font-semibold text-teal-300 hover:text-teal-200"
        >
          Authorize Verified Proposals <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

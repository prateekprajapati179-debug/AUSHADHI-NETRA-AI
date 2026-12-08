import {
  CheckCircle2,
  Cpu,
  Database,
  FileCode2,
  GitBranch,
  Info,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';
import type { NavTab } from '../components/LiveDemoBar';

interface ArchitectureMethodologyViewProps {
  overview: NetworkOverview;
  onNavigate: (tab: NavTab) => void;
}

export function ArchitectureMethodologyView({
  overview,
  onNavigate,
}: ArchitectureMethodologyViewProps) {
  const { impactAnalytics, rescueNetwork, equityPriority, proofNetwork } = overview;
  const ruralNodes = overview.facilities.filter(
    (f) => f.tier === 'PHC' || f.tier === 'CHC' || f.tier === 'Rural Hospital'
  );
  const ruralProposals = overview.proposals.filter((p) =>
    ruralNodes.some((r) => r.id === p.destinationFacilityId)
  );
  const blockedUnsafeCount =
    overview.rejectedCandidates.length + proofNetwork.coldChainAlerts.length;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-medium text-cyan-400">
          System Engineering · Mathematical Formulations · Honest Boundaries &amp; Impact Report
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
          Architecture, Methodology &amp; Live Impact Report
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-400">
          Transparent architectural breakdown separating deterministic SQLite-backed computation from simulated inputs and planned national healthcare integrations.
        </p>
      </div>

      {/* Section 1: Live Measurable Impact Report (Derived from Live SQLite State) */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              01. Live Network Measurable Impact Report
            </h2>
            <p className="text-xs text-slate-400">
              {impactAnalytics.simulatedNotice}
            </p>
          </div>
          <span className="font-mono text-xs text-teal-300 tabular-nums">
            Resilience Index: {rescueNetwork.resilience.overallScore}/100 ({rescueNetwork.resilience.grade})
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5">
            <div className="text-slate-400">Projected Stockouts Prevented</div>
            <div className="mt-1 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
              {impactAnalytics.potentialStockoutsPrevented}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Across {impactAnalytics.criticalFacilitiesProtected} protected hospital nodes
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5">
            <div className="text-slate-400">FEFO Expiry Wastage Avoided</div>
            <div className="mt-1 font-mono text-2xl font-bold text-teal-300 tabular-nums">
              {impactAnalytics.medicineWastageAvoidedUnits} packs
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
              Estimated value: ₹{impactAnalytics.medicineWastageAvoidedInr.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5">
            <div className="text-slate-400">Unsafe Transfers Auto-Blocked</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-300 tabular-nums">
              {blockedUnsafeCount}
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Expired, recalled, damaged, pack-mismatch &amp; excursion lots
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5">
            <div className="text-slate-400">Rural &amp; PHC/CHC Coverage</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-100 tabular-nums">
              {ruralNodes.length} nodes / {ruralProposals.length} rescues
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
              Ledger Hash Chain: {proofNetwork.evidenceVaultChain.valid ? 'INTACT' : 'BROKEN'} (
              {proofNetwork.evidenceVaultChain.totalCommittedRecords} entries)
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Implemented vs Simulated vs Future Integrations */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-teal-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Implemented Now (Real Backend Logic)
          </div>
          <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
            <li>
              <strong className="text-slate-100">SQLite Relational Ledger (`node:sqlite`)</strong>: Persistent facilities, 20 essential SKUs (strength, dosage form, pack units), FEFO batches, transport corridors, purchase orders, equity weights, and proposals.
            </li>
            <li>
              <strong className="text-slate-100">10-Check Proof-Carrying Rescue Gate</strong>: Server-enforced validation covering expiry, recall, damaged lot rejection, pack compatibility, cold-chain telemetry, donor safety floor, storage capacity headroom, and human sign-off.
            </li>
            <li>
              <strong className="text-slate-100">Append-Only SHA-256 Hash-Chained Audit Vault</strong>: Every transfer authorization, rejection, rollback, QA quarantine/release, and policy weight change hashes `seqIndex | prevHash | canonicalPayload`.
            </li>
            <li>
              <strong className="text-slate-100">Deterministic Optimizers &amp; War-Room</strong>: Multi-strategy Pareto planner (Plans A–D), ripple/cycle prevention, and 14-day multi-crisis trajectory comparator.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
            <Cpu className="h-4 w-4 shrink-0" />
            Simulated Components (Prototype Data)
          </div>
          <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
            <li>
              <strong className="text-slate-100">14 Indian Healthcare Facilities</strong>: Simulated state/district/rural stock balances, 14-day historical daily consumption logs, and corridor transit delays across urban &amp; tribal PHC/CHC nodes.
            </li>
            <li>
              <strong className="text-slate-100">Temperature Telemetry &amp; Cold-Chain Alerts</strong>: Synthetic IoT sensor timelines (normal, excursion, and missing-telemetry gap test fixtures) stored per batch.
            </li>
            <li>
              <strong className="text-slate-100">Simulated Digital Batch QR</strong>: Deterministic inline SVG QR code encoding GS1-style batch payload (`ANAI|batchId|medCode|strength|dosage|exp|checksum`) for demonstration rather than live barcode scanning.
            </li>
            <li>
              <strong className="text-slate-100">Local Hash-Chained Ledger</strong>: Cryptographically linked SQLite table demonstrating immutability concepts without external blockchain nodes or cloud KMS signing.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
            <GitBranch className="h-4 w-4 shrink-0" />
            Planned Real-World Integration Hooks
          </div>
          <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
            <li>
              <strong className="text-slate-100">DVDMS / e-Aushadhi &amp; Hospital ERP APIs</strong>: Bi-directional HL7/FHIR InventoryReport &amp; SupplyDelivery webhooks replacing seeded batch tables.
            </li>
            <li>
              <strong className="text-slate-100">ABDM &amp; GS1 Serialization</strong>: Live barcode/DataMatrix capture validating CDSCO recall registries and manufacturer batch origins at hospital receiving docks.
            </li>
            <li>
              <strong className="text-slate-100">MQTT Cold-Chain Telemetry</strong>: Real-time 2–8°C / -20°C data-logger streams automatically triggering QA quarantine locks on excursion detection.
            </li>
            <li>
              <strong className="text-slate-100">RBAC + Hardware KMS Signing</strong>: Role-gated pharmacist/CMO signatures backed by institutional OIDC and hardware-attested audit anchors.
            </li>
          </ul>
        </div>
      </div>

      {/* Section 3: Explicit Mathematical Methodology */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <FileCode2 className="h-4 w-4 text-cyan-400" />
          02. Deterministic Mathematical Models &amp; Optimization Formulas
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 space-y-1.5">
            <div className="font-semibold text-cyan-300">Holt&apos;s Linear Exponential Smoothing &amp; Lead-Time Stockout Risk</div>
            <div className="font-mono text-[11px] text-slate-200">
              Level L_t = α·Y_t + (1−α)(L_{'{t-1}'} + T_{'{t-1}'}) · Trend T_t = β(L_t − L_{'{t-1}'}) + (1−β)T_{'{t-1}'}
            </div>
            <div className="font-mono text-[11px] text-slate-300">
              P(Stockout) = Φ((D_L − Stock_avail) / (σ_d · √L)), SafetyStock = 1.65·σ_d·√L + 2·D_avg
            </div>
            <p className="text-slate-400">
              Evaluated transparently via rolling backtest MAE/RMSE/MAPE on each facility&apos;s 14-day series rather than reporting unverified accuracy numbers.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 space-y-1.5">
            <div className="font-semibold text-teal-300">Rural &amp; Equity Emergency Priority Composite</div>
            <div className="font-mono text-[11px] text-slate-200">
              Score = (W_urg·Urg + W_time·Time + W_dem·Dem + W_rem·Rem + W_acc·Access + W_pop·Pop) × RuralBonus
            </div>
            <div className="font-mono text-[11px] text-slate-300">
              Active Rural Multiplier: {equityPriority.config.ruralBonusMultiplier}x (PHC/CHC/Rural) · Remoteness Weight: {equityPriority.config.remotenessWeightPct}%
            </div>
            <p className="text-slate-400">
              Configurable by policy officers and persisted in SQLite so remote high-need clinics are not starved by high-volume urban centers.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 space-y-1.5">
            <div className="font-semibold text-amber-300">Constraint-Aware Donor &amp; Ripple Validation</div>
            <div className="font-mono text-[11px] text-slate-200">
              MaxTransfer = min(DonorStock − DonorSafetyStock, BatchQty, DestCapacityHeadroom)
            </div>
            <p className="text-slate-400">
              DAG cycle check prevents A → B → A ping-pong loops; 14-day post-transfer donor simulation blocks any hop creating a secondary donor shortage.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 space-y-1.5">
            <div className="font-semibold text-cyan-300">Tamper-Evident Append-Only Ledger Chain</div>
            <div className="font-mono text-[11px] text-slate-200">
              H_n = SHA256(seqIndex_n | H_{'{n-1}'} | createdAt | eventType | proposalId | digest)
            </div>
            <p className="text-slate-400">
              Genesis anchor H_0 = GENESIS-AUSHADHI-NETRA-2026. Re-verified dynamically on every inspection via `/api/proof-network/verify-ledger`.
            </p>
          </div>
        </div>
      </div>

      {/* Section 4: Honest Limitations & Quick Navigation */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Info className="h-4 w-4 text-amber-300" />
          03. Honest Technical Limitations &amp; Verification Links
        </div>
        <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
          <li>
            Forecast confidence scales strictly with observation completeness (7–14 days of synthetic history); abrupt unprecedented pandemics require manual Digital Twin surge multipliers or operator domain input.
          </li>
          <li>
            No autonomous inventory dispatches occur without explicit human authorization (`Approved`); clinical drug substitution (e.g., alternative molecule class) is intentionally excluded — optimizer enforces exact strength, dosage form, and compatible pack units.
          </li>
          <li>
            The Evidence Vault hash chain is stored inside local SQLite (`aushadhi_netra.db`) for deterministic prototype reproducibility and is explicitly labeled as a local simulated audit ledger rather than a distributed external blockchain.
          </li>
        </ul>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('proof-network')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#071020] px-3 py-2 text-xs font-medium text-cyan-300 hover:border-cyan-500/50 whitespace-nowrap"
          >
            <Database className="h-3.5 w-3.5" />
            Inspect Hash-Chained Vault &amp; War-Room
          </button>
          <button
            type="button"
            onClick={() => onNavigate('redistribution')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#071020] px-3 py-2 text-xs font-medium text-teal-300 hover:border-teal-500/50 whitespace-nowrap"
          >
            <Scale className="h-3.5 w-3.5" />
            Configure Rural Equity Weights &amp; 10-Check Proofs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('medicines')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#071020] px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Inspect Batch QR Passports &amp; QA Quarantine
          </button>
        </div>
      </div>
    </div>
  );
}

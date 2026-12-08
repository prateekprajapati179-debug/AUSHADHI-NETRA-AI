import { CheckCircle2, ShieldCheck, Siren, Truck, X } from 'lucide-react';
import type { NetworkOverview, RescueMissionSession } from '../../shared/types';
import type { NavTab } from './LiveDemoBar';

interface CrisisMissionModalProps {
  mission: RescueMissionSession | null;
  overview: NetworkOverview;
  busy: boolean;
  onClose: () => void;
  onApprovePrimary: (proposalId: string) => Promise<void>;
  onConfirmReceipt: (proposalId: string) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
}

export function CrisisMissionModal({
  mission,
  overview,
  busy,
  onClose,
  onApprovePrimary,
  onConfirmReceipt,
  onNavigate,
}: CrisisMissionModalProps) {
  if (!mission) return null;

  const proposal = overview.proposals.find((p) => p.id === mission.primaryProposalId);
  const isApproved =
    proposal?.status === 'Approved' ||
    proposal?.status === 'In Transit' ||
    proposal?.status === 'Delivered';
  const isDelivered = proposal?.status === 'Delivered';

  const currentCritical = overview.kpis.medicinesAtCriticalRisk;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-red-500/45 bg-[#071020] p-5 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-red-400">
              <Siren className="h-4 w-4" />
              NATIONAL MEDICINE CRISIS MISSION · {mission.missionId}
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-50">
              End-to-End Autonomous Intelligence &amp; Human-Authorized Rescue
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              PREDICT &rarr; VERIFY &rarr; EXPLAIN &rarr; OPTIMIZE &rarr; APPROVE &rarr; RESCUE &rarr; MEASURE
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close crisis mission"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Before / After Live Impact Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
            <div className="text-slate-400">Crisis Critical Pairs</div>
            <div className="mt-1 font-mono text-xl font-bold text-red-400 tabular-nums">
              {currentCritical}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
            <div className="text-slate-400">Truth Confidence</div>
            <div className="mt-1 font-mono text-xl font-bold text-cyan-300 tabular-nums">
              {overview.truthEngine.overallTruthConfidencePct}%
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
            <div className="text-slate-400">Primary Rescue Batch</div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {proposal ? `${proposal.batchNumber} (${proposal.transferQuantity} ${proposal.unit})` : 'None Pending'}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3">
            <div className="text-slate-400">Proof-of-Rescue Status</div>
            <div
              className={`mt-1 font-mono text-sm font-bold ${
                isDelivered ? 'text-teal-300' : isApproved ? 'text-cyan-300' : 'text-amber-300'
              }`}
            >
              {proposal?.status ?? 'Resolved'}
            </div>
          </div>
        </div>

        {/* 7-Phase Live Orchestration Stepper */}
        <div className="space-y-2">
          {mission.steps.map((st) => {
            const done =
              st.id <= 4 ||
              (st.id === 5 && isApproved) ||
              (st.id >= 6 && isDelivered);
            return (
              <div
                key={st.id}
                className={`flex items-start gap-3 rounded-lg border p-3 text-xs ${
                  done
                    ? 'border-teal-500/35 bg-teal-500/5'
                    : 'border-amber-500/35 bg-amber-500/5'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                    done ? 'bg-teal-500 text-slate-950' : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {st.id}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">
                      {st.phase}: {st.label}
                    </span>
                    <span className={`font-mono text-[11px] font-semibold ${done ? 'text-teal-300' : 'text-amber-300'}`}>
                      {done ? 'VERIFIED' : 'ACTION REQUIRED'}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400">{st.detail}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Primary Safe Proposal & Human Action Bar */}
        {proposal && (
          <div className="rounded-xl border border-cyan-500/35 bg-[#060D1A] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-cyan-300">
                Primary Re-Routed Rescue Order: {proposal.sourceFacilityCode} &rarr; {proposal.destinationFacilityCode} ({proposal.medicineName})
              </div>
              <span className="font-mono font-bold text-teal-300">
                {proposal.proofReport?.overallStatus ?? 'PROVEN_SAFE'}
              </span>
            </div>
            <p className="text-slate-300">{proposal.reason}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                {!isApproved && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onApprovePrimary(proposal.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Authorize &amp; Dispatch Transfer (ADMIN)
                  </button>
                )}
                {isApproved && !isDelivered && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onConfirmReceipt(proposal.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Truck className="h-4 w-4" />
                    Confirm Physical Receipt (Delivered)
                  </button>
                )}
                {isDelivered && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Proof-of-Rescue Completed &amp; Sealed in Evidence Vault
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('redistribution');
                    onClose();
                  }}
                  className="rounded-lg border border-slate-700 bg-[#0B172B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50"
                >
                  Open Proof-of-Rescue Ledger
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('validation-lab');
                    onClose();
                  }}
                  className="rounded-lg border border-slate-700 bg-[#0B172B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50"
                >
                  Inspect Impact Validation Lab
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

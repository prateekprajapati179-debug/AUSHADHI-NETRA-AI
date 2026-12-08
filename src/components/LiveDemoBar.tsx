import { ArrowRight, CheckCircle2, RotateCcw, XCircle, Zap } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';

export type NavTab =
  | 'overview'
  | 'proof-network'
  | 'rescue-network'
  | 'truth-engine'
  | 'network'
  | 'medicines'
  | 'risk-radar'
  | 'expiry-rescue'
  | 'redistribution'
  | 'procurement'
  | 'simulator'
  | 'ai-decision'
  | 'voice-phc'
  | 'validation-lab'
  | 'analytics'
  | 'security-backups'
  | 'architecture';

interface LiveDemoBarProps {
  overview: NetworkOverview;
  onSetStep: (step: number) => void;
  onNavigate: (tab: NavTab) => void;
  onTriggerSurge: () => void;
  onReplayDemo: () => void;
  onReviewDemoTransfer: (proposalId: string, decision: 'Approved' | 'Rejected') => void;
  onReset: () => void;
  busy: boolean;
}

const JUDGE_STEPS: { step: number; title: string; tab: NavTab; summary: string }[] = [
  {
    step: 1,
    title: 'Step 1 · Shortage Problem',
    tab: 'overview',
    summary: 'Prevent essential medicine stockouts and expiry wastage before hospitals run dry across India.',
  },
  {
    step: 2,
    title: 'Step 2 · 3 Facilities',
    tab: 'network',
    summary: 'Inspect Facility A (Delhi: 5 vials), Facility B (Mumbai: 100 vials, 45 near-expiry), and Facility C (Bengaluru: 20 vials).',
  },
  {
    step: 3,
    title: 'Step 3 · Trigger Surge',
    tab: 'risk-radar',
    summary: 'Trigger an unexpected +80% critical-care demand surge at Facility A & Facility C to stress-test the network.',
  },
  {
    step: 4,
    title: 'Step 4 · Predicted Shortages',
    tab: 'risk-radar',
    summary: 'Early warning engine detects critical Medicine X stockout at Facility A within lead time and quantifies shortage probability.',
  },
  {
    step: 5,
    title: 'Step 5 · Hidden Surplus',
    tab: 'expiry-rescue',
    summary: 'Identify 85 transferable surplus units and 45 FEFO near-expiry units (24d remaining) at Facility B.',
  },
  {
    step: 6,
    title: 'Step 6 · 10-Check Optimizer',
    tab: 'redistribution',
    summary: 'Constraint optimizer enforces 10 safety proofs (pack form, storage capacity, cold-chain, FEFO, donor floor) & rural equity priority.',
  },
  {
    step: 7,
    title: 'Step 7 · Explain Transfer',
    tab: 'ai-decision',
    summary: 'Inspect 6 decision dimensions: risk rationale, why B selected, 25 vials sizing, rejected damaged/expired/pack lots, and counterfactuals.',
  },
  {
    step: 8,
    title: 'Step 8 · Human Approval',
    tab: 'redistribution',
    summary: 'Authorize or Reject transfer TRF-MED-X-FAC-B-FAC-A after inspecting its 10-point proof gate before SQLite commit.',
  },
  {
    step: 9,
    title: 'Step 9 · DNA QR & Ledger',
    tab: 'medicines',
    summary: 'Verify real SQLite shift (A: 5 → 30 vials, B: 75 vials), batch QR identity, QA quarantine controls & hash-chained ledger.',
  },
  {
    step: 10,
    title: 'Step 10 · Twin & Architecture',
    tab: 'architecture',
    summary: 'Compare Combined AI Strategy vs No Intervention outcomes and review Architecture, Formulas & Live Impact Report.',
  },
];

export function LiveDemoBar({
  overview,
  onSetStep,
  onNavigate,
  onTriggerSurge,
  onReplayDemo,
  onReviewDemoTransfer,
  onReset,
  busy,
}: LiveDemoBarProps) {
  if (!overview.digitalTwin.liveDemoMode) return null;

  const currentStep = overview.digitalTwin.liveDemoStep || 1;
  const activeMeta = JUDGE_STEPS.find((s) => s.step === currentStep) ?? JUDGE_STEPS[0];
  const medXProposal = overview.proposals.find(
    (p) => p.medicineId === 'MED-X' && p.sourceFacilityId === 'FAC-B' && p.destinationFacilityId === 'FAC-A'
  );

  const medXPredA = overview.predictions.find((p) => p.facilityId === 'FAC-A' && p.medicineId === 'MED-X');
  const medXPredB = overview.predictions.find((p) => p.facilityId === 'FAC-B' && p.medicineId === 'MED-X');
  const medXPredC = overview.predictions.find((p) => p.facilityId === 'FAC-C' && p.medicineId === 'MED-X');

  const handleStepSelect = (stepNum: number, tab: NavTab) => {
    onSetStep(stepNum);
    onNavigate(tab);
  };

  return (
    <div className="mb-6 rounded-xl border border-cyan-500/45 bg-[#09182D]/95 p-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 pb-3">
        <div>
          <p className="text-xs font-semibold text-cyan-400">
            JUDGE MODE · 3-MINUTE GUIDED WALKTHROUGH (Step {currentStep} of 10)
          </p>
          <p className="mt-0.5 text-sm font-bold text-slate-100">
            {activeMeta.title} — {activeMeta.summary}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currentStep === 3 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onTriggerSurge();
                onNavigate('risk-radar');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Zap className="h-3.5 w-3.5" />
              Trigger Demand Surge (+80%)
            </button>
          )}
          {currentStep === 8 && medXProposal && medXProposal.status === 'Pending Approval' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onReviewDemoTransfer(medXProposal.id, 'Approved');
                  onSetStep(9);
                  onNavigate('medicines');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve Transfer ({medXProposal.transferQuantity} vials)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onReviewDemoTransfer(medXProposal.id, 'Rejected');
                  onSetStep(9);
                  onNavigate('medicines');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/25 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </button>
            </>
          )}
          {currentStep < 10 ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const next = JUDGE_STEPS[currentStep];
                handleStepSelect(next.step, next.tab);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              Next Step <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onReplayDemo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay Demo
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Simulation
          </button>
        </div>
      </div>

      {/* Live 3-hospital Medicine X Comparison Strip (Before vs Current) */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-[#060D1A]/80 px-3.5 py-2.5">
          <div className="text-xs text-slate-400">Facility A · Delhi NCR (Initial: 5 units)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-base font-semibold text-slate-100 tabular-nums">
              {medXPredA?.currentStock ?? 0} vials
            </span>
            <span className="text-xs font-medium text-cyan-300 tabular-nums">
              {medXPredA?.riskCategory} · {medXPredA?.estimatedDaysRemaining ?? 0}d left
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#060D1A]/80 px-3.5 py-2.5">
          <div className="text-xs text-slate-400">Facility B · Mumbai Depot (Initial: 100 units)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-base font-semibold text-slate-100 tabular-nums">
              {medXPredB?.currentStock ?? 0} vials
            </span>
            <span className="text-xs font-medium text-teal-300 tabular-nums">
              Safety Floor {medXPredB?.safetyStock ?? 15} · {medXPredB?.riskCategory}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#060D1A]/80 px-3.5 py-2.5">
          <div className="text-xs text-slate-400">Facility C · Bengaluru (Initial: 20 units)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono text-base font-semibold text-slate-100 tabular-nums">
              {medXPredC?.currentStock ?? 0} vials
            </span>
            <span className="text-xs font-medium text-slate-300 tabular-nums">
              {medXPredC?.riskCategory} · {medXPredC?.estimatedDaysRemaining ?? 0}d left
            </span>
          </div>
        </div>
      </div>

      {/* 10-Step Walkthrough Stepper */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {JUDGE_STEPS.map((s) => {
          const active = s.step === currentStep;
          const completed = s.step < currentStep;
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => handleStepSelect(s.step, s.tab)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/50'
                  : completed
                    ? 'bg-teal-500/10 text-teal-300 border border-teal-500/25 hover:bg-teal-500/20'
                    : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {s.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}

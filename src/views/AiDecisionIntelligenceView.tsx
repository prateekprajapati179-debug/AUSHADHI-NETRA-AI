import { useEffect, useState } from 'react';
import { Send, ArrowRight } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';
import { askAssistant, fetchAuditLogs } from '../api';
import type { NavTab } from '../components/LiveDemoBar';

interface AiDecisionIntelligenceViewProps {
  overview: NetworkOverview;
  onNavigate: (tab: NavTab) => void;
}

const SAMPLE_QUESTIONS = [
  'Why is Facility A at risk for Medicine X and how can Facility B help?',
  'Which expiring batches can be rescued safely under FEFO right now?',
  'What are the top critical shortages across the 14-facility network?',
];

export function AiDecisionIntelligenceView({
  overview,
  onNavigate,
}: AiDecisionIntelligenceViewProps) {
  const [question, setQuestion] = useState(SAMPLE_QUESTIONS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<{
    answer: string;
    engineLabel: string;
    mode?: 'gemini' | 'deterministic-fallback';
    dataSource?: string;
    fallbackReason?: string;
    simulatedNotice?: string;
    citedRecords: { label: string; value: string }[];
  } | null>(null);
  const [auditLogs, setAuditLogs] = useState<
    { id: number; action: string; actor: string; details: string; created_at: string }[]
  >([]);
  const [auditError, setAuditError] = useState<string | null>(null);

  const loadAuditLogs = async () => {
    setAuditError(null);
    try {
      const res = await fetchAuditLogs();
      setAuditLogs(res.logs);
    } catch (err: any) {
      setAuditError(err?.message || 'Unable to load decision audit trail.');
    }
  };

  useEffect(() => {
    void loadAuditLogs();
  }, [overview]);

  const handleAsk = async (qToAsk: string) => {
    if (!qToAsk.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await askAssistant(qToAsk);
      setResponse(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach decision assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-medium text-cyan-400">
          Transparent Reasoning · Grounded SQLite Record Citations
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
          Explainable AI Decision Intelligence
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Every recommendation transparently explains what is happening, why, affected hospitals, alternatives, assumptions, and data reliability — plus an interactive grounded decision assistant.
        </p>
      </div>

      {/* Interactive Grounded AI Assistant */}
      <div className="rounded-xl border border-cyan-500/35 bg-[#09182D]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Grounded Supply Chain Decision Assistant
            </h2>
            <p className="text-xs text-slate-400">
              Queries live simulated inventory, FEFO batch records, and transfer proposals from SQLite (never invents records).
            </p>
          </div>
          {response && (
            <span
              className={`text-[11px] font-medium ${
                response.mode === 'gemini' ? 'text-teal-300' : 'text-cyan-300'
              }`}
            >
              {response.engineLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => {
                setQuestion(sq);
                void handleAsk(sq);
              }}
              className="rounded-md border border-slate-700 bg-[#071020] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 text-left"
            >
              {sq}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(question);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about Medicine X, FEFO expiry batches, or hospital shortage risks..."
            className="flex-1 rounded-lg border border-slate-700 bg-[#060D1A] px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            {loading ? 'Analyzing...' : 'Ask Assistant'}
          </button>
        </form>

        {error && <div className="text-xs text-red-400">{error}</div>}

        {response && (
          <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-4 space-y-3">
            <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
              {response.answer}
            </p>
            {response.fallbackReason && (
              <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                {response.fallbackReason}
              </div>
            )}
            <div className="flex flex-wrap gap-4 border-t border-slate-800 pt-2.5 text-xs">
              {response.citedRecords.map((rec) => (
                <div key={rec.label}>
                  <span className="text-slate-400">{rec.label}: </span>
                  <span className="font-mono text-cyan-300">{rec.value}</span>
                </div>
              ))}
              {response.dataSource && (
                <div>
                  <span className="text-slate-400">Source: </span>
                  <span className="text-slate-300">{response.dataSource}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Counterfactual AI: WHAT IF WE DID NOTHING? */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-amber-300">Counterfactual AI · Simulated Comparison</div>
            <h2 className="mt-0.5 text-base font-bold text-slate-50">WHAT IF WE DID NOTHING?</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('simulator')}
            className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
          >
            Open Digital Twin Controls <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{overview.digitalTwin.whatIfNothingNarrative}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          {overview.digitalTwin.counterfactuals.map((c) => (
            <div key={c.strategy} className="rounded-lg border border-slate-800 bg-[#071020] p-3">
              <div className="font-semibold text-slate-200">{c.strategy}</div>
              <div className="mt-1 font-mono text-sm text-cyan-300 tabular-nums">
                {c.projectedStockouts} stockouts
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {c.unmetDemandUnits} unmet · {c.estimatedWasteUnits} waste
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Structured 6-Question Explainable AI Decision Briefs */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-100">
          AI Explanation Centre ({overview.decisionBriefs.length} Active Priority Cases)
        </h2>

        {overview.decisionBriefs.length === 0 ? (
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-8 text-center text-xs text-slate-400">
            No critical or high-priority interventions currently open. Use Crisis Simulator to evaluate stress scenarios.
          </div>
        ) : (
          overview.decisionBriefs.map((brief) => (
            <div
              key={brief.id}
              className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <span className="font-mono text-xs text-red-400 font-semibold">
                    {brief.id} · {brief.severity} Priority
                  </span>
                  <h3 className="mt-0.5 text-base font-bold text-slate-100">{brief.title}</h3>
                </div>
                {brief.relatedProposalId && (
                  <button
                    type="button"
                    onClick={() => onNavigate('redistribution')}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
                  >
                    Review Proposal {brief.relatedProposalId} <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <div className="font-semibold text-cyan-300">1. Why Risk Was Detected</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{brief.whyRiskDetected}</p>
                </div>
                <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <div className="font-semibold text-cyan-300">2. Why This Hospital Was Selected</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{brief.whyHospitalSelected}</p>
                </div>
                <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <div className="font-semibold text-cyan-300">3. Why This Quantity Was Chosen</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{brief.whyQuantityChosen}</p>
                </div>
                <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <div className="font-semibold text-amber-300">4. Why Others Were Rejected</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{brief.whyOthersRejected}</p>
                </div>
                <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <div className="font-semibold text-red-300">5. What Happens If No Action</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{brief.whatIfNoAction}</p>
                </div>
                <div className="rounded-lg border border-slate-800/80 bg-[#071020] p-3">
                  <div className="font-semibold text-teal-300">6. Alternative Solution</div>
                  <p className="mt-1 text-slate-300 leading-relaxed">{brief.alternativeSolution}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 rounded-lg border border-slate-800/70 bg-[#060D1A]/80 p-3 text-[11px]">
                <div>
                  <span className="font-semibold text-slate-200">Hospitals &amp; Data Reliability: </span>
                  <span className="text-slate-400">
                    {brief.affectedHospitals.join(' · ')} — {brief.dataReliability}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-amber-300">Assumptions &amp; Limitations: </span>
                  <span className="text-slate-400">
                    {brief.limitations.join(' ')}
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Audit Ledger */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            Human Authorization &amp; Decision Audit Trail
          </h2>
          {auditError && (
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              className="rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-200 hover:bg-red-500/20"
            >
              Retry Audit Log Load
            </button>
          )}
        </div>
        {auditError ? (
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-300">
            {auditError}
          </div>
        ) : auditLogs.length === 0 ? (
          <div className="py-4 text-xs text-slate-400">No audit trail events recorded yet.</div>
        ) : (
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/60 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-mono font-semibold text-cyan-300">{log.action}</span>{' '}
                  <span className="text-slate-400">by {log.actor} — </span>
                  <span className="text-slate-200">{log.details}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">{log.created_at}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

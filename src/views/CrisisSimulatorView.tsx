import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Pause, Play, RotateCcw, Sliders, Timer, Zap } from 'lucide-react';
import type { NetworkOverview, ScenarioType, SimulationTimelineStep } from '../../shared/types';
import type { NavTab } from '../components/LiveDemoBar';

interface CrisisSimulatorViewProps {
  overview: NetworkOverview;
  onRunSimulation: (params: {
    scenario: ScenarioType;
    demandMultiplier: number;
    leadTimeDeltaDays: number;
    affectedFacilityIds: string[];
  }) => Promise<void>;
  onReset: () => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  busy: boolean;
}

const SCENARIOS: {
  id: ScenarioType;
  code: string;
  title: string;
  detail: string;
  defaultMultiplier: number;
  defaultDelay: number;
  defaultFacilities: string[];
}[] = [
  {
    id: 'pandemic_surge',
    code: 'Scenario 1',
    title: 'Pandemic: Demand +300%',
    detail: '4.0x national critical-care demand surge + 3-day supplier lead-time strain.',
    defaultMultiplier: 4.0,
    defaultDelay: 3,
    defaultFacilities: ['FAC-A', 'FAC-B', 'FAC-C', 'FAC-D', 'FAC-E', 'FAC-F', 'FAC-G', 'FAC-H', 'FAC-I', 'FAC-J', 'FAC-K', 'FAC-L'],
  },
  {
    id: 'supplier_failure',
    code: 'Scenario 2',
    title: 'Supplier Failure (+7d Delay)',
    detail: 'Delays active vendor deliveries by 7 days and extends lead times.',
    defaultMultiplier: 1.0,
    defaultDelay: 7,
    defaultFacilities: ['FAC-A', 'FAC-D', 'FAC-F', 'FAC-H'],
  },
  {
    id: 'hospital_stock_failure',
    code: 'Scenario 3',
    title: 'Hospital Emergency Loss',
    detail: '80% sudden vault/cold-room inventory loss at selected facilities.',
    defaultMultiplier: 1.25,
    defaultDelay: 2,
    defaultFacilities: ['FAC-A', 'FAC-D'],
  },
  {
    id: 'route_disruption',
    code: 'Scenario 4',
    title: 'Transport Disruption',
    detail: 'Primary transit corridors unavailable into selected destinations.',
    defaultMultiplier: 1.15,
    defaultDelay: 3,
    defaultFacilities: ['FAC-A', 'FAC-F', 'FAC-H', 'FAC-L'],
  },
  {
    id: 'regional_demand_increase',
    code: 'Scenario 5',
    title: 'Regional Shortage Surge',
    detail: 'Simultaneous 2.2x hospital demand surge in targeted regional cluster.',
    defaultMultiplier: 2.2,
    defaultDelay: 2,
    defaultFacilities: ['FAC-A', 'FAC-D', 'FAC-F', 'FAC-H'],
  },
  {
    id: 'multiple_shortages',
    code: 'Scenario 6',
    title: 'Combined Multi-Crisis',
    detail: 'Concurrent 2.5x demand, +6d delay, stock shock, and route disruptions.',
    defaultMultiplier: 2.5,
    defaultDelay: 6,
    defaultFacilities: ['FAC-A', 'FAC-D', 'FAC-H', 'FAC-L'],
  },
];

const PHASES: SimulationTimelineStep['phase'][] = [
  'Before Crisis',
  'During Crisis',
  'After Intervention',
];

export function CrisisSimulatorView({
  overview,
  onRunSimulation,
  onReset,
  onNavigate,
  busy,
}: CrisisSimulatorViewProps) {
  const { digitalTwin } = overview;

  const [selectedScenario, setSelectedScenario] = useState<ScenarioType>(
    digitalTwin.activeScenario === 'baseline' ? 'pandemic_surge' : digitalTwin.activeScenario
  );
  const [demandMultiplier, setDemandMultiplier] = useState<number>(digitalTwin.demandMultiplier || 1.0);
  const [leadTimeDelay, setLeadTimeDelay] = useState<number>(digitalTwin.leadTimeDeltaDays || 0);
  const [affectedIds, setAffectedIds] = useState<string[]>(
    digitalTwin.affectedFacilityIds.length > 0
      ? digitalTwin.affectedFacilityIds
      : ['FAC-A', 'FAC-D', 'FAC-F', 'FAC-H']
  );

  // Digital Twin Time Controller state
  const [timelineIndex, setTimelineIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  useEffect(() => {
    setDemandMultiplier(digitalTwin.demandMultiplier);
    setLeadTimeDelay(digitalTwin.leadTimeDeltaDays);
    if (digitalTwin.affectedFacilityIds.length > 0) {
      setAffectedIds(digitalTwin.affectedFacilityIds);
    }
    setTimelineIndex((prev) =>
      digitalTwin.timeline.length === 0 ? 0 : Math.min(prev, digitalTwin.timeline.length - 1)
    );
  }, [
    digitalTwin.demandMultiplier,
    digitalTwin.leadTimeDeltaDays,
    digitalTwin.affectedFacilityIds,
    digitalTwin.timeline.length,
  ]);

  useEffect(() => {
    if (!isPlaying || digitalTwin.timeline.length <= 1) return;
    const id = window.setInterval(() => {
      setTimelineIndex((prev) => {
        if (prev >= digitalTwin.timeline.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900);
    return () => window.clearInterval(id);
  }, [isPlaying, digitalTwin.timeline.length]);

  const currentStep =
    digitalTwin.timeline[Math.min(timelineIndex, Math.max(0, digitalTwin.timeline.length - 1))] ??
    digitalTwin.timeline[0];

  const facilityMap = useMemo(
    () => new Map(overview.facilities.map((f) => [f.id, f])),
    [overview.facilities]
  );

  const activeTransfers = useMemo(
    () =>
      overview.proposals
        .filter((p) => p.status === 'Pending Approval' || p.status === 'Approved')
        .slice(0, 8),
    [overview.proposals]
  );

  const jumpToPhase = (phase: SimulationTimelineStep['phase']) => {
    setIsPlaying(false);
    const idx = digitalTwin.timeline.findIndex((s) => s.phase === phase);
    if (idx >= 0) setTimelineIndex(idx);
  };

  const handleSelectPreset = (sc: (typeof SCENARIOS)[number]) => {
    setSelectedScenario(sc.id);
    setDemandMultiplier(sc.defaultMultiplier);
    setLeadTimeDelay(sc.defaultDelay);
    setAffectedIds(sc.defaultFacilities);
  };

  const toggleFacility = (id: string) => {
    setAffectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleRun = () => {
    setIsPlaying(false);
    void onRunSimulation({
      scenario: selectedScenario,
      demandMultiplier,
      leadTimeDeltaDays: leadTimeDelay,
      affectedFacilityIds: affectedIds,
    });
  };

  const handlePlayToggle = () => {
    if (!isPlaying && timelineIndex >= digitalTwin.timeline.length - 1) {
      setTimelineIndex(0);
    }
    setIsPlaying((prev) => !prev);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Healthcare Supply Digital Twin · All Metrics Are Simulated Projections
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Interactive Digital Twin &amp; Counterfactual Engine
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">
            Configure shock scenarios, scrub through simulated crisis phases (Before Crisis &rarr; During Crisis &rarr; After Intervention), inspect live hospital inventory shifts, and compare four counterfactual strategies from identical starting stock.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B172B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Simulation
        </button>
      </div>

      {/* Interactive Digital Twin Time Controller & Live Hospital Network State */}
      {currentStep && (
        <div className="rounded-xl border border-cyan-500/40 bg-[#09182D]/95 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Timer className="h-4 w-4 text-cyan-400" />
              Simulation Time Controller · {digitalTwin.scenarioTitle}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {PHASES.map((phase) => {
                const active = currentStep.phase === phase;
                return (
                  <button
                    key={phase}
                    type="button"
                    onClick={() => jumpToPhase(phase)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap ${
                      active
                        ? phase === 'Before Crisis'
                          ? 'bg-cyan-500 text-slate-950 font-semibold'
                          : phase === 'During Crisis'
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-teal-500 text-slate-950 font-semibold'
                        : 'border border-slate-700 bg-[#071020] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {phase}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handlePlayToggle}
                className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? 'Pause Twin' : 'Animate Timeline'}
              </button>
            </div>
          </div>

          {/* Scrubber & Phase Telemetry */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-cyan-300">{currentStep.label}</span>
                <span className="text-slate-500">·</span>
                <span
                  className={`font-semibold ${
                    currentStep.phase === 'Before Crisis'
                      ? 'text-cyan-300'
                      : currentStep.phase === 'During Crisis'
                        ? 'text-amber-300'
                        : 'text-teal-300'
                  }`}
                >
                  {currentStep.phase}
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">{currentStep.eventNote}</span>
              </div>
              <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
                <span className="text-red-300">
                  No Action: {currentStep.noInterventionStockouts} stockouts
                </span>
                <span className="text-teal-300">
                  Combined AI: {currentStep.combinedInterventionStockouts} stockouts ·{' '}
                  {currentStep.networkCoveragePct}% coverage
                </span>
              </div>
            </div>

            <input
              type="range"
              aria-label="Digital twin simulation day scrubber"
              min={0}
              max={Math.max(0, digitalTwin.timeline.length - 1)}
              step={1}
              value={timelineIndex}
              onChange={(e) => {
                setIsPlaying(false);
                setTimelineIndex(Number(e.target.value));
              }}
              className="w-full accent-cyan-400 cursor-pointer"
            />

            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>Day -3 (Before Crisis)</span>
              <span>Day 0 (Crisis Trigger)</span>
              <span>Day +3..+14 (After Intervention)</span>
            </div>
          </div>

          {/* Live Facility Grid at Selected Simulated Day */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {currentStep.facilityStates.map((fs) => {
              const fac = facilityMap.get(fs.facilityId);
              const statusColor =
                fs.status === 'Critical'
                  ? 'border-red-500/45 bg-red-500/10'
                  : fs.status === 'Strained'
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : fs.status === 'Surplus'
                      ? 'border-cyan-500/40 bg-cyan-500/10'
                      : 'border-teal-500/35 bg-teal-500/10';
              const textColor =
                fs.status === 'Critical'
                  ? 'text-red-300'
                  : fs.status === 'Strained'
                    ? 'text-amber-300'
                    : fs.status === 'Surplus'
                      ? 'text-cyan-300'
                      : 'text-teal-300';
              return (
                <div key={fs.facilityId} className={`rounded-lg border p-2.5 text-xs ${statusColor}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-semibold text-slate-100">{fs.facilityCode}</span>
                    <span className={`font-semibold text-[11px] ${textColor}`}>{fs.status}</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400">
                    {fac?.city ?? fs.facilityId}
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-sm font-bold text-slate-50">
                      {fs.totalUnits.toLocaleString('en-IN')}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {fs.criticalCount > 0 ? `${fs.criticalCount} crit` : `+${fs.surplusUnits} surp`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Digital Twin Transfer Arcs */}
          <div className="rounded-lg border border-slate-800/90 bg-[#060D1A]/85 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-200">
                Active Transfer Connections ({activeTransfers.length} Coordinated Routes)
              </span>
              <span className="text-[11px] text-slate-400">
                {currentStep.phase === 'Before Crisis'
                  ? 'Pre-shock network buffers active'
                  : currentStep.phase === 'During Crisis'
                    ? 'Redistribution proposals dispatched to protect critical nodes'
                    : 'Delivered / approved transfers stabilizing target deficits'}
              </span>
            </div>
            {activeTransfers.length === 0 ? (
              <p className="text-xs text-slate-400">No pending or approved transfer connections active.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                {activeTransfers.map((tr) => (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0B172B]/80 px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-mono text-[11px] font-semibold text-cyan-300">
                        <span>{tr.sourceFacilityCode}</span>
                        <ArrowRight className="h-3 w-3 shrink-0" />
                        <span>{tr.destinationFacilityCode}</span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">{tr.medicineName}</div>
                    </div>
                    <div className="text-right font-mono shrink-0 tabular-nums">
                      <div className="text-slate-100 font-semibold">{tr.transferQuantity}</div>
                      <div
                        className={`text-[10px] ${
                          tr.status === 'Approved' ? 'text-teal-300' : 'text-amber-300'
                        }`}
                      >
                        {tr.status === 'Approved' ? 'Approved' : 'Proposed'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Simulation Control Panel */}
      <div className="rounded-xl border border-slate-800/90 bg-[#09182D]/90 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Sliders className="h-4 w-4 text-cyan-400" />
            Crisis Shock Configuration Panel
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleRun}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Run Simulation
            </button>
          </div>
        </div>

        {/* 6 Scenario Presets */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SCENARIOS.map((sc) => {
            const isSelected = selectedScenario === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                disabled={busy}
                onClick={() => handleSelectPreset(sc)}
                className={`rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-slate-800 bg-[#060D1A]/75 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-cyan-300">{sc.code}</span>
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Zap className="h-3 w-3 text-amber-400" />
                    {isSelected ? 'Selected' : 'Select Preset'}
                  </span>
                </div>
                <div className="mt-1 text-sm font-bold text-slate-100">{sc.title}</div>
                <div className="mt-1 text-xs text-slate-400">{sc.detail}</div>
              </button>
            );
          })}
        </div>

        {/* Tunable Parameters: Sliders + Affected Hospitals Multi-select */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 border-t border-slate-800 pt-4">
          <div className="lg:col-span-5 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="demand-mult" className="font-medium text-slate-200">
                  Demand Multiplier
                </label>
                <span className="font-mono font-semibold text-cyan-300 tabular-nums">
                  {demandMultiplier.toFixed(1)}x (+{Math.round((demandMultiplier - 1) * 100)}%)
                </span>
              </div>
              <input
                id="demand-mult"
                type="range"
                min={1.0}
                max={4.0}
                step={0.1}
                value={demandMultiplier}
                onChange={(e) => setDemandMultiplier(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                <span>1.0x (Baseline)</span>
                <span>2.5x (+150%)</span>
                <span>4.0x (+300%)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="lead-delay" className="font-medium text-slate-200">
                  Supplier Delivery Delay Offset
                </label>
                <span className="font-mono font-semibold text-amber-300 tabular-nums">
                  +{leadTimeDelay} days
                </span>
              </div>
              <input
                id="lead-delay"
                type="range"
                min={0}
                max={14}
                step={1}
                value={leadTimeDelay}
                onChange={(e) => setLeadTimeDelay(Number(e.target.value))}
                className="mt-2 w-full accent-amber-400"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono">
                <span>0d (Normal)</span>
                <span>+7d (Failure)</span>
                <span>+14d (Severe)</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-slate-200">
                Target Affected Hospitals ({affectedIds.length} / {overview.facilities.length} selected)
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setAffectedIds(overview.facilities.map((f) => f.id))}
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setAffectedIds(['FAC-A', 'FAC-D'])}
                  className="text-slate-400 hover:text-slate-200"
                >
                  Focus Delhi &amp; Patna
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {overview.facilities.map((fac) => {
                const checked = affectedIds.includes(fac.id);
                return (
                  <label
                    key={fac.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-cyan-500/50 bg-cyan-500/10 text-slate-100'
                        : 'border-slate-800 bg-[#060D1A]/70 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFacility(fac.id)}
                      className="accent-cyan-400"
                    />
                    <span className="truncate font-mono text-[11px]">{fac.code}</span>
                    <span className="truncate text-[11px] text-slate-400">{fac.city}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Counterfactual AI: WHAT IF WE DID NOTHING? */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/90 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <div className="text-xs font-semibold text-amber-300">
              Counterfactual Engine · Simulated Projections From Identical Starting Stock &amp; Demand ({digitalTwin.scenarioTitle})
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-50">
              WHAT IF WE DID NOTHING? (4-Strategy Discrete-Time Comparison)
            </h2>
            <p className="mt-1 text-xs text-slate-300 leading-relaxed max-w-4xl">
              {digitalTwin.whatIfNothingNarrative}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('redistribution')}
            className="rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 whitespace-nowrap"
          >
            Inspect {overview.kpis.pendingTransferProposals} AI Proposals &rarr;
          </button>
        </div>

        {/* 4-Strategy Complete Comparison Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Intervention Strategy (Simulated)</th>
                <th className="py-2.5 pr-3 font-medium text-right">Stockouts</th>
                <th className="py-2.5 pr-3 font-medium text-right">Hospitals</th>
                <th className="py-2.5 pr-3 font-medium text-right">Unmet Demand</th>
                <th className="py-2.5 pr-3 font-medium text-right">Expiring Inv.</th>
                <th className="py-2.5 pr-3 font-medium text-right">Transfer Qty</th>
                <th className="py-2.5 pr-3 font-medium text-right">Procurement Req.</th>
                <th className="py-2.5 pr-3 font-medium text-right">Est. Wastage</th>
                <th className="py-2.5 font-medium text-right">Remaining Safety Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {digitalTwin.counterfactuals.map((c) => {
                const isBest = c.strategy === 'Combined AI Strategy';
                const isWorst = c.strategy === 'No Intervention';
                return (
                  <tr
                    key={c.strategy}
                    className={isBest ? 'bg-teal-500/10' : isWorst ? 'bg-red-500/5' : 'hover:bg-slate-900/40'}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-100">{c.strategy}</td>
                    <td
                      className={`py-2.5 pr-3 text-right font-mono font-semibold tabular-nums ${
                        c.projectedStockouts === 0 ? 'text-teal-300' : 'text-red-400'
                      }`}
                    >
                      {c.projectedStockouts}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-slate-200 tabular-nums">
                      {c.criticalFacilitiesAffected}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-amber-300 tabular-nums">
                      {c.unmetDemandUnits.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                      {c.expiringInventoryUnits.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-cyan-200 tabular-nums">
                      {c.transferUnits.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-cyan-300 tabular-nums">
                      {c.procurementRequiredUnits.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                      {c.estimatedWasteUnits.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 text-right font-mono text-teal-300 tabular-nums">
                      {c.remainingSafetyStockUnits.toLocaleString('en-IN')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts: 4-Strategy Visual Comparison + 14-Day Decision Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Strategy Comparison (Simulated Projections)
            </h3>
            <p className="text-xs text-slate-400">
              Projected stockouts and affected facilities across all 4 intervention strategies
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={digitalTwin.counterfactuals} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="strategy" stroke="#94A3B8" fontSize={10} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="projectedStockouts" name="Projected Stockout Events" fill="#EF4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="criticalFacilitiesAffected" name="Facilities Affected" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Complete Simulated Timeline (Day -3 to Day +14)
            </h3>
            <p className="text-xs text-slate-400">
              Click any step below to jump the Digital Twin time controller directly to that simulated day
            </p>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={digitalTwin.timeline} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={10} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#070F1E',
                    borderColor: '#1E293B',
                    color: '#F1F5F9',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="noInterventionStockouts"
                  name="No Intervention"
                  stroke="#EF4444"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="combinedInterventionStockouts"
                  name="Combined AI Strategy"
                  stroke="#14B8A6"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {digitalTwin.timeline.map((step, idx) => (
              <button
                key={step.day}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setTimelineIndex(idx);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left transition-colors ${
                  idx === timelineIndex
                    ? 'border-cyan-500/60 bg-cyan-500/15'
                    : 'border-slate-800/70 bg-[#071020] hover:border-slate-700'
                }`}
              >
                <span className="font-mono text-cyan-300 shrink-0">{step.label}</span>
                <span className="text-slate-300 truncate">{step.eventNote}</span>
                <span className="font-mono text-teal-300 shrink-0 tabular-nums">
                  {step.networkCoveragePct}% cov
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

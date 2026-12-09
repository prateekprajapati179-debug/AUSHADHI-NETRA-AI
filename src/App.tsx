import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Brain,
  Building2,
  ClockAlert,
  Cpu,
  DatabaseBackup,
  FileCode2,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  Menu,
  Mic,
  Network,
  Pill,
  Play,
  Radar,
  RotateCcw,
  ShieldCheck,
  ShieldPlus,
  ShoppingCart,
  Siren,
  X,
} from 'lucide-react';
import type {
  AuthSessionUser,
  BlackoutMode,
  ButterflyShockType,
  EquityPriorityConfig,
  EvidenceVaultChainStatus,
  NetworkOverview,
  OutbreakType,
  RescueMissionSession,
  RescuePlanStrategyId,
  ScenarioType,
} from '../shared/types';
import {
  confirmProposalReceiptApi,
  createPurchaseOrder,
  fetchAuthStatus,
  fetchHealth,
  fetchOverview,
  quarantineOrReleaseBatchApi,
  reconcileTruthCountApi,
  resetSimulation,
  reviewProposal,
  runBlackoutSimulationApi,
  runButterflyEffectApi,
  runDigitalTwin,
  runNationalEmergencyApi,
  setApiAuthToken,
  setLiveDemoStepApi,
  simulateOutbreakApi,
  simulateRouteDisasterApi,
  stageRescuePlanApi,
  startLiveDemo,
  startNationalCrisisMissionApi,
  triggerLiveDemoSurgeApi,
  updateEquityWeightsApi,
  verifyLedgerIntegrityApi,
  type SystemHealthStatus,
} from './api';
import { LiveDemoBar, type NavTab } from './components/LiveDemoBar';
import { AuthAccessModal } from './components/AuthAccessModal';
import { CrisisMissionModal } from './components/CrisisMissionModal';
import { CommandCenterView } from './views/CommandCenterView';
import { ProofRescueNetworkView } from './views/ProofRescueNetworkView';
import { RescueIntelligenceNetworkView } from './views/RescueIntelligenceNetworkView';
import { InventoryTruthView } from './views/InventoryTruthView';
import { HospitalNetworkView } from './views/HospitalNetworkView';
import { MedicineIntelligenceView } from './views/MedicineIntelligenceView';
import { PredictiveRiskRadarView } from './views/PredictiveRiskRadarView';
import { ExpiryRescueView } from './views/ExpiryRescueView';
import { SmartRedistributionView } from './views/SmartRedistributionView';
import { ProcurementPlannerView } from './views/ProcurementPlannerView';
import { CrisisSimulatorView } from './views/CrisisSimulatorView';
import { AiDecisionIntelligenceView } from './views/AiDecisionIntelligenceView';
import { HindiVoicePhcView } from './views/HindiVoicePhcView';
import { ValidationLabView } from './views/ValidationLabView';
import { ImpactAnalyticsView } from './views/ImpactAnalyticsView';
import { SecurityBackupsView } from './views/SecurityBackupsView';
import { ArchitectureMethodologyView } from './views/ArchitectureMethodologyView';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Command Center', icon: LayoutDashboard },
  { id: 'truth-engine', label: 'Inventory Truth Engine', icon: ShieldPlus },
  { id: 'proof-network', label: 'Proof-Carrying Network', icon: ShieldCheck },
  { id: 'rescue-network', label: 'Rescue Intelligence Network', icon: Network },
  { id: 'network', label: 'Hospital Network', icon: Building2 },
  { id: 'medicines', label: 'Medicine Intelligence', icon: Pill },
  { id: 'risk-radar', label: 'Predictive Risk Radar', icon: Radar },
  { id: 'expiry-rescue', label: 'Expiry Rescue Intelligence', icon: ClockAlert },
  { id: 'redistribution', label: 'Smart Redistribution', icon: ArrowLeftRight },
  { id: 'procurement', label: 'AI Procurement Planner', icon: ShoppingCart },
  { id: 'simulator', label: 'Crisis Simulator', icon: Cpu },
  { id: 'ai-decision', label: 'AI Decision Intelligence', icon: Brain },
  { id: 'voice-phc', label: 'Hindi Voice PHC', icon: Mic },
  { id: 'validation-lab', label: 'Impact Validation Lab', icon: FlaskConical },
  { id: 'analytics', label: 'Impact Analytics', icon: BarChart3 },
  { id: 'security-backups', label: 'Security & Backups', icon: DatabaseBackup },
  { id: 'architecture', label: 'Architecture & Impact', icon: FileCode2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [overview, setOverview] = useState<NetworkOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [focusedRiskPair, setFocusedRiskPair] = useState<{
    facilityId: string;
    medicineId: string;
  }>({ facilityId: 'FAC-A', medicineId: 'MED-X' });

  // Operator Auth Session (Bearer token stored exclusively in JS memory via setApiAuthToken)
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReasonPrompt, setAuthReasonPrompt] = useState<string | null>(null);

  // Backend System Health status (verified against /api/health)
  const [systemHealth, setSystemHealth] = useState<SystemHealthStatus | null>(null);

  // Interactive National Crisis Mission Modal state
  const [crisisMission, setCrisisMission] = useState<RescueMissionSession | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 5200);
  }, []);

  const promptAuth = useCallback((reason?: string) => {
    setAuthReasonPrompt(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const handleAuthErrorIfNeeded = useCallback(
    (err: any, fallbackActionLabel: string) => {
      if (err?.status === 401 || err?.status === 403) {
        if (err?.status === 401) {
          setApiAuthToken(null);
          setAuthUser(null);
        }
        promptAuth(err?.message || `Operator authorization required for ${fallbackActionLabel}.`);
        return true;
      }
      return false;
    },
    [promptAuth]
  );

  const refreshAuthStatus = useCallback(async () => {
    try {
      const st = await fetchAuthStatus();
      setNeedsAdminSetup(st.needsAdminSetup);
      setEnvAdminConfigured(st.envAdminConfigured);
      setAuthUser(st.user);
    } catch {
      // Ignore auth status fetch failures if server restarting
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const [data, health] = await Promise.all([
        fetchOverview(),
        fetchHealth().catch(() => null),
      ]);
      setOverview(data);
      if (health) setSystemHealth(health);
    } catch (err: any) {
      setError(err?.message || 'Failed to load network intelligence');
      const health = await fetchHealth().catch(() => null);
      if (health) setSystemHealth(health);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void refreshAuthStatus();
  }, [loadData, refreshAuthStatus]);

  const handleAuthenticated = (user: AuthSessionUser, token: string) => {
    setApiAuthToken(token);
    setAuthUser(user);
    setNeedsAdminSetup(false);
    setAuthReasonPrompt(null);
    showToast(`Signed in as ${user.displayName} (${user.role}).`);
  };

  const handleLogout = () => {
    setApiAuthToken(null);
    setAuthUser(null);
    showToast('Signed out of operator session.');
  };

  const handleStartLiveDemo = async () => {
    setBusy(true);
    try {
      const res = await startLiveDemo();
      setOverview(res.overview);
      setActiveTab('overview');
      setFocusedRiskPair({ facilityId: 'FAC-A', medicineId: 'MED-X' });
      showToast('JUDGE MODE launched: 10-step Medicine X crisis walkthrough active.');
    } catch (err: any) {
      showToast(err?.message || 'Could not start Judge Mode.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartCrisisMission = async () => {
    setBusy(true);
    try {
      const res = await startNationalCrisisMissionApi();
      setOverview(res.overview);
      setCrisisMission(res.mission);
      showToast(`National Medicine Crisis Mission ${res.mission.missionId} launched.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not start National Crisis Mission.');
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerDemoSurge = async () => {
    setBusy(true);
    try {
      const res = await triggerLiveDemoSurgeApi();
      setOverview(res.overview);
      setFocusedRiskPair({ facilityId: 'FAC-A', medicineId: 'MED-X' });
      showToast('Demand surge triggered (+80% at FAC-A & FAC-C). Shortage radar updated.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to trigger demand surge.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const res = await resetSimulation();
      setOverview(res.overview);
      setCrisisMission(null);
      showToast('Simulation reset to clean national baseline.');
    } catch (err: any) {
      showToast(err?.message || 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetDemoStep = async (step: number) => {
    setBusy(true);
    try {
      const res = await setLiveDemoStepApi(step);
      setOverview(res.overview);
    } catch (err: any) {
      showToast(err?.message || 'Could not update demo step.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewProposal = async (
    id: string,
    decision: 'Approved' | 'Rejected' | 'Cancelled'
  ) => {
    setBusy(true);
    try {
      const res = await reviewProposal(id, decision);
      setOverview(res.overview);
      showToast(res.message);
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, `Proposal ${decision}`)) {
        showToast(err?.message || 'Failed to review proposal.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReceipt = async (id: string) => {
    setBusy(true);
    try {
      const res = await confirmProposalReceiptApi(id);
      setOverview(res.overview);
      showToast(res.message);
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, 'Delivery Receipt Confirmation')) {
        showToast(err?.message || 'Failed to confirm receipt.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRunSimulation = async (params: {
    scenario: ScenarioType;
    demandMultiplier: number;
    leadTimeDeltaDays: number;
    affectedFacilityIds: string[];
  }) => {
    setBusy(true);
    try {
      const res = await runDigitalTwin(params);
      setOverview(res.overview);
      showToast(`Digital Twin updated: ${res.overview.digitalTwin.scenarioTitle}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to run Digital Twin simulation.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateOutbreak = async (outbreakType: OutbreakType, multiplier?: number) => {
    setBusy(true);
    try {
      const res = await simulateOutbreakApi({ outbreakType, severityMultiplier: multiplier });
      setOverview(res.overview);
      showToast(`Outbreak Forecaster updated: ${res.overview.outbreakState.label}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update outbreak forecast.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateRouteDisaster = async (
    routeId: string,
    disasterType: 'Flood' | 'Road Block' | 'Cold-Van Fault' | 'Restore'
  ) => {
    setBusy(true);
    try {
      const res = await simulateRouteDisasterApi({ routeId, disasterType });
      setOverview(res.overview);
      showToast(res.message);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update corridor status.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePo = async (facilityId: string, medicineId: string, quantity: number) => {
    setBusy(true);
    try {
      const res = await createPurchaseOrder(facilityId, medicineId, quantity);
      setOverview(res.overview);
      showToast(res.message);
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, 'Purchase Order Authorization')) {
        showToast(err?.message || 'Failed to create purchase order.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRunBlackout = async (mode: BlackoutMode) => {
    setBusy(true);
    try {
      const res = await runBlackoutSimulationApi(mode);
      setOverview(res.overview);
      showToast(`Blackout predictor updated: ${res.blackout.modeLabel}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to compute blackout impact.');
    } finally {
      setBusy(false);
    }
  };

  const handleStageRescuePlan = async (strategyId: RescuePlanStrategyId) => {
    setBusy(true);
    try {
      const res = await stageRescuePlanApi(strategyId);
      setOverview(res.overview);
      showToast(res.message);
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, 'Rescue Mission Staging')) {
        showToast(err?.message || 'Failed to stage rescue plan.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRunButterfly = async (shocks: ButterflyShockType[]) => {
    setBusy(true);
    try {
      const res = await runButterflyEffectApi(shocks);
      setOverview(res.overview);
      showToast(`Butterfly Cascade updated: ${res.butterfly.shockSummary}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to compute cascading butterfly effect.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunEmergency = async (crises: ButterflyShockType[]) => {
    setBusy(true);
    try {
      const res = await runNationalEmergencyApi(crises);
      setOverview(res.overview);
      showToast(
        `National Emergency stress test evaluated across 5 strategies (${res.emergency.severityLabel}).`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to execute National Emergency Mode.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuarantineOrReleaseBatch = async (
    batchId: string,
    action: 'Quarantine' | 'ReleaseQA',
    reason: string
  ): Promise<{ ok: boolean; message: string }> => {
    setBusy(true);
    try {
      const res = await quarantineOrReleaseBatchApi(batchId, action, reason);
      setOverview(res.overview);
      showToast(res.message);
      return { ok: true, message: res.message };
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, `Batch ${action}`)) {
        showToast(err?.message || 'Batch QA status update failed.');
      }
      return { ok: false, message: err?.message || 'Batch QA status update failed.' };
    } finally {
      setBusy(false);
    }
  };

  const handleReconcileTruthCount = async (params: {
    facilityId: string;
    medicineId: string;
    physicalQty: number;
    notes?: string;
  }): Promise<{ ok: boolean; message: string }> => {
    setBusy(true);
    try {
      const res = await reconcileTruthCountApi(params);
      setOverview(res.overview);
      showToast(res.message);
      return { ok: true, message: res.message };
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, 'Physical Cycle-Count Reconciliation')) {
        showToast(err?.message || 'Reconciliation failed.');
      }
      return { ok: false, message: err?.message || 'Reconciliation failed.' };
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateEquityWeights = async (weights: Partial<EquityPriorityConfig>) => {
    setBusy(true);
    try {
      const res = await updateEquityWeightsApi(weights);
      setOverview(res.overview);
      showToast(
        `Rural & Equity priority weights updated (Remoteness ${res.config.remotenessWeightPct}%, Rural Bonus ${res.config.ruralBonusMultiplier}x).`
      );
    } catch (err: any) {
      if (!handleAuthErrorIfNeeded(err, 'Equity Weight Update')) {
        showToast(err?.message || 'Failed to update equity weights.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyLedger = async (): Promise<EvidenceVaultChainStatus | null> => {
    try {
      const status = await verifyLedgerIntegrityApi();
      showToast(
        status.valid
          ? `Hash chain verified intact across ${status.totalCommittedRecords} committed audit entries.`
          : `Hash chain break detected at sequence #${status.brokenAtSeq}.`
      );
      return status;
    } catch (err: any) {
      showToast(err?.message || 'Failed to verify audit ledger.');
      return null;
    }
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#060D1A] text-slate-100">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/90 bg-[#070F1E]">
        <div className="flex items-center gap-2.5 border-b border-slate-800/90 px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="font-display text-sm font-bold tracking-tight text-slate-50">
              AUSHADHI NETRA AI
            </div>
            <div className="text-[11px] text-slate-400">Predict · Rescue · Protect</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/35'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/90 p-4 text-[11px] text-slate-400 space-y-2">
          <div>Predict Shortages. Rescue Supplies.</div>
          <div className="text-slate-500">
            Protect Healthcare · Truth-Verified SQLite Network
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-[#070F1E] border-r border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
              <span className="font-display text-sm font-bold text-slate-50">
                AUSHADHI NETRA AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                      active
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/35'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-[260px]">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-800/90 bg-[#060D1A]/90 px-4 py-3 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
              <span className="font-semibold text-slate-200 whitespace-nowrap">
                Aushadhi Netra AI
              </span>
              <span>/</span>
              <span className="text-cyan-300 font-medium truncate">
                {activeNavMeta.label}
              </span>
            </div>
          </div>

          <div className="hidden 2xl:block text-[11px] text-slate-400 whitespace-nowrap">
            Predict Shortages · Rescue Supplies · Protect Healthcare
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => promptAuth()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap ${
                authUser
                  ? 'border-teal-500/45 bg-teal-500/10 text-teal-300'
                  : 'border-amber-500/45 bg-amber-500/10 text-amber-300'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {authUser
                  ? `${authUser.username} (${authUser.role})`
                  : needsAdminSetup
                    ? 'Claim Admin'
                    : 'Operator Sign-In'}
              </span>
            </button>

            {overview &&
              (overview.digitalTwin.liveDemoMode ||
                overview.digitalTwin.activeScenario !== 'baseline' ||
                overview.outbreakState.activeOutbreak !== 'none') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B172B] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>
              )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartCrisisMission()}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-red-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Siren className="h-3.5 w-3.5" />
              Crisis Mission
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleStartLiveDemo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Judge Mode
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
          {toast && (
            <div className="mb-4 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-medium text-cyan-200">
              {toast}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl bg-[#0B172B]" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="h-28 animate-pulse rounded-xl bg-[#0B172B]" />
                <div className="h-28 animate-pulse rounded-xl bg-[#0B172B]" />
                <div className="h-28 animate-pulse rounded-xl bg-[#0B172B]" />
                <div className="h-28 animate-pulse rounded-xl bg-[#0B172B]" />
              </div>
              <div className="h-80 animate-pulse rounded-xl bg-[#0B172B]" />
            </div>
          ) : error || !overview ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-sm text-red-200 space-y-3">
              <div className="font-semibold">Unable to load intelligence engine</div>
              <p className="text-xs text-red-300 leading-relaxed">{error}</p>
              <div className="rounded-lg border border-red-500/30 bg-[#060D1A]/70 p-3 text-xs text-slate-300 space-y-1">
                <div>
                  <span className="text-slate-400">Backend API Health: </span>
                  <span className="font-mono text-cyan-300">
                    {systemHealth
                      ? `Connected (${systemHealth.environment}, ${systemHealth.database.facilities} nodes)`
                      : 'Unreachable (/api/overview or /api/health returned non-JSON or timed out)'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  If running on Vercel, confirm `/api/[...path].ts`, `/api/index.ts`, and `vercel.json` are deployed with Node 22.x runtime enabled.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadData();
                  void refreshAuthStatus();
                }}
                className="rounded-lg bg-red-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-400"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              <LiveDemoBar
                overview={overview}
                onSetStep={handleSetDemoStep}
                onNavigate={setActiveTab}
                onTriggerSurge={() => void handleTriggerDemoSurge()}
                onReplayDemo={() => void handleStartLiveDemo()}
                onReviewDemoTransfer={(id, dec) => void handleReviewProposal(id, dec)}
                onReset={() => void handleReset()}
                busy={busy}
              />

              {activeTab === 'overview' && (
                <CommandCenterView
                  overview={overview}
                  onNavigate={setActiveTab}
                  onSelectPrediction={(facilityId, medicineId) =>
                    setFocusedRiskPair({ facilityId, medicineId })
                  }
                  onStartLiveDemo={() => void handleStartLiveDemo()}
                  onStartCrisisMission={() => void handleStartCrisisMission()}
                  busy={busy}
                />
              )}
              {activeTab === 'truth-engine' && (
                <InventoryTruthView
                  overview={overview}
                  onReconcilePhysicalCount={handleReconcileTruthCount}
                  busy={busy}
                />
              )}
              {activeTab === 'proof-network' && (
                <ProofRescueNetworkView
                  overview={overview}
                  onRunButterfly={handleRunButterfly}
                  onRunEmergency={handleRunEmergency}
                  onQuarantineOrReleaseBatch={handleQuarantineOrReleaseBatch}
                  onVerifyLedger={handleVerifyLedger}
                  onNavigate={setActiveTab}
                  busy={busy}
                />
              )}
              {activeTab === 'rescue-network' && (
                <RescueIntelligenceNetworkView
                  overview={overview}
                  onRunBlackout={handleRunBlackout}
                  onStagePlan={handleStageRescuePlan}
                  onNavigate={setActiveTab}
                  busy={busy}
                />
              )}
              {activeTab === 'network' && (
                <HospitalNetworkView
                  overview={overview}
                  onSimulateRouteDisaster={handleSimulateRouteDisaster}
                  busy={busy}
                />
              )}
              {activeTab === 'medicines' && (
                <MedicineIntelligenceView
                  overview={overview}
                  onQuarantineOrReleaseBatch={handleQuarantineOrReleaseBatch}
                  busy={busy}
                />
              )}
              {activeTab === 'risk-radar' && (
                <PredictiveRiskRadarView
                  overview={overview}
                  initialFacilityId={focusedRiskPair.facilityId}
                  initialMedicineId={focusedRiskPair.medicineId}
                  onSimulateOutbreak={handleSimulateOutbreak}
                  busy={busy}
                />
              )}
              {activeTab === 'expiry-rescue' && (
                <ExpiryRescueView overview={overview} onNavigate={setActiveTab} />
              )}
              {activeTab === 'redistribution' && (
                <SmartRedistributionView
                  overview={overview}
                  onReviewProposal={handleReviewProposal}
                  onConfirmReceipt={handleConfirmReceipt}
                  onUpdateEquityWeights={handleUpdateEquityWeights}
                  busy={busy}
                />
              )}
              {activeTab === 'procurement' && (
                <ProcurementPlannerView
                  overview={overview}
                  onCreatePo={handleCreatePo}
                  busy={busy}
                />
              )}
              {activeTab === 'simulator' && (
                <CrisisSimulatorView
                  overview={overview}
                  onRunSimulation={handleRunSimulation}
                  onReset={handleReset}
                  onNavigate={setActiveTab}
                  busy={busy}
                />
              )}
              {activeTab === 'ai-decision' && (
                <AiDecisionIntelligenceView overview={overview} onNavigate={setActiveTab} />
              )}
              {activeTab === 'voice-phc' && (
                <HindiVoicePhcView
                  overview={overview}
                  onOverviewUpdated={setOverview}
                  onAuthRequired={(reason) => promptAuth(reason)}
                  busy={busy}
                />
              )}
              {activeTab === 'validation-lab' && <ValidationLabView overview={overview} />}
              {activeTab === 'analytics' && <ImpactAnalyticsView overview={overview} />}
              {activeTab === 'security-backups' && (
                <SecurityBackupsView
                  currentUser={authUser}
                  onOpenAuthModal={(reason) => promptAuth(reason)}
                  onOverviewUpdated={setOverview}
                  busy={busy}
                />
              )}
              {activeTab === 'architecture' && (
                <ArchitectureMethodologyView overview={overview} onNavigate={setActiveTab} />
              )}
            </>
          )}
        </main>
      </div>

      <AuthAccessModal
        open={authModalOpen}
        needsAdminSetup={needsAdminSetup}
        envAdminConfigured={envAdminConfigured}
        currentUser={authUser}
        reasonPrompt={authReasonPrompt}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onLogout={handleLogout}
      />

      {overview && (
        <CrisisMissionModal
          mission={crisisMission}
          overview={overview}
          busy={busy}
          onClose={() => setCrisisMission(null)}
          onApprovePrimary={(id) => handleReviewProposal(id, 'Approved')}
          onConfirmReceipt={(id) => handleConfirmReceipt(id)}
          onNavigate={setActiveTab}
        />
      )}
    </div>
  );
}

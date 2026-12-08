import type {
  AuthRole,
  AuthSessionUser,
  BackupSnapshotMeta,
  BlackoutMode,
  BlackoutSimulationResult,
  ButterflyCascadeResult,
  ButterflyShockType,
  EquityPriorityConfig,
  EvidenceVaultChainStatus,
  NationalEmergencyResult,
  NetworkOverview,
  OutbreakType,
  PhcVoiceTransactionRecord,
  QrScanVerificationResult,
  RescueMissionSession,
  RescuePlanStrategyId,
  ScenarioType,
  VoiceCommandParseResult,
} from '../shared/types';

// Keep operator session Bearer token strictly in memory (never localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getApiAuthToken(): string | null {
  return inMemoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  return headers;
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data?.code);
  }
  return data as T;
}

export async function fetchOverview(): Promise<NetworkOverview> {
  const res = await fetch('/api/overview', { headers: authHeaders() });
  return handleJson<NetworkOverview>(res);
}

// --- Security & Operator Auth ---
export async function fetchAuthStatus(): Promise<{
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  user: AuthSessionUser | null;
}> {
  const res = await fetch('/api/auth/status', { headers: authHeaders() });
  return handleJson(res);
}

export async function claimInitialAdminApi(params: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ user: AuthSessionUser; token: string }> {
  const res = await fetch('/api/auth/claim-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function loginOperatorApi(params: {
  username: string;
  password: string;
}): Promise<{ user: AuthSessionUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function fetchOperatorUsersApi(): Promise<{
  users: (AuthSessionUser & { createdAt: string })[];
}> {
  const res = await fetch('/api/auth/users', { headers: authHeaders() });
  return handleJson(res);
}

export async function createOperatorUserApi(params: {
  username: string;
  displayName: string;
  role: AuthRole;
  password: string;
}): Promise<{ user: AuthSessionUser; users: (AuthSessionUser & { createdAt: string })[] }> {
  const res = await fetch('/api/auth/users', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

// --- Transfer Governance & Proof-of-Rescue Delivery ---
export async function reviewProposal(
  id: string,
  decision: 'Approved' | 'Rejected' | 'Cancelled'
): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch(`/api/proposals/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ decision }),
  });
  return handleJson(res);
}

export async function confirmProposalReceiptApi(
  id: string,
  receiverName?: string,
  outcomeNote?: string
): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch(`/api/proposals/${encodeURIComponent(id)}/confirm-receipt`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ receiverName, outcomeNote }),
  });
  return handleJson(res);
}

// --- Simulators, Outbreaks & National Crisis Mission ---
export async function triggerScenario(scenario: ScenarioType): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/simulator/scenario', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ scenario }),
  });
  return handleJson(res);
}

export async function runDigitalTwin(params: {
  scenario: ScenarioType;
  demandMultiplier?: number;
  leadTimeDeltaDays?: number;
  affectedFacilityIds?: string[];
}): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/simulator/run', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function simulateOutbreakApi(params: {
  outbreakType: OutbreakType;
  severityMultiplier?: number;
  affectedStates?: string[];
  affectedMedicineIds?: string[];
}): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/outbreak/simulate', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function simulateRouteDisasterApi(params: {
  routeId: string;
  disasterType: 'Flood' | 'Road Block' | 'Cold-Van Fault' | 'Restore';
}): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch('/api/routes/disaster-sim', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function startNationalCrisisMissionApi(): Promise<{
  mission: RescueMissionSession;
  overview: NetworkOverview;
}> {
  const res = await fetch('/api/rescue-mission/start', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function startLiveDemo(): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/simulator/live-demo/start', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function setLiveDemoStepApi(step: number): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/simulator/live-demo/step', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ step }),
  });
  return handleJson(res);
}

export async function triggerLiveDemoSurgeApi(): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/simulator/live-demo/surge', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function resetSimulation(): Promise<{ overview: NetworkOverview }> {
  const res = await fetch('/api/simulator/reset', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function createPurchaseOrder(
  facilityId: string,
  medicineId: string,
  quantity: number
): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch('/api/procurement/create-po', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ facilityId, medicineId, quantity }),
  });
  return handleJson(res);
}

export async function askAssistant(question: string): Promise<{
  answer: string;
  engineLabel: string;
  citedRecords: { label: string; value: string }[];
}> {
  const res = await fetch('/api/assistant/ask', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ question }),
  });
  return handleJson(res);
}

export async function fetchAuditLogs(): Promise<{
  logs: { id: number; action: string; actor: string; details: string; created_at: string }[];
}> {
  const res = await fetch('/api/audit-logs', { headers: authHeaders() });
  return handleJson(res);
}

export async function runBlackoutSimulationApi(
  mode: BlackoutMode
): Promise<{ blackout: BlackoutSimulationResult; overview: NetworkOverview }> {
  const res = await fetch('/api/rescue-network/blackout', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ mode }),
  });
  return handleJson(res);
}

export async function stageRescuePlanApi(
  strategyId: RescuePlanStrategyId
): Promise<{ message: string; stagedCount: number; overview: NetworkOverview }> {
  const res = await fetch('/api/rescue-network/stage', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ strategyId }),
  });
  return handleJson(res);
}

export async function runButterflyEffectApi(
  shocks: ButterflyShockType[]
): Promise<{ butterfly: ButterflyCascadeResult; overview: NetworkOverview }> {
  const res = await fetch('/api/proof-network/butterfly', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ shocks }),
  });
  return handleJson(res);
}

export async function runNationalEmergencyApi(
  crises: ButterflyShockType[]
): Promise<{ emergency: NationalEmergencyResult; overview: NetworkOverview }> {
  const res = await fetch('/api/proof-network/emergency', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ crises }),
  });
  return handleJson(res);
}

export async function scanPassportQrApi(payload: string): Promise<QrScanVerificationResult> {
  const res = await fetch(`/api/passports/scan?payload=${encodeURIComponent(payload)}`, {
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function quarantineOrReleaseBatchApi(
  batchId: string,
  action: 'Quarantine' | 'ReleaseQA',
  reason: string
): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch(`/api/batches/${encodeURIComponent(batchId)}/quarantine`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action, reason }),
  });
  return handleJson(res);
}

export async function updateEquityWeightsApi(
  weights: Partial<EquityPriorityConfig> & { reviewer?: string }
): Promise<{ config: EquityPriorityConfig; overview: NetworkOverview }> {
  const res = await fetch('/api/equity-weights', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(weights),
  });
  return handleJson(res);
}

export async function verifyLedgerIntegrityApi(): Promise<EvidenceVaultChainStatus> {
  const res = await fetch('/api/proof-network/verify-ledger', { headers: authHeaders() });
  return handleJson(res);
}

// --- Truth Engine Physical Reconciliation ---
export async function reconcileTruthCountApi(params: {
  facilityId: string;
  medicineId: string;
  physicalQty: number;
  notes?: string;
}): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch('/api/truth-engine/reconcile', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

// --- Hindi Voice & Offline PHC Assistant ---
export async function parseVoicePhcApi(params: {
  transcript: string;
  defaultFacilityId?: string;
  clientTxId?: string;
}): Promise<{ parsed: VoiceCommandParseResult }> {
  const res = await fetch('/api/voice-phc/parse', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function commitVoicePhcApi(params: {
  clientTxId: string;
  facilityId: string;
  medicineId: string;
  action: 'RECEIVE' | 'ISSUE' | 'STOCK_CHECK' | 'QUARANTINE';
  quantity: number;
  rawTranscript: string;
  language: string;
}): Promise<{
  duplicateBlocked: boolean;
  message: string;
  tx?: PhcVoiceTransactionRecord;
  overview: NetworkOverview;
}> {
  const res = await fetch('/api/voice-phc/commit', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

export async function fetchVoiceHistoryApi(): Promise<{ transactions: PhcVoiceTransactionRecord[] }> {
  const res = await fetch('/api/voice-phc/history', { headers: authHeaders() });
  return handleJson(res);
}

// --- SQLite Snapshots & Restore ---
export async function createBackupSnapshotApi(): Promise<{
  snapshot: BackupSnapshotMeta;
  backups: BackupSnapshotMeta[];
}> {
  const res = await fetch('/api/security/backup', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleJson(res);
}

export async function listBackupSnapshotsApi(): Promise<{ backups: BackupSnapshotMeta[] }> {
  const res = await fetch('/api/security/backups', { headers: authHeaders() });
  return handleJson(res);
}

export async function restoreBackupSnapshotApi(
  filename: string
): Promise<{ message: string; overview: NetworkOverview }> {
  const res = await fetch('/api/security/restore', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ filename }),
  });
  return handleJson(res);
}

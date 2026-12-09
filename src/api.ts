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
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface SystemHealthStatus {
  ok: boolean;
  service: string;
  date: string;
  environment: string;
  storageMode: string;
  database: {
    connected: boolean;
    facilities: number;
    medicines: number;
    batches: number;
  };
  gemini: {
    configured: boolean;
    model: string;
    mode: string;
  };
  dataNature: string;
}

export interface AssistantAskReply {
  answer: string;
  engineLabel: string;
  mode?: 'gemini' | 'deterministic-fallback';
  dataSource?: string;
  fallbackReason?: string;
  simulatedNotice?: string;
  citedRecords: { label: string; value: string }[];
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(extra ?? {}),
  };
  if (inMemoryAuthToken) {
    headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  return headers;
}

export function parseJsonResponseText<T>(
  res: { ok: boolean; status: number; headers: { get(name: string): string | null } },
  rawText: string,
  url: string
): T {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const trimmed = rawText.trim();
  const looksLikeJson = trimmed.startsWith('{') || trimmed.startsWith('[');

  let parsed: any = null;
  if (trimmed && (contentType.includes('application/json') || looksLikeJson)) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new ApiError(
        `Received malformed JSON from ${url} (HTTP ${res.status}).`,
        res.status,
        'MALFORMED_JSON'
      );
    }
  }

  if (!res.ok) {
    if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string') {
      throw new ApiError(parsed.error, res.status, parsed.code);
    }
    const snippet = trimmed.slice(0, 120).replace(/\s+/g, ' ');
    throw new ApiError(
      `API request to ${url} failed (HTTP ${res.status}, content-type: ${contentType || 'unknown'}). Backend API may not be reachable or returned non-JSON: "${snippet}"`,
      res.status,
      'NON_JSON_ERROR_RESPONSE'
    );
  }

  if (!trimmed) {
    throw new ApiError(
      `API endpoint ${url} returned an empty response body (HTTP ${res.status}).`,
      res.status,
      'EMPTY_RESPONSE'
    );
  }

  if (!parsed || (!contentType.includes('application/json') && !looksLikeJson)) {
    throw new ApiError(
      `Expected JSON from ${url} but received ${contentType || 'non-JSON'} (HTTP ${res.status}). Ensure /api/* routes are handled by the backend serverless function.`,
      res.status,
      'UNEXPECTED_CONTENT_TYPE'
    );
  }

  return parsed as T;
}

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (!API_BASE_URL) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

async function requestJson<T>(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const resolvedUrl = resolveApiUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(resolvedUrl, {
      ...init,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError(
        `Request to ${resolvedUrl} timed out after ${Math.round(timeoutMs / 1000)}s.`,
        408,
        'REQUEST_TIMEOUT'
      );
    }
    throw new ApiError(
      `Network error reaching ${resolvedUrl}: ${err?.message || 'Check server or internet connection.'}`,
      0,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }

  const rawText = await res.text();
  return parseJsonResponseText<T>(res, rawText, resolvedUrl);
}

export async function fetchHealth(): Promise<SystemHealthStatus> {
  return requestJson<SystemHealthStatus>('/api/health', { headers: authHeaders() }, 8000);
}

export async function fetchOverview(): Promise<NetworkOverview> {
  return requestJson<NetworkOverview>('/api/overview', { headers: authHeaders() }, 20000);
}

// --- Security & Operator Auth ---
export async function fetchAuthStatus(): Promise<{
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  user: AuthSessionUser | null;
}> {
  return requestJson('/api/auth/status', { headers: authHeaders() });
}

export async function claimInitialAdminApi(params: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ user: AuthSessionUser; token: string }> {
  return requestJson('/api/auth/claim-admin', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

export async function loginOperatorApi(params: {
  username: string;
  password: string;
}): Promise<{ user: AuthSessionUser; token: string }> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

export async function fetchOperatorUsersApi(): Promise<{
  users: (AuthSessionUser & { createdAt: string })[];
}> {
  return requestJson('/api/auth/users', { headers: authHeaders() });
}

export async function createOperatorUserApi(params: {
  username: string;
  displayName: string;
  role: AuthRole;
  password: string;
}): Promise<{ user: AuthSessionUser; users: (AuthSessionUser & { createdAt: string })[] }> {
  return requestJson('/api/auth/users', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

// --- Transfer Governance & Proof-of-Rescue Delivery ---
export async function reviewProposal(
  id: string,
  decision: 'Approved' | 'Rejected' | 'Cancelled'
): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson(`/api/proposals/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ decision }),
  });
}

export async function confirmProposalReceiptApi(
  id: string,
  receiverName?: string,
  outcomeNote?: string
): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson(`/api/proposals/${encodeURIComponent(id)}/confirm-receipt`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ receiverName, outcomeNote }),
  });
}

// --- Simulators, Outbreaks & National Crisis Mission ---
export async function triggerScenario(scenario: ScenarioType): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/simulator/scenario', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ scenario }),
  });
}

export async function runDigitalTwin(params: {
  scenario: ScenarioType;
  demandMultiplier?: number;
  leadTimeDeltaDays?: number;
  affectedFacilityIds?: string[];
}): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/simulator/run', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

export async function simulateOutbreakApi(params: {
  outbreakType: OutbreakType;
  severityMultiplier?: number;
  affectedStates?: string[];
  affectedMedicineIds?: string[];
}): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/outbreak/simulate', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

export async function simulateRouteDisasterApi(params: {
  routeId: string;
  disasterType: 'Flood' | 'Road Block' | 'Cold-Van Fault' | 'Restore';
}): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson('/api/routes/disaster-sim', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

export async function startNationalCrisisMissionApi(): Promise<{
  mission: RescueMissionSession;
  overview: NetworkOverview;
}> {
  return requestJson('/api/rescue-mission/start', {
    method: 'POST',
    headers: authHeaders(),
  });
}

export async function startLiveDemo(): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/simulator/live-demo/start', {
    method: 'POST',
    headers: authHeaders(),
  });
}

export async function setLiveDemoStepApi(step: number): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/simulator/live-demo/step', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ step }),
  });
}

export async function triggerLiveDemoSurgeApi(): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/simulator/live-demo/surge', {
    method: 'POST',
    headers: authHeaders(),
  });
}

export async function resetSimulation(): Promise<{ overview: NetworkOverview }> {
  return requestJson('/api/simulator/reset', {
    method: 'POST',
    headers: authHeaders(),
  });
}

export async function createPurchaseOrder(
  facilityId: string,
  medicineId: string,
  quantity: number
): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson('/api/procurement/create-po', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ facilityId, medicineId, quantity }),
  });
}

export async function askAssistant(question: string): Promise<AssistantAskReply> {
  return requestJson(
    '/api/assistant/ask',
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ question }),
    },
    22000
  );
}

export async function fetchAuditLogs(): Promise<{
  logs: { id: number; action: string; actor: string; details: string; created_at: string }[];
}> {
  return requestJson('/api/audit-logs', { headers: authHeaders() });
}

export async function runBlackoutSimulationApi(
  mode: BlackoutMode
): Promise<{ blackout: BlackoutSimulationResult; overview: NetworkOverview }> {
  return requestJson('/api/rescue-network/blackout', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ mode }),
  });
}

export async function stageRescuePlanApi(
  strategyId: RescuePlanStrategyId
): Promise<{ message: string; stagedCount: number; overview: NetworkOverview }> {
  return requestJson('/api/rescue-network/stage', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ strategyId }),
  });
}

export async function runButterflyEffectApi(
  shocks: ButterflyShockType[]
): Promise<{ butterfly: ButterflyCascadeResult; overview: NetworkOverview }> {
  return requestJson('/api/proof-network/butterfly', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ shocks }),
  });
}

export async function runNationalEmergencyApi(
  crises: ButterflyShockType[]
): Promise<{ emergency: NationalEmergencyResult; overview: NetworkOverview }> {
  return requestJson('/api/proof-network/emergency', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ crises }),
  });
}

export async function scanPassportQrApi(payload: string): Promise<QrScanVerificationResult> {
  return requestJson(`/api/passports/scan?payload=${encodeURIComponent(payload)}`, {
    headers: authHeaders(),
  });
}

export async function quarantineOrReleaseBatchApi(
  batchId: string,
  action: 'Quarantine' | 'ReleaseQA',
  reason: string
): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson(`/api/batches/${encodeURIComponent(batchId)}/quarantine`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ action, reason }),
  });
}

export async function updateEquityWeightsApi(
  weights: Partial<EquityPriorityConfig> & { reviewer?: string }
): Promise<{ config: EquityPriorityConfig; overview: NetworkOverview }> {
  return requestJson('/api/equity-weights', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(weights),
  });
}

export async function verifyLedgerIntegrityApi(): Promise<EvidenceVaultChainStatus> {
  return requestJson('/api/proof-network/verify-ledger', { headers: authHeaders() });
}

// --- Truth Engine Physical Reconciliation ---
export async function reconcileTruthCountApi(params: {
  facilityId: string;
  medicineId: string;
  physicalQty: number;
  notes?: string;
}): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson('/api/truth-engine/reconcile', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

// --- Hindi Voice & Offline PHC Assistant ---
export async function parseVoicePhcApi(params: {
  transcript: string;
  defaultFacilityId?: string;
  clientTxId?: string;
}): Promise<{ parsed: VoiceCommandParseResult }> {
  return requestJson('/api/voice-phc/parse', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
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
  return requestJson('/api/voice-phc/commit', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
}

export async function fetchVoiceHistoryApi(): Promise<{ transactions: PhcVoiceTransactionRecord[] }> {
  return requestJson('/api/voice-phc/history', { headers: authHeaders() });
}

// --- SQLite Snapshots & Restore ---
export async function createBackupSnapshotApi(): Promise<{
  snapshot: BackupSnapshotMeta;
  backups: BackupSnapshotMeta[];
}> {
  return requestJson('/api/security/backup', {
    method: 'POST',
    headers: authHeaders(),
  });
}

export async function listBackupSnapshotsApi(): Promise<{ backups: BackupSnapshotMeta[] }> {
  return requestJson('/api/security/backups', { headers: authHeaders() });
}

export async function restoreBackupSnapshotApi(
  filename: string
): Promise<{ message: string; overview: NetworkOverview }> {
  return requestJson('/api/security/restore', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ filename }),
  });
}

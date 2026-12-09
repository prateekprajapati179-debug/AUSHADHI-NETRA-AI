import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { getDb, getRuntimeStorageInfo } from './db.js';
import { SIM_CURRENT_DATE, addDaysIso, diffDaysIso, resetAndSeedDatabase } from './seed.js';
import { computeFullIntelligence, loadRawState } from './engine.js';
import {
  applyScenario,
  confirmTransferReceipt,
  quarantineOrReleaseBatch,
  reviewTransferProposal,
  runDigitalTwinSimulation,
  setLiveDemoStep,
  setOutbreakSimulation,
  startLiveDemoScenario,
  startNationalCrisisMission,
  triggerLiveDemoSurge,
  triggerRouteDisaster,
  updateEquityPriorityConfig,
} from './scenarios.js';
import { askDecisionAssistant, getGeminiStatus } from './assistant.js';
import { simulateBlackoutImpact, stageRescueMissionPlan } from './rescueNetwork.js';
import {
  computeBatchQrPayload,
  simulateButterflyEffect,
  simulateNationalEmergency,
  verifyEvidenceVaultChain,
} from './proofNetwork.js';
import {
  attachAuthUser,
  authenticateUser,
  claimInitialAdmin,
  createOperatorAccount,
  ensureConfiguredAdminFromEnv,
  hasAnyAdmin,
  listOperators,
  requireRoles,
  type AuthenticatedRequest,
} from './auth.js';
import { reconcilePhysicalCount } from './truthEngine.js';
import {
  commitVoiceTransaction,
  listVoiceTransactions,
  parsePhcVoiceCommand,
} from './voiceParser.js';
import {
  createDatabaseBackupSnapshot,
  listDatabaseBackups,
  restoreDatabaseBackupSnapshot,
} from './backup.js';
import type {
  AuthRole,
  BlackoutMode,
  ButterflyShockType,
  OutbreakType,
  QrScanVerificationResult,
  RescuePlanStrategyId,
  ScenarioType,
} from '../shared/types.js';

let cachedApiApp: Express | null = null;

export function ensureDatabaseBootstrapped() {
  const db = getDb();
  const facCount = (db.prepare('SELECT COUNT(*) as cnt FROM facilities').get() as any)?.cnt ?? 0;
  const hasDamagedSeed = db
    .prepare("SELECT id FROM inventory_batches WHERE id = 'BAT-UNSAFE-DAMAGED'")
    .get();
  const hasRuralNode = db
    .prepare("SELECT id FROM facilities WHERE id = 'FAC-M'")
    .get();
  const hasTruthSeed = db
    .prepare("SELECT id FROM inventory_truth_audits WHERE id = 'TRUTH-CYC-001'")
    .get();
  if (facCount === 0 || !hasDamagedSeed || !hasRuralNode || !hasTruthSeed) {
    resetAndSeedDatabase(db);
  }
  ensureConfiguredAdminFromEnv(db);
  return db;
}

export function createApiApp(): Express {
  if (cachedApiApp) return cachedApiApp;

  const db = ensureDatabaseBootstrapped();
  const app = express();

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
    }
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers.host;
      const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
      const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null;
      const vercelBranchUrl = process.env.VERCEL_BRANCH_URL
        ? `https://${process.env.VERCEL_BRANCH_URL}`
        : null;
      const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : null;
      const isSameOrigin =
        Boolean(host && (origin === `https://${host}` || origin === `http://${host}`)) ||
        Boolean(appUrl && origin === appUrl) ||
        Boolean(vercelUrl && origin === vercelUrl) ||
        Boolean(vercelBranchUrl && origin === vercelBranchUrl) ||
        Boolean(vercelProdUrl && origin === vercelProdUrl);
      if (isSameOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(attachAuthUser);

  app.get('/api', (_req, res) => {
    const storage = getRuntimeStorageInfo();
    res.json({
      ok: true,
      service: 'aushadhi-netra-ai',
      environment: storage.environment,
      endpoints: ['/api/health', '/api/overview'],
    });
  });

  app.get('/api/health', (_req, res) => {
    try {
      const activeDb = ensureDatabaseBootstrapped();
      const facCount = (activeDb.prepare('SELECT COUNT(*) as cnt FROM facilities').get() as any)?.cnt ?? 0;
      const medCount = (activeDb.prepare('SELECT COUNT(*) as cnt FROM medicines').get() as any)?.cnt ?? 0;
      const batchCount = (activeDb.prepare('SELECT COUNT(*) as cnt FROM inventory_batches').get() as any)?.cnt ?? 0;
      const storage = getRuntimeStorageInfo();
      const gemini = getGeminiStatus();
      res.json({
        ok: true,
        service: 'aushadhi-netra-ai',
        date: SIM_CURRENT_DATE,
        environment: storage.environment,
        storageMode: storage.storageMode,
        database: {
          connected: true,
          facilities: facCount,
          medicines: medCount,
          batches: batchCount,
        },
        gemini,
        dataNature: 'Simulated National Supply Telemetry Corpus (SQLite)',
      });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'Health check failed',
        code: 'HEALTH_CHECK_FAILED',
      });
    }
  });

  // --- Security, Operator Authentication & RBAC ---
  app.get('/api/auth/status', (req: AuthenticatedRequest, res) => {
    res.json({
      needsAdminSetup: !hasAnyAdmin(db),
      envAdminConfigured: Boolean(process.env.OPERATOR_PASSCODE?.trim()),
      user: req.authUser ?? null,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    try {
      if (hasAnyAdmin(db)) {
        res.status(409).json({ error: 'Initial Admin account is already claimed. Sign in as an operator.' });
        return;
      }
      const { username, displayName, password } = req.body as {
        username?: string;
        displayName?: string;
        password?: string;
      };
      const result = claimInitialAdmin(
        db,
        username || 'admin',
        displayName || 'Chief Medical Supply Officer',
        password || ''
      );
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ user: result.user, token: result.token });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Admin claim failed' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { username, password } = req.body as { username?: string; password?: string };
      const result = authenticateUser(db, username || '', password || '');
      if (!result.ok) {
        res.status(401).json({ error: result.error || 'Invalid credentials' });
        return;
      }
      res.json({ user: result.user, token: result.token });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Login failed' });
    }
  });

  app.get('/api/auth/users', requireRoles(['ADMIN']), (_req, res) => {
    try {
      res.json({ users: listOperators(db) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to list operator accounts' });
    }
  });

  app.post('/api/auth/users', requireRoles(['ADMIN']), (req: AuthenticatedRequest, res) => {
    try {
      const { username, displayName, role, password } = req.body as {
        username?: string;
        displayName?: string;
        role?: AuthRole;
        password?: string;
      };
      const result = createOperatorAccount(db, req.authUser!.displayName, {
        username: username || '',
        displayName: displayName || '',
        role: role || 'QA_OFFICER',
        password: password || '',
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ user: result.user, users: listOperators(db) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to create operator account' });
    }
  });

  // --- Core Supply Intelligence ---
  app.get('/api/overview', (_req, res) => {
    try {
      const overview = computeFullIntelligence(db, true);
      res.json(overview);
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'Failed to compute network intelligence',
        code: 'OVERVIEW_COMPUTE_ERROR',
      });
    }
  });

  app.get('/api/audit-logs', (_req, res) => {
    try {
      const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40').all();
      res.json({ logs: rows });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load audit logs' });
    }
  });

  app.post('/api/proposals/:id/review', requireRoles(['ADMIN']), (req: AuthenticatedRequest, res) => {
    try {
      const { id } = req.params;
      const { decision, reviewer } = req.body as {
        decision: 'Approved' | 'Rejected' | 'Cancelled';
        reviewer?: string;
      };
      if (decision !== 'Approved' && decision !== 'Rejected' && decision !== 'Cancelled') {
        res.status(400).json({ error: 'Invalid decision; expected Approved, Rejected, or Cancelled.' });
        return;
      }

      const actorName = reviewer?.trim() || `${req.authUser!.displayName} (${req.authUser!.role})`;

      const preOverview = computeFullIntelligence(db, false);
      const rawRow: any = db.prepare('SELECT * FROM transfer_proposals WHERE id = ?').get(id);
      const donorPred = rawRow
        ? preOverview.predictions.find(
            (p) => p.facilityId === rawRow.source_facility_id && p.medicineId === rawRow.medicine_id
          )
        : undefined;
      const destPred = rawRow
        ? preOverview.predictions.find(
            (p) => p.facilityId === rawRow.destination_facility_id && p.medicineId === rawRow.medicine_id
          )
        : undefined;
      const matchedProposal = preOverview.proposals.find((p) => p.id === id);
      const matchedBatch = rawRow ? preOverview.batches.find((b) => b.id === rawRow.batch_id) : undefined;
      const medInfo = rawRow ? preOverview.medicines.find((m) => m.id === rawRow.medicine_id) : undefined;
      const safetyContext = donorPred
        ? {
            donorStock: donorPred.currentStock,
            donorSafetyStock: donorPred.safetyStock,
            minShelfLifeDays: medInfo?.minShelfLifeDaysForTransfer ?? 14,
            proposal: matchedProposal,
            destPred,
            batch: matchedBatch,
            demandMultiplier: preOverview.digitalTwin.demandMultiplier,
          }
        : undefined;

      const result = reviewTransferProposal(db, id, decision, actorName, safetyContext);
      if (!result.ok) {
        res.status(400).json({ error: result.message });
        return;
      }
      const overview = computeFullIntelligence(db, true);
      res.json({ message: result.message, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to review proposal' });
    }
  });

  app.post(
    '/api/proposals/:id/confirm-receipt',
    requireRoles(['ADMIN', 'QA_OFFICER']),
    (req: AuthenticatedRequest, res) => {
      try {
        const { id } = req.params;
        const { receiverName, outcomeNote } = req.body as {
          receiverName?: string;
          outcomeNote?: string;
        };
        const actorName = receiverName?.trim() || `${req.authUser!.displayName} (${req.authUser!.role})`;
        const result = confirmTransferReceipt(db, id, actorName, outcomeNote);
        if (!result.ok) {
          res.status(400).json({ error: result.message });
          return;
        }
        const overview = computeFullIntelligence(db, true);
        res.json({ message: result.message, overview });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || 'Failed to confirm delivery receipt' });
      }
    }
  );

  // --- Digital Twin, Outbreak Forecasting & Route Disaster Simulators ---
  app.post('/api/simulator/scenario', (req, res) => {
    try {
      const { scenario } = req.body as { scenario: ScenarioType };
      const allowed: ScenarioType[] = [
        'baseline',
        'pandemic_surge',
        'supplier_failure',
        'hospital_stock_failure',
        'route_disruption',
        'regional_demand_increase',
        'multiple_shortages',
      ];
      if (!allowed.includes(scenario)) {
        res.status(400).json({ error: 'Unknown scenario type.' });
        return;
      }
      applyScenario(db, scenario);
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to trigger scenario' });
    }
  });

  app.post('/api/simulator/run', (req, res) => {
    try {
      const { scenario, demandMultiplier, leadTimeDeltaDays, affectedFacilityIds } = req.body as {
        scenario: ScenarioType;
        demandMultiplier?: number;
        leadTimeDeltaDays?: number;
        affectedFacilityIds?: string[];
      };
      const allowed: ScenarioType[] = [
        'baseline',
        'pandemic_surge',
        'supplier_failure',
        'hospital_stock_failure',
        'route_disruption',
        'regional_demand_increase',
        'multiple_shortages',
      ];
      if (!allowed.includes(scenario)) {
        res.status(400).json({ error: 'Unknown scenario type.' });
        return;
      }
      runDigitalTwinSimulation(db, {
        scenario,
        demandMultiplier: demandMultiplier !== undefined ? Number(demandMultiplier) : undefined,
        leadTimeDeltaDays: leadTimeDeltaDays !== undefined ? Number(leadTimeDeltaDays) : undefined,
        affectedFacilityIds: Array.isArray(affectedFacilityIds) ? affectedFacilityIds : undefined,
      });
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to run digital twin simulation' });
    }
  });

  app.post('/api/outbreak/simulate', (req, res) => {
    try {
      const { outbreakType, severityMultiplier, affectedStates, affectedMedicineIds } = req.body as {
        outbreakType: OutbreakType;
        severityMultiplier?: number;
        affectedStates?: string[];
        affectedMedicineIds?: string[];
      };
      const allowed: OutbreakType[] = ['none', 'dengue', 'malaria', 'seasonal_respiratory', 'custom_spike'];
      if (!allowed.includes(outbreakType)) {
        res.status(400).json({ error: 'Invalid outbreakType.' });
        return;
      }
      setOutbreakSimulation(db, {
        outbreakType,
        severityMultiplier: severityMultiplier !== undefined ? Number(severityMultiplier) : undefined,
        affectedStates: Array.isArray(affectedStates) ? affectedStates : undefined,
        affectedMedicineIds: Array.isArray(affectedMedicineIds) ? affectedMedicineIds : undefined,
      });
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to simulate outbreak' });
    }
  });

  app.post('/api/routes/disaster-sim', (req, res) => {
    try {
      const { routeId, disasterType } = req.body as {
        routeId: string;
        disasterType: 'Flood' | 'Road Block' | 'Cold-Van Fault' | 'Restore';
      };
      const allowed = ['Flood', 'Road Block', 'Cold-Van Fault', 'Restore'];
      if (!routeId || !allowed.includes(disasterType)) {
        res.status(400).json({ error: 'Valid routeId and disasterType required.' });
        return;
      }
      const result = triggerRouteDisaster(db, { routeId, disasterType });
      if (!result.ok) {
        res.status(404).json({ error: result.message });
        return;
      }
      const overview = computeFullIntelligence(db, true);
      res.json({ message: result.message, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Route disaster toggle failed' });
    }
  });

  app.post('/api/rescue-mission/start', (_req, res) => {
    try {
      const mission = startNationalCrisisMission(db, () => computeFullIntelligence(db, true));
      const overview = computeFullIntelligence(db, true);
      res.json({ mission, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to launch National Crisis Mission' });
    }
  });

  app.post('/api/simulator/live-demo/start', (_req, res) => {
    try {
      startLiveDemoScenario(db);
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to start live demo' });
    }
  });

  app.post('/api/simulator/live-demo/step', (req, res) => {
    try {
      const { step } = req.body as { step: number };
      setLiveDemoStep(db, Number(step) || 1);
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to update demo step' });
    }
  });

  app.post('/api/simulator/live-demo/surge', (_req, res) => {
    try {
      triggerLiveDemoSurge(db);
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to trigger demo demand surge' });
    }
  });

  app.post('/api/simulator/reset', (_req, res) => {
    try {
      resetAndSeedDatabase(db);
      const overview = computeFullIntelligence(db, true);
      res.json({ overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to reset simulation' });
    }
  });

  app.post('/api/procurement/create-po', requireRoles(['ADMIN']), (req: AuthenticatedRequest, res) => {
    try {
      const { facilityId, medicineId, quantity } = req.body as {
        facilityId: string;
        medicineId: string;
        quantity: number;
      };
      const numericQty = Number(quantity);
      if (!facilityId || !medicineId || !Number.isFinite(numericQty) || numericQty <= 0) {
        res.status(400).json({ error: 'Valid facilityId, medicineId, and finite positive quantity are required.' });
        return;
      }
      const fac: any = db.prepare('SELECT id FROM facilities WHERE id = ?').get(facilityId);
      if (!fac) {
        res.status(404).json({ error: 'Facility not found.' });
        return;
      }
      const med: any = db.prepare('SELECT default_lead_time_days, name FROM medicines WHERE id = ?').get(medicineId);
      if (!med) {
        res.status(404).json({ error: 'Medicine not found.' });
        return;
      }
      const poId = `PO-AUTH-${Date.now().toString().slice(-6)}`;
      const arrival = addDaysIso(SIM_CURRENT_DATE, med.default_lead_time_days);
      db.prepare(`
        INSERT INTO pending_orders (id, facility_id, medicine_id, quantity, expected_arrival_date, supplier_name, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(poId, facilityId, medicineId, Math.round(numericQty), arrival, 'National Essential Pharma Consortium', 'Ordered');

      db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
        'PO_AUTHORIZED',
        `${req.authUser!.displayName} (${req.authUser!.role})`,
        `Authorized PO ${poId} for ${Math.round(numericQty)} units of ${med.name} at ${facilityId} (ETA ${arrival})`,
        new Date().toISOString()
      );

      const overview = computeFullIntelligence(db, true);
      res.json({ message: `Purchase order ${poId} authorized (ETA ${arrival}).`, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to create purchase order' });
    }
  });

  app.post('/api/assistant/ask', async (req, res) => {
    try {
      const { question } = req.body as { question: string };
      if (!question || !question.trim()) {
        res.status(400).json({ error: 'Question cannot be empty.' });
        return;
      }
      const overview = computeFullIntelligence(db, false);
      const reply = await askDecisionAssistant(question.trim(), overview);
      res.json(reply);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Assistant query failed' });
    }
  });

  app.post('/api/rescue-network/blackout', (req, res) => {
    try {
      const { mode } = req.body as { mode: BlackoutMode };
      const allowed: BlackoutMode[] = [
        'supplier_failure',
        'hub_failure',
        'route_disruption',
        'regional_surge',
        'combined',
      ];
      if (!allowed.includes(mode)) {
        res.status(400).json({ error: 'Invalid blackout simulation mode.' });
        return;
      }
      const overview = computeFullIntelligence(db, false, mode);
      const blackout = simulateBlackoutImpact(
        mode,
        overview.facilities,
        overview.medicines,
        overview.predictions,
        overview.routes,
        overview.pendingOrders
      );
      res.json({ blackout, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to compute blackout impact' });
    }
  });

  app.post('/api/rescue-network/stage', requireRoles(['ADMIN']), (req, res) => {
    try {
      const { strategyId } = req.body as { strategyId: RescuePlanStrategyId };
      const allowed: RescuePlanStrategyId[] = [
        'fastest',
        'lowest_cost',
        'min_expiry_waste',
        'max_shortage_reduction',
      ];
      if (!allowed.includes(strategyId)) {
        res.status(400).json({ error: 'Invalid rescue mission strategyId.' });
        return;
      }
      const current = computeFullIntelligence(db, false);
      const plan = current.rescueNetwork.plans.find((p) => p.strategyId === strategyId);
      if (!plan) {
        res.status(404).json({ error: 'Rescue plan not found.' });
        return;
      }
      const staged = stageRescueMissionPlan(
        db,
        plan,
        current.predictions,
        current.medicines,
        current.facilities
      );
      const overview = computeFullIntelligence(db, true);
      res.json({ message: staged.message, stagedCount: staged.stagedCount, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to stage rescue plan' });
    }
  });

  app.post('/api/proof-network/butterfly', (req, res) => {
    try {
      const { shocks } = req.body as { shocks: ButterflyShockType[] };
      const allowed: ButterflyShockType[] = [
        'supplier_shutdown',
        'dc_failure',
        'transport_disruption',
        'demand_surge',
        'cold_chain_failure',
        'expiry_spike',
      ];
      const validShocks = Array.isArray(shocks) ? shocks.filter((s) => allowed.includes(s)) : [];
      const overview = computeFullIntelligence(db, false, 'supplier_failure', validShocks);
      const butterfly = simulateButterflyEffect(
        validShocks,
        overview.facilities,
        overview.medicines,
        overview.predictions,
        overview.routes,
        overview.pendingOrders
      );
      res.json({ butterfly, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to compute cascading butterfly effect' });
    }
  });

  app.post('/api/proof-network/emergency', (req, res) => {
    try {
      const { crises } = req.body as { crises: ButterflyShockType[] };
      const allowed: ButterflyShockType[] = [
        'supplier_shutdown',
        'dc_failure',
        'transport_disruption',
        'demand_surge',
        'cold_chain_failure',
        'expiry_spike',
      ];
      const validCrises = Array.isArray(crises) ? crises.filter((s) => allowed.includes(s)) : [];
      const overview = computeFullIntelligence(
        db,
        false,
        'supplier_failure',
        ['supplier_shutdown', 'dc_failure'],
        validCrises
      );
      const emergency = simulateNationalEmergency(
        validCrises,
        overview.facilities,
        overview.medicines,
        overview.predictions,
        overview.batches,
        overview.routes,
        overview.pendingOrders,
        overview.procurement
      );
      res.json({ emergency, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to run National Medicine Emergency Mode' });
    }
  });

  app.get('/api/proof-network/verify-ledger', (_req, res) => {
    try {
      const status = verifyEvidenceVaultChain(db);
      res.json(status);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to verify audit ledger chain' });
    }
  });

  // --- Simulated QR Passport Verification Scanner ---
  app.get('/api/passports/scan', (req, res) => {
    try {
      const payload = String(req.query.payload ?? '').trim();
      if (!payload) {
        res.status(400).json({ error: 'QR payload query parameter is required.' });
        return;
      }
      const parts = payload.split('|');
      const batchNumberFromQr = parts[0] === 'ANAI-QR' && parts.length >= 8 ? parts[1] : payload;

      const { facilities, medicines, batches } = loadRawState(db);
      const batch = batches.find(
        (b) => b.batchNumber.toLowerCase() === batchNumberFromQr.toLowerCase() || b.id.toLowerCase() === payload.toLowerCase()
      );
      if (!batch) {
        const result: QrScanVerificationResult = {
          verified: false,
          signatureValid: false,
          scannedPayload: payload,
          batchNumber: batchNumberFromQr,
          medicineName: 'Unknown',
          facilityName: 'Unknown',
          expiryDate: 'N/A',
          daysUntilExpiry: 0,
          qualityStatus: 'Unknown',
          isRecalled: false,
          isExpired: false,
          coldChainVerified: false,
          safeToDispenseOrTransfer: false,
          verdictLabel: 'INVALID / UNREGISTERED BATCH',
          reasons: ['Scanned batch identifier does not exist in verified SQLite Medicine DNA ledger.'],
        };
        res.json(result);
        return;
      }

      const fac = facilities.find((f) => f.id === batch.facilityId)!;
      const med = medicines.find((m) => m.id === batch.medicineId)!;
      const expectedPayload = computeBatchQrPayload(batch, med, fac);
      const isFullQrFormat = payload.startsWith('ANAI-QR|');
      const signatureValid = isFullQrFormat ? payload === expectedPayload : true;
      const isExpired = diffDaysIso(SIM_CURRENT_DATE, batch.expiryDate) <= 0;
      const coldChainVerified = Boolean(batch.storageVerified);

      const reasons: string[] = [];
      if (!signatureValid) reasons.push('QR cryptographic SHA-256 signature mismatch — possible counterfeit or tampered label.');
      if (isExpired) reasons.push(`Batch expired on ${batch.expiryDate}.`);
      if (batch.isRecalled) reasons.push('Batch is under manufacturer / CDSCO recall lock.');
      if (!coldChainVerified || batch.qualityStatus !== 'Verified QA') {
        reasons.push(`QA status is "${batch.qualityStatus}" (storageVerified=${coldChainVerified}).`);
      }

      const safe = signatureValid && !isExpired && !batch.isRecalled && coldChainVerified && batch.qualityStatus === 'Verified QA';
      if (reasons.length === 0) {
        reasons.push(`SHA-256 Passport signature matched ${fac.code}; telemetry & expiry clear for clinical dispatch.`);
      }

      const result: QrScanVerificationResult = {
        verified: safe,
        signatureValid,
        scannedPayload: payload,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        medicineName: `${med.name} (${med.strength})`,
        facilityName: `${fac.code} · ${fac.name}`,
        expiryDate: batch.expiryDate,
        daysUntilExpiry: batch.daysUntilExpiry,
        qualityStatus: batch.qualityStatus,
        isRecalled: batch.isRecalled,
        isExpired,
        coldChainVerified,
        safeToDispenseOrTransfer: safe,
        verdictLabel: !signatureValid
          ? 'TAMPERED QR SIGNATURE DETECTED'
          : safe
            ? 'VERIFIED AUTHENTIC & SAFE'
            : 'BLOCKED / QUARANTINED LOT',
        reasons,
      };
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'QR passport scan verification failed' });
    }
  });

  app.post(
    '/api/batches/:batchId/quarantine',
    requireRoles(['ADMIN', 'QA_OFFICER']),
    (req: AuthenticatedRequest, res) => {
      try {
        const { batchId } = req.params;
        const { action, reason, actor } = req.body as {
          action: 'Quarantine' | 'ReleaseQA';
          reason?: string;
          actor?: string;
        };
        if (action !== 'Quarantine' && action !== 'ReleaseQA') {
          res.status(400).json({ error: 'Invalid action; expected Quarantine or ReleaseQA.' });
          return;
        }
        const actorName = actor?.trim() || `${req.authUser!.displayName} (${req.authUser!.role})`;
        const result = quarantineOrReleaseBatch(
          db,
          batchId,
          action,
          reason?.trim() || (action === 'Quarantine' ? 'Operator QA hold' : 'Verified clean QA check'),
          actorName
        );
        if (!result.ok) {
          res.status(400).json({ error: result.message });
          return;
        }
        const overview = computeFullIntelligence(db, true);
        res.json({ message: result.message, overview });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || 'Batch QA status update failed' });
      }
    }
  );

  app.post('/api/equity-weights', requireRoles(['ADMIN']), (req: AuthenticatedRequest, res) => {
    try {
      const { reviewer, ...weights } = req.body as Record<string, any>;
      const actorName = reviewer?.trim() || `${req.authUser!.displayName} (${req.authUser!.role})`;
      const config = updateEquityPriorityConfig(db, weights, actorName);
      const overview = computeFullIntelligence(db, true);
      res.json({ config, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to update equity weights' });
    }
  });

  // --- AI Inventory Truth Engine Reconciliation ---
  app.post(
    '/api/truth-engine/reconcile',
    requireRoles(['ADMIN', 'QA_OFFICER']),
    (req: AuthenticatedRequest, res) => {
      try {
        const { facilityId, medicineId, physicalQty, notes } = req.body as {
          facilityId: string;
          medicineId: string;
          physicalQty: number;
          notes?: string;
        };
        const result = reconcilePhysicalCount(db, {
          facilityId,
          medicineId,
          physicalQty: Number(physicalQty),
          actor: `${req.authUser!.displayName} (${req.authUser!.role})`,
          notes,
        });
        if (!result.ok) {
          res.status(400).json({ error: result.message });
          return;
        }
        const overview = computeFullIntelligence(db, true);
        res.json({ message: result.message, overview });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || 'Failed to reconcile physical count' });
      }
    }
  );

  // --- Hindi Voice & Offline PHC Stock Assistant ---
  app.post('/api/voice-phc/parse', (req, res) => {
    try {
      const { transcript, defaultFacilityId, clientTxId } = req.body as {
        transcript: string;
        defaultFacilityId?: string;
        clientTxId?: string;
      };
      const { facilities, medicines } = loadRawState(db);
      const parsed = parsePhcVoiceCommand(transcript || '', facilities, medicines, defaultFacilityId, clientTxId);
      res.json({ parsed });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Voice command parse failed' });
    }
  });

  app.post(
    '/api/voice-phc/commit',
    requireRoles(['ADMIN', 'QA_OFFICER']),
    (req: AuthenticatedRequest, res) => {
      try {
        const { clientTxId, facilityId, medicineId, action, quantity, rawTranscript, language } = req.body as {
          clientTxId: string;
          facilityId: string;
          medicineId: string;
          action: 'RECEIVE' | 'ISSUE' | 'STOCK_CHECK' | 'QUARANTINE';
          quantity: number;
          rawTranscript?: string;
          language?: string;
        };
        const result = commitVoiceTransaction(db, {
          clientTxId,
          facilityId,
          medicineId,
          action,
          quantity: Number(quantity ?? 0),
          rawTranscript: rawTranscript || '',
          language: language || 'Hinglish',
          actor: `${req.authUser!.displayName} (${req.authUser!.role})`,
        });
        if (!result.ok) {
          res.status(400).json({ error: result.message });
          return;
        }
        const overview = computeFullIntelligence(db, true);
        res.json({
          duplicateBlocked: result.duplicateBlocked ?? false,
          message: result.message,
          tx: result.tx,
          overview,
        });
      } catch (err: any) {
        res.status(500).json({ error: err?.message || 'Voice transaction commit failed' });
      }
    }
  );

  app.get('/api/voice-phc/history', (_req, res) => {
    try {
      res.json({ transactions: listVoiceTransactions(db) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to fetch voice transactions' });
    }
  });

  // --- Secure SQLite Snapshot Backups & Restore ---
  app.post('/api/security/backup', requireRoles(['ADMIN']), (req: AuthenticatedRequest, res) => {
    try {
      const snapshot = createDatabaseBackupSnapshot(
        db,
        `${req.authUser!.displayName} (${req.authUser!.role})`
      );
      res.json({ snapshot, backups: listDatabaseBackups() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to create backup snapshot' });
    }
  });

  app.get('/api/security/backups', requireRoles(['ADMIN', 'AUDITOR']), (_req, res) => {
    try {
      res.json({ backups: listDatabaseBackups() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to list backup snapshots' });
    }
  });

  app.post('/api/security/restore', requireRoles(['ADMIN']), (req: AuthenticatedRequest, res) => {
    try {
      const { filename } = req.body as { filename: string };
      if (!filename) {
        res.status(400).json({ error: 'Backup filename is required.' });
        return;
      }
      const result = restoreDatabaseBackupSnapshot(
        db,
        filename,
        `${req.authUser!.displayName} (${req.authUser!.role})`
      );
      if (!result.ok) {
        res.status(400).json({ error: result.message });
        return;
      }
      const overview = computeFullIntelligence(db, true);
      res.json({ message: result.message, overview });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to restore backup snapshot' });
    }
  });

  // Always return JSON for unmatched /api/* endpoints (never fall through to HTML SPA index!)
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: `API endpoint '${req.originalUrl}' does not exist.`,
      code: 'API_NOT_FOUND',
    });
  });

  // Centralized JSON error handler (handles malformed JSON request bodies without HTML fallback)
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: 'Malformed JSON request payload.',
        code: 'INVALID_REQUEST_JSON',
      });
      return;
    }
    if (req.path.startsWith('/api')) {
      res.status(err?.status || 500).json({
        error: err?.message || 'Unexpected internal API error.',
        code: err?.code || 'INTERNAL_SERVER_ERROR',
      });
      return;
    }
    next(err);
  });

  cachedApiApp = app;
  return app;
}

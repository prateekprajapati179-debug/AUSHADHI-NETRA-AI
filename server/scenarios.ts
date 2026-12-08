import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  EquityPriorityConfig,
  EvidenceVaultRecord,
  InventoryBatch,
  OutbreakType,
  RescueMissionSession,
  ScenarioType,
  StockoutPrediction,
  StorageType,
  TemperatureReading,
  TransferProposal,
} from '../shared/types.js';
import { SIM_CURRENT_DATE, STORAGE_TEMP_SPECS, addDaysIso, diffDaysIso, resetAndSeedDatabase } from './seed.js';
import { buildVaultRecordFromProposal, persistEvidenceVaultRecord } from './proofNetwork.js';

export interface CustomSimulationParams {
  scenario: ScenarioType;
  demandMultiplier?: number;
  leadTimeDeltaDays?: number;
  affectedFacilityIds?: string[];
}

export function runDigitalTwinSimulation(db: DatabaseSync, params: CustomSimulationParams): void {
  const { scenario } = params;
  // Reset cleanly to baseline before applying shock so runs are deterministic & reproducible
  resetAndSeedDatabase(db);

  if (scenario === 'baseline' && !params.demandMultiplier && !params.leadTimeDeltaDays) {
    return;
  }

  const defaultAffected: Record<ScenarioType, string[]> = {
    baseline: [],
    pandemic_surge: ['FAC-A', 'FAC-B', 'FAC-C', 'FAC-D', 'FAC-E', 'FAC-F', 'FAC-G', 'FAC-H', 'FAC-I', 'FAC-J', 'FAC-K', 'FAC-L', 'FAC-M', 'FAC-N'],
    supplier_failure: ['FAC-A', 'FAC-D', 'FAC-F', 'FAC-H', 'FAC-M'],
    hospital_stock_failure: ['FAC-A', 'FAC-D', 'FAC-M'],
    route_disruption: ['FAC-A', 'FAC-F', 'FAC-H', 'FAC-L', 'FAC-M', 'FAC-N'],
    regional_demand_increase: ['FAC-A', 'FAC-D', 'FAC-F', 'FAC-H', 'FAC-M'],
    multiple_shortages: ['FAC-A', 'FAC-D', 'FAC-H', 'FAC-L', 'FAC-M', 'FAC-N'],
  };

  const affected =
    params.affectedFacilityIds && params.affectedFacilityIds.length > 0
      ? params.affectedFacilityIds
      : defaultAffected[scenario] ?? [];

  const affectedJson = JSON.stringify(affected);

  if (scenario === 'pandemic_surge') {
    // 300% demand increase = 4.0x baseline (or custom override)
    const mult = Math.max(1.0, Math.min(5.0, params.demandMultiplier ?? 4.0));
    const ltDelta = Math.max(0, Math.min(21, params.leadTimeDeltaDays ?? 3));
    const pctIncrease = Math.round((mult - 1) * 100);
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = ?, scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      'pandemic_surge',
      `Scenario 1 · Pandemic Demand Surge (+${pctIncrease}%)`,
      `Simulates a +${pctIncrease}% critical-care consumption surge across ${affected.length} targeted facilities with +${ltDelta}d supplier strain.`,
      SIM_CURRENT_DATE + 'T10:00:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  } else if (scenario === 'supplier_failure') {
    const mult = Math.max(1.0, Math.min(5.0, params.demandMultiplier ?? 1.0));
    const ltDelta = Math.max(1, Math.min(21, params.leadTimeDeltaDays ?? 7));
    // Delay existing POs by +ltDelta days
    const pos = db.prepare(`SELECT id, expected_arrival_date FROM pending_orders`).all() as {
      id: string;
      expected_arrival_date: string;
    }[];
    const updPo = db.prepare(`UPDATE pending_orders SET expected_arrival_date = ? WHERE id = ?`);
    for (const po of pos) {
      updPo.run(addDaysIso(po.expected_arrival_date, ltDelta), po.id);
    }
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = ?, scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      'supplier_failure',
      `Scenario 2 · Supplier Delivery Failure (+${ltDelta}d Delay)`,
      `Delays active vendor deliveries by ${ltDelta} days and extends replenishment lead times across the network.`,
      SIM_CURRENT_DATE + 'T10:05:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  } else if (scenario === 'hospital_stock_failure') {
    const mult = Math.max(1.0, Math.min(5.0, params.demandMultiplier ?? 1.25));
    const ltDelta = Math.max(0, Math.min(21, params.leadTimeDeltaDays ?? 2));
    if (affected.length > 0) {
      const placeholders = affected.map(() => '?').join(',');
      db.prepare(`
        UPDATE inventory_batches
        SET quantity = MAX(1, CAST(quantity * 0.2 AS INTEGER))
        WHERE facility_id IN (${placeholders})
      `).run(...affected);
    }
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = ?, scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      'hospital_stock_failure',
      `Scenario 3 · Hospital Emergency Inventory Loss (${affected.length} Facilities)`,
      `Simulates sudden 80% storage/cold-room vault loss at ${affected.join(', ')} with ${mult.toFixed(2)}x demand pressure.`,
      SIM_CURRENT_DATE + 'T10:10:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  } else if (scenario === 'route_disruption') {
    const mult = Math.max(1.0, Math.min(5.0, params.demandMultiplier ?? 1.15));
    const ltDelta = Math.max(0, Math.min(21, params.leadTimeDeltaDays ?? 3));
    if (affected.length > 0) {
      const placeholders = affected.map(() => '?').join(',');
      db.prepare(`
        UPDATE transport_routes
        SET is_disrupted = 1, disruption_reason = 'Simulated Corridor Closure / Extreme Weather'
        WHERE from_facility_id = 'FAC-B' AND to_facility_id IN (${placeholders})
           OR from_facility_id = 'FAC-G' AND to_facility_id IN (${placeholders})
      `).run(...affected, ...affected);
    }
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = ?, scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      'route_disruption',
      'Scenario 4 · Transport Corridor Disruption',
      `Blocks primary inter-state supply corridors into ${affected.join(', ')}, forcing secondary donor re-routing.`,
      SIM_CURRENT_DATE + 'T10:15:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  } else if (scenario === 'regional_demand_increase') {
    const mult = Math.max(1.0, Math.min(5.0, params.demandMultiplier ?? 2.2));
    const ltDelta = Math.max(0, Math.min(21, params.leadTimeDeltaDays ?? 2));
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = ?, scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      'regional_demand_increase',
      `Scenario 5 · Regional Shortage Surge (${mult.toFixed(1)}x in ${affected.length} Hospitals)`,
      `Simulates simultaneous acute demand (${mult.toFixed(1)}x) across ${affected.join(', ')} while unaffected hubs retain surplus.`,
      SIM_CURRENT_DATE + 'T10:20:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  } else if (scenario === 'multiple_shortages') {
    const mult = Math.max(1.0, Math.min(5.0, params.demandMultiplier ?? 2.5));
    const ltDelta = Math.max(0, Math.min(21, params.leadTimeDeltaDays ?? 6));
    if (affected.length > 0) {
      const placeholders = affected.map(() => '?').join(',');
      db.prepare(`
        UPDATE inventory_batches
        SET quantity = MAX(2, CAST(quantity * 0.35 AS INTEGER))
        WHERE facility_id IN (${placeholders}) AND medicine_id IN ('MED-X', 'MED-02', 'MED-05', 'MED-06', 'MED-07')
      `).run(...affected);
      db.prepare(`
        UPDATE transport_routes
        SET is_disrupted = 1, disruption_reason = 'Multi-Crisis Corridor Congestion'
        WHERE from_facility_id = 'FAC-B' AND to_facility_id = 'FAC-H'
      `).run();
    }
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = ?, scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      'multiple_shortages',
      'Scenario 6 · Combined Multi-Crisis Emergency',
      `Combines ${mult.toFixed(1)}x demand surge, +${ltDelta}d supplier delays, 65% inventory shock across ${affected.length} hospitals, and corridor disruption.`,
      SIM_CURRENT_DATE + 'T10:25:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  } else {
    // Baseline with custom multiplier/delay sliders
    const mult = Math.max(0.5, Math.min(5.0, params.demandMultiplier ?? 1.0));
    const ltDelta = Math.max(0, Math.min(21, params.leadTimeDeltaDays ?? 0));
    db.prepare(`
      UPDATE simulation_state
      SET active_scenario = 'baseline', scenario_title = ?, scenario_description = ?, triggered_at = ?, demand_multiplier = ?, lead_time_delta_days = ?, affected_facility_ids = ?
      WHERE id = 1
    `).run(
      `Custom Stress Profile (${mult.toFixed(1)}x Demand, +${ltDelta}d Lead Time)`,
      `User-configured stress test applying ${mult.toFixed(1)}x demand multiplier and +${ltDelta}d supplier lead-time offset.`,
      SIM_CURRENT_DATE + 'T10:30:00Z',
      mult,
      ltDelta,
      affectedJson
    );
  }

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'DIGITAL_TWIN_RUN',
    'Digital Twin Simulator',
    `Executed ${scenario} (demand=${params.demandMultiplier ?? 'preset'}, delay=+${params.leadTimeDeltaDays ?? 'preset'}d, affected=${affected.join(',') || 'all'})`,
    new Date().toISOString()
  );
}

export function applyScenario(db: DatabaseSync, scenario: ScenarioType): void {
  runDigitalTwinSimulation(db, { scenario });
}

export function startLiveDemoScenario(db: DatabaseSync): void {
  resetAndSeedDatabase(db);
  db.prepare(`
    UPDATE simulation_state
    SET active_scenario = 'baseline',
        scenario_title = 'JUDGE MODE · Live 3-Minute Crisis Demonstration',
        scenario_description = 'Guided 10-step walkthrough across Facility A (Delhi), Facility B (Mumbai), and Facility C (Bengaluru).',
        triggered_at = ?,
        live_demo_mode = 1,
        live_demo_step = 1,
        demand_multiplier = 1.0,
        lead_time_delta_days = 0,
        affected_facility_ids = '["FAC-A","FAC-B","FAC-C"]'
    WHERE id = 1
  `).run(SIM_CURRENT_DATE + 'T11:00:00Z');

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'JUDGE_DEMO_STARTED',
    'Command Center',
    'Launched 10-step Judge Mode 3-minute demonstration (Facility A=5, Facility B=100, Facility C=20).',
    new Date().toISOString()
  );
}

export function triggerLiveDemoSurge(db: DatabaseSync): void {
  db.prepare(`
    UPDATE simulation_state
    SET active_scenario = 'regional_demand_increase',
        scenario_title = 'JUDGE MODE · Unexpected ICU Demand Surge (+80%)',
        scenario_description = 'Live Judge Mode shock: sudden +80% consumption surge at Facility A & Facility C while Facility B holds surplus.',
        triggered_at = ?,
        live_demo_mode = 1,
        live_demo_step = 4,
        demand_multiplier = 1.8,
        lead_time_delta_days = 0,
        affected_facility_ids = '["FAC-A","FAC-C"]'
    WHERE id = 1
  `).run(SIM_CURRENT_DATE + 'T11:05:00Z');

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'JUDGE_DEMO_SURGE',
    'Judge Mode Trigger',
    'Triggered +80% unexpected demand surge at Facility A & Facility C.',
    new Date().toISOString()
  );
}

export function setLiveDemoStep(db: DatabaseSync, step: number): void {
  const clamped = Math.max(1, Math.min(10, step));
  db.prepare(`UPDATE simulation_state SET live_demo_step = ? WHERE id = 1`).run(clamped);
}

export function reviewTransferProposal(
  db: DatabaseSync,
  proposalId: string,
  decision: 'Approved' | 'Rejected' | 'Cancelled',
  reviewer = 'Dr. A. Sharma (Chief Medical Supply Officer)',
  safetyContext?: {
    donorStock: number;
    donorSafetyStock: number;
    minShelfLifeDays: number;
    proposal?: TransferProposal;
    destPred?: StockoutPrediction;
    batch?: InventoryBatch;
    demandMultiplier?: number;
  }
): { ok: boolean; message: string } {
  const row: any = db.prepare('SELECT * FROM transfer_proposals WHERE id = ?').get(proposalId);
  if (!row) {
    return { ok: false, message: `Transfer proposal ${proposalId} not found.` };
  }

  const nowIso = new Date().toISOString();
  const facSrc: any = db.prepare('SELECT code FROM facilities WHERE id = ?').get(row.source_facility_id);
  const facDst: any = db.prepare('SELECT code FROM facilities WHERE id = ?').get(row.destination_facility_id);
  const srcCode = facSrc?.code ?? row.source_facility_id;
  const dstCode = facDst?.code ?? row.destination_facility_id;

  const persistVaultIfReady = (
    eventType: EvidenceVaultRecord['eventType'],
    executed: boolean,
    donorAfter: number,
    receiverAfter: number,
    destBatchNumber?: string
  ) => {
    if (!safetyContext?.proposal || !safetyContext?.destPred) return;
    const rec = buildVaultRecordFromProposal({
      eventType,
      proposal: { ...safetyContext.proposal, status: decision, reviewedBy: reviewer, reviewedAt: nowIso },
      batch: safetyContext.batch,
      destPred: safetyContext.destPred,
      reviewer,
      decision,
      destBatchNumber,
      demandMultiplier: safetyContext.demandMultiplier ?? 1.0,
      executed,
      donorAfter,
      receiverAfter,
    });
    persistEvidenceVaultRecord(db, rec);
  };

  if (decision === 'Cancelled') {
    if (row.status === 'Cancelled' || row.status === 'Rejected' || row.status === 'Delivered') {
      return {
        ok: false,
        message:
          row.status === 'Delivered'
            ? `Cannot cancel proposal ${proposalId} because delivery receipt was already confirmed.`
            : `Proposal ${proposalId} is already ${row.status}.`,
      };
    }
    const wasApproved = row.status === 'Approved';
    if (wasApproved) {
      // Reverse ledger changes cleanly
      db.prepare('UPDATE inventory_batches SET quantity = quantity + ? WHERE id = ?').run(
        row.transfer_quantity,
        row.batch_id
      );
      const origBatch: any = db.prepare('SELECT batch_number, transfer_history_json FROM inventory_batches WHERE id = ?').get(row.batch_id);
      if (origBatch) {
        let hist: any[] = [];
        try {
          hist = JSON.parse(origBatch.transfer_history_json ?? '[]');
        } catch {
          hist = [];
        }
        hist.push({
          timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
          fromFacilityCode: dstCode,
          toFacilityCode: srcCode,
          quantity: row.transfer_quantity,
          proposalId,
          status: 'Reversed',
        });
        db.prepare('UPDATE inventory_batches SET transfer_history_json = ? WHERE id = ?').run(
          JSON.stringify(hist),
          row.batch_id
        );

        db.prepare(`
          DELETE FROM inventory_batches
          WHERE id = (
            SELECT id FROM inventory_batches
            WHERE facility_id = ? AND medicine_id = ? AND batch_number = ? AND quantity = ?
            LIMIT 1
          )
        `).run(row.destination_facility_id, row.medicine_id, `${origBatch.batch_number}-R`, row.transfer_quantity);
      }
    }

    db.prepare(`
      UPDATE transfer_proposals
      SET status = 'Cancelled', reviewed_by = ?, reviewed_at = ?
      WHERE id = ?
    `).run(reviewer, nowIso, proposalId);

    db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
      'TRANSFER_CANCELLED',
      reviewer,
      `Cancelled transfer ${proposalId} (${row.transfer_quantity} units ${row.source_facility_id} -> ${row.destination_facility_id})${wasApproved ? ' and reversed batch allocation.' : '.'}`,
      nowIso
    );

    if (safetyContext?.proposal && safetyContext?.destPred) {
      persistVaultIfReady(
        'TRANSFER_ROLLED_BACK',
        false,
        safetyContext.proposal.sourceStockBefore,
        safetyContext.proposal.destStockBefore
      );
    }

    return {
      ok: true,
      message: `Transfer ${proposalId} cancelled${wasApproved ? ' and inventory restored to donor ledger.' : '.'}`,
    };
  }

  if (row.status !== 'Pending Approval') {
    return {
      ok: false,
      message: `Duplicate Request Blocked: Proposal ${proposalId} was already ${row.status}.`,
    };
  }

  if (decision === 'Approved') {
    if (safetyContext?.proposal?.proofReport && safetyContext.proposal.proofReport.overallStatus !== 'PROVEN_SAFE') {
      return {
        ok: false,
        message: `Proof Engine Blocked (${safetyContext.proposal.proofReport.overallStatus}): ${safetyContext.proposal.proofReport.blockingReasons.join('; ')}`,
      };
    }

    const batch: any = db.prepare('SELECT * FROM inventory_batches WHERE id = ?').get(row.batch_id);
    if (!batch || batch.quantity < row.transfer_quantity) {
      return { ok: false, message: 'Safety Gate Blocked: Insufficient batch quantity at donor facility.' };
    }
    if (batch.is_recalled) {
      return { ok: false, message: 'Safety Gate Blocked: Batch is recalled.' };
    }
    if (!batch.storage_verified || (batch.quality_status && batch.quality_status !== 'Verified QA')) {
      return {
        ok: false,
        message: `Cold Chain Guardian Blocked: Storage unverified or QA hold (${batch.quality_status ?? 'Unknown Telemetry'}).`,
      };
    }
    const transitDays = Math.ceil((row.estimated_arrival_hours ?? 12) / 24);
    const daysLeft = Math.round(
      (new Date(batch.expiry_date + 'T00:00:00Z').getTime() - new Date(SIM_CURRENT_DATE + 'T00:00:00Z').getTime()) /
        (1000 * 60 * 60 * 24)
    );
    if (daysLeft <= transitDays) {
      return { ok: false, message: 'Safety Gate Blocked: Medicine expires before proposed transit arrival.' };
    }
    if (safetyContext && safetyContext.donorStock - row.transfer_quantity < safetyContext.donorSafetyStock) {
      return {
        ok: false,
        message: `Safety Gate Blocked: Transfer would drop donor below safety stock (${safetyContext.donorSafetyStock}).`,
      };
    }

    // Verify destination licensed storage capacity & batch dosage compatibility before committing ledger update
    const dstFacRow: any = db
      .prepare('SELECT storage_capacity_units FROM facilities WHERE id = ?')
      .get(row.destination_facility_id);
    const dstUsedRow: any = db
      .prepare('SELECT COALESCE(SUM(quantity), 0) as used FROM inventory_batches WHERE facility_id = ? AND quantity > 0')
      .get(row.destination_facility_id);
    if (
      dstFacRow &&
      Number(dstUsedRow?.used ?? 0) + row.transfer_quantity > Number(dstFacRow.storage_capacity_units ?? 999999)
    ) {
      return {
        ok: false,
        message: `Storage Capacity Gate Blocked: ${dstCode} total vault stock would exceed licensed capacity (${dstFacRow.storage_capacity_units}).`,
      };
    }

    let donorHistory: any[] = [];
    try {
      donorHistory = JSON.parse(batch.transfer_history_json ?? '[]');
    } catch {
      donorHistory = [];
    }
    const hopEntry = {
      timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
      fromFacilityCode: srcCode,
      toFacilityCode: dstCode,
      quantity: row.transfer_quantity,
      proposalId,
      status: 'Approved',
    };
    const updatedHistory = [...donorHistory, hopEntry];

    // Deduct from donor batch and update DNA transfer lineage
    db.prepare('UPDATE inventory_batches SET quantity = quantity - ?, transfer_history_json = ? WHERE id = ?').run(
      row.transfer_quantity,
      JSON.stringify(updatedHistory),
      row.batch_id
    );

    // Credit destination facility with preserved DNA Passport lineage, formulation & verification logs
    const destBatchId = `BAT-TRF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const destBatchNum = `${batch.batch_number}-R`;
    db.prepare(`
      INSERT INTO inventory_batches (
        id, facility_id, medicine_id, batch_number, manufacturer,
        strength, dosage_form, pack_unit, manufactured_date, expiry_date,
        quantity, storage_condition, storage_verified, is_recalled, quality_status,
        temperature_history_json, transfer_history_json, verification_history_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      destBatchId,
      row.destination_facility_id,
      row.medicine_id,
      destBatchNum,
      batch.manufacturer ?? 'Cipla Ltd',
      batch.strength ?? '',
      batch.dosage_form ?? '',
      batch.pack_unit ?? '',
      batch.manufactured_date,
      batch.expiry_date,
      row.transfer_quantity,
      batch.storage_condition,
      batch.storage_verified,
      0,
      batch.quality_status ?? 'Verified QA',
      batch.temperature_history_json ?? '[]',
      JSON.stringify(updatedHistory),
      batch.verification_history_json ?? '[]'
    );

    if (safetyContext?.proposal && safetyContext?.destPred) {
      persistVaultIfReady(
        'TRANSFER_APPROVED',
        true,
        safetyContext.proposal.sourceStockAfter,
        safetyContext.proposal.destStockAfter,
        destBatchNum
      );
    }
  } else if (decision === 'Rejected') {
    if (safetyContext?.proposal && safetyContext?.destPred) {
      persistVaultIfReady(
        'TRANSFER_REJECTED',
        false,
        safetyContext.proposal.sourceStockBefore,
        safetyContext.proposal.destStockBefore
      );
    }
  }

  db.prepare(`
    UPDATE transfer_proposals
    SET status = ?, reviewed_by = ?, reviewed_at = ?,
        dispatched_at = CASE WHEN ? = 'Approved' THEN ? ELSE dispatched_at END,
        final_outcome = CASE
          WHEN ? = 'Approved' THEN 'Authorized & In Transit to Receiving Facility'
          WHEN ? = 'Rejected' THEN 'Rejected by Supply Officer'
          ELSE final_outcome
        END,
        source_stock_before = COALESCE(source_stock_before, ?),
        dest_stock_before = COALESCE(dest_stock_before, ?)
    WHERE id = ?
  `).run(
    decision,
    reviewer,
    nowIso,
    decision,
    nowIso,
    decision,
    decision,
    safetyContext?.proposal?.sourceStockBefore ?? null,
    safetyContext?.proposal?.destStockBefore ?? null,
    proposalId
  );

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    decision === 'Approved' ? 'TRANSFER_APPROVED' : 'TRANSFER_REJECTED',
    reviewer,
    `${decision} proposal ${proposalId} (${row.transfer_quantity} units from ${row.source_facility_id} to ${row.destination_facility_id})`,
    nowIso
  );

  return {
    ok: true,
    message:
      decision === 'Approved'
        ? `Transfer ${proposalId} authorized & dispatched (${row.transfer_quantity} units from ${row.source_facility_id} to ${row.destination_facility_id}).`
        : `Transfer ${proposalId} rejected by ${reviewer}.`,
  };
}

export function quarantineOrReleaseBatch(
  db: DatabaseSync,
  batchId: string,
  action: 'Quarantine' | 'ReleaseQA',
  reason: string,
  actor = 'Dr. A. Sharma (Chief QA Officer)'
): { ok: boolean; message: string } {
  const batch: any = db.prepare('SELECT * FROM inventory_batches WHERE id = ?').get(batchId);
  if (!batch) {
    return { ok: false, message: `Batch ${batchId} not found.` };
  }
  const fac: any = db.prepare('SELECT code, cold_chain_capable FROM facilities WHERE id = ?').get(batch.facility_id);
  const med: any = db
    .prepare('SELECT id, name, unit, strength, dosage_form, compatible_pack_units_json, storage_requirement FROM medicines WHERE id = ?')
    .get(batch.medicine_id);

  const nowIso = new Date().toISOString();
  const facCode = fac?.code ?? batch.facility_id;
  const medName = med?.name ?? batch.medicine_id;

  let transferHist: any[] = [];
  let verifHist: any[] = [];
  let tempReadings: TemperatureReading[] = [];
  try {
    transferHist = JSON.parse(batch.transfer_history_json ?? '[]');
  } catch {
    transferHist = [];
  }
  try {
    verifHist = JSON.parse(batch.verification_history_json ?? '[]');
  } catch {
    verifHist = [];
  }
  try {
    tempReadings = JSON.parse(batch.temperature_history_json ?? '[]');
  } catch {
    tempReadings = [];
  }

  if (action === 'ReleaseQA') {
    const daysLeft = diffDaysIso(SIM_CURRENT_DATE, batch.expiry_date);
    if (daysLeft <= 0) {
      return { ok: false, message: `QA Release Refused: Batch ${batch.batch_number} expired on ${batch.expiry_date}.` };
    }
    if (batch.is_recalled) {
      return { ok: false, message: `QA Release Refused: Batch ${batch.batch_number} is under CDSCO/manufacturer recall.` };
    }
    if (batch.quality_status === 'Damaged') {
      return { ok: false, message: `QA Release Refused: Batch ${batch.batch_number} is marked Physically Damaged.` };
    }
    const spec = STORAGE_TEMP_SPECS[(med?.storage_requirement ?? 'Ambient (15-25°C)') as StorageType];
    const hasExcursion = tempReadings.some(
      (r) => r.tempC !== null && (r.status === 'Excursion' || r.tempC < spec.minTempC || r.tempC > spec.maxTempC)
    );
    if (hasExcursion) {
      return {
        ok: false,
        message: `QA Release Refused: Batch ${batch.batch_number} has recorded temperature excursion(s) outside ${spec.minTempC}–${spec.maxTempC}°C.`,
      };
    }
    const hasMissing = tempReadings.length === 0 || tempReadings.some((r) => r.status === 'Missing' || r.tempC === null);
    if (hasMissing) {
      return {
        ok: false,
        message: `QA Release Refused: Batch ${batch.batch_number} has unresolved temperature telemetry gaps.`,
      };
    }
    let compatPacks: string[] = [];
    try {
      compatPacks = JSON.parse(med?.compatible_pack_units_json ?? '[]');
    } catch {
      compatPacks = [med?.unit ?? 'units'];
    }
    if (
      (batch.strength && med?.strength && batch.strength !== med.strength) ||
      (batch.dosage_form && med?.dosage_form && batch.dosage_form !== med.dosage_form) ||
      (batch.pack_unit && compatPacks.length > 0 && !compatPacks.includes(batch.pack_unit))
    ) {
      return {
        ok: false,
        message: `QA Release Refused: Batch formulation (${batch.strength} ${batch.dosage_form}) mismatches target SKU.`,
      };
    }

    verifHist.push({
      timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
      verifier: actor,
      action: 'Released',
      note: reason || 'Manual QA inspection passed; restored to Verified QA status.',
    });
    transferHist.push({
      timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
      fromFacilityCode: facCode,
      toFacilityCode: facCode,
      quantity: batch.quantity,
      proposalId: `QA-REL-${batchId}`,
      status: 'Released',
    });

    db.prepare(`
      UPDATE inventory_batches
      SET quality_status = 'Verified QA', storage_verified = 1, transfer_history_json = ?, verification_history_json = ?
      WHERE id = ?
    `).run(JSON.stringify(transferHist), JSON.stringify(verifHist), batchId);

    const evPayload = {
      id: `EV-REL-${batchId}-${Date.now().toString().slice(-6)}`,
      createdAt: nowIso,
      proposalId: `QA-${batchId}`,
      eventType: 'BATCH_VERIFIED' as const,
      routeLabel: `${facCode} QA VAULT`,
      medicineName: medName,
      unit: med?.unit ?? 'units',
      decisionStatus: 'Verified QA',
      originalInventorySnapshot: {
        donorFacilityCode: facCode,
        donorStockBefore: batch.quantity,
        donorSafetyStock: 0,
        receiverFacilityCode: facCode,
        receiverStockBefore: batch.quantity,
        batchNumber: batch.batch_number,
        batchQtyBefore: batch.quantity,
      },
      forecastInputs: {
        receiverDailyDemand: 0,
        demandStdDev: 0,
        leadTimeDays: 0,
        demandMultiplier: 1,
        method: 'Human QA Inspection + Telemetry Audit',
      },
      calculationResults: {
        zScoreBefore: 0,
        probBeforePct: 0,
        zScoreAfter: 0,
        probAfterPct: 0,
        riskReductionPct: 0,
        safetyMarginAfterUnits: batch.quantity,
      },
      selectedRecommendation: `Batch ${batch.batch_number} released to Verified QA (${reason || 'Clean inspection'}).`,
      rejectedAlternatives: [],
      humanApproval: {
        reviewer: actor,
        decision: 'Released QA',
        reviewedAt: nowIso,
        proofGatePassed: true,
      },
      transferExecution: { executed: false, quantityMoved: 0 },
      finalInventoryState: { donorStockAfter: batch.quantity, receiverStockAfter: batch.quantity },
      reproducibilityDigest: crypto.createHash('sha256').update(`${batchId}|REL|${nowIso}`).digest('hex').slice(0, 16),
    };
    persistEvidenceVaultRecord(db, evPayload);
    db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
      'BATCH_VERIFIED_QA',
      actor,
      `Released batch ${batch.batch_number} (${batchId}) to Verified QA: ${reason}`,
      nowIso
    );
    return { ok: true, message: `Batch ${batch.batch_number} cleared & restored to Verified QA.` };
  }

  // Quarantine action
  const targetQuality = reason.toLowerCase().includes('damage') ? 'Damaged' : 'Quality Hold';
  verifHist.push({
    timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
    verifier: actor,
    action: 'Quarantined',
    note: reason || 'Quarantined via Command Center operator.',
  });
  transferHist.push({
    timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
    fromFacilityCode: facCode,
    toFacilityCode: 'QUARANTINE-HOLD',
    quantity: batch.quantity,
    proposalId: `QA-HOLD-${batchId}`,
    status: 'Quarantined',
  });

  db.prepare(`
    UPDATE inventory_batches
    SET quality_status = ?, storage_verified = 0, transfer_history_json = ?, verification_history_json = ?
    WHERE id = ?
  `).run(targetQuality, JSON.stringify(transferHist), JSON.stringify(verifHist), batchId);

  // Cancel any pending proposals relying on this quarantined lot
  db.prepare(`
    UPDATE transfer_proposals
    SET status = 'Cancelled', reviewed_by = ?, reviewed_at = ?
    WHERE batch_id = ? AND status = 'Pending Approval'
  `).run(actor, nowIso, batchId);

  const evPayload = {
    id: `EV-QRN-${batchId}-${Date.now().toString().slice(-6)}`,
    createdAt: nowIso,
    proposalId: `QA-${batchId}`,
    eventType: 'BATCH_QUARANTINED' as const,
    routeLabel: `${facCode} → QUARANTINE`,
    medicineName: medName,
    unit: med?.unit ?? 'units',
    decisionStatus: targetQuality,
    originalInventorySnapshot: {
      donorFacilityCode: facCode,
      donorStockBefore: batch.quantity,
      donorSafetyStock: 0,
      receiverFacilityCode: 'QUARANTINE',
      receiverStockBefore: 0,
      batchNumber: batch.batch_number,
      batchQtyBefore: batch.quantity,
    },
    forecastInputs: {
      receiverDailyDemand: 0,
      demandStdDev: 0,
      leadTimeDays: 0,
      demandMultiplier: 1,
      method: 'QA Quarantine Isolation Gate',
    },
    calculationResults: {
      zScoreBefore: 0,
      probBeforePct: 0,
      zScoreAfter: 0,
      probAfterPct: 0,
      riskReductionPct: 0,
      safetyMarginAfterUnits: 0,
    },
    selectedRecommendation: `Quarantined ${batch.batch_number} (${batch.quantity} ${med?.unit ?? 'units'}) as ${targetQuality}: ${reason}`,
    rejectedAlternatives: ['Redistribution disabled until verified QA clearance'],
    humanApproval: {
      reviewer: actor,
      decision: `Quarantined (${targetQuality})`,
      reviewedAt: nowIso,
      proofGatePassed: true,
    },
    transferExecution: { executed: false, quantityMoved: 0 },
    finalInventoryState: { donorStockAfter: 0, receiverStockAfter: 0 },
    reproducibilityDigest: crypto.createHash('sha256').update(`${batchId}|QRN|${nowIso}`).digest('hex').slice(0, 16),
  };
  persistEvidenceVaultRecord(db, evPayload);

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'BATCH_QUARANTINED',
    actor,
    `Quarantined batch ${batch.batch_number} (${batchId}) as ${targetQuality}: ${reason}`,
    nowIso
  );

  return { ok: true, message: `Batch ${batch.batch_number} quarantined (${targetQuality}) and excluded from transfers.` };
}

export function updateEquityPriorityConfig(
  db: DatabaseSync,
  input: Partial<EquityPriorityConfig>,
  reviewer = 'National Supply Equity Officer'
): EquityPriorityConfig {
  const cur: any = db.prepare('SELECT * FROM equity_priority_config WHERE id = 1').get();
  const clamp = (v: unknown, fallback: number, min = 0, max = 100) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const next: EquityPriorityConfig = {
    urgencyWeightPct: clamp(input.urgencyWeightPct, Number(cur?.urgency_weight_pct ?? 25)),
    stockoutTimeWeightPct: clamp(input.stockoutTimeWeightPct, Number(cur?.stockout_time_weight_pct ?? 25)),
    demandWeightPct: clamp(input.demandWeightPct, Number(cur?.demand_weight_pct ?? 15)),
    remotenessWeightPct: clamp(input.remotenessWeightPct, Number(cur?.remoteness_weight_pct ?? 15)),
    accessibilityWeightPct: clamp(input.accessibilityWeightPct, Number(cur?.accessibility_weight_pct ?? 10)),
    populationWeightPct: clamp(input.populationWeightPct, Number(cur?.population_weight_pct ?? 10)),
    ruralBonusMultiplier: clamp(input.ruralBonusMultiplier, Number(cur?.rural_bonus_multiplier ?? 1.35), 1.0, 2.5),
    lastReviewedBy: reviewer,
    lastReviewedAt: new Date().toISOString(),
  };

  db.prepare(`
    UPDATE equity_priority_config
    SET urgency_weight_pct = ?, stockout_time_weight_pct = ?, demand_weight_pct = ?,
        remoteness_weight_pct = ?, accessibility_weight_pct = ?, population_weight_pct = ?,
        rural_bonus_multiplier = ?, last_reviewed_by = ?, last_reviewed_at = ?
    WHERE id = 1
  `).run(
    next.urgencyWeightPct,
    next.stockoutTimeWeightPct,
    next.demandWeightPct,
    next.remotenessWeightPct,
    next.accessibilityWeightPct,
    next.populationWeightPct,
    next.ruralBonusMultiplier,
    next.lastReviewedBy,
    next.lastReviewedAt
  );

  persistEvidenceVaultRecord(db, {
    id: `EV-EQ-${Date.now().toString().slice(-6)}`,
    createdAt: next.lastReviewedAt,
    proposalId: 'EQUITY-POLICY',
    eventType: 'EQUITY_WEIGHTS_UPDATED',
    routeLabel: 'NATIONAL-EQUITY-POLICY',
    medicineName: 'All 20 Essential Medicines',
    unit: 'weights',
    decisionStatus: 'Policy Approved',
    originalInventorySnapshot: {
      donorFacilityCode: 'POLICY',
      donorStockBefore: 0,
      donorSafetyStock: 0,
      receiverFacilityCode: 'PHC/CHC/HOSP',
      receiverStockBefore: 0,
      batchNumber: 'EQ-CONFIG-V1',
      batchQtyBefore: 0,
    },
    forecastInputs: {
      receiverDailyDemand: next.remotenessWeightPct,
      demandStdDev: next.ruralBonusMultiplier,
      leadTimeDays: 0,
      demandMultiplier: 1,
      method: 'Explicit Configurable Rural & Equity Framework',
    },
    calculationResults: {
      zScoreBefore: 0,
      probBeforePct: 0,
      zScoreAfter: 0,
      probAfterPct: 0,
      riskReductionPct: 0,
      safetyMarginAfterUnits: 0,
    },
    selectedRecommendation: `Updated equity policy: Urgency ${next.urgencyWeightPct}%, Time ${next.stockoutTimeWeightPct}%, Remoteness ${next.remotenessWeightPct}%, Rural Bonus ${next.ruralBonusMultiplier}x.`,
    rejectedAlternatives: [],
    humanApproval: {
      reviewer,
      decision: 'Approved Policy Weights',
      reviewedAt: next.lastReviewedAt,
      proofGatePassed: true,
    },
    transferExecution: { executed: false, quantityMoved: 0 },
    finalInventoryState: { donorStockAfter: 0, receiverStockAfter: 0 },
    reproducibilityDigest: crypto.createHash('sha256').update(JSON.stringify(next)).digest('hex').slice(0, 16),
  });

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'EQUITY_WEIGHTS_UPDATED',
    reviewer,
    `Updated rural/equity priority weights (Remoteness=${next.remotenessWeightPct}%, RuralBonus=${next.ruralBonusMultiplier}x)`,
    next.lastReviewedAt
  );

  return next;
}

export function confirmTransferReceipt(
  db: DatabaseSync,
  proposalId: string,
  receiverName: string,
  outcomeNote?: string
): { ok: boolean; message: string } {
  const row: any = db.prepare('SELECT * FROM transfer_proposals WHERE id = ?').get(proposalId);
  if (!row) {
    return { ok: false, message: `Transfer proposal ${proposalId} not found.` };
  }
  if (row.status === 'Delivered') {
    return { ok: false, message: `Proof-of-Rescue already confirmed Delivered on ${row.received_at ?? 'record'}.` };
  }
  if (row.status !== 'Approved' && row.status !== 'In Transit') {
    return {
      ok: false,
      message: `Cannot confirm delivery receipt while status is "${row.status}". Human approval must occur first.`,
    };
  }

  const nowIso = new Date().toISOString();
  const facSrc: any = db.prepare('SELECT code FROM facilities WHERE id = ?').get(row.source_facility_id);
  const facDst: any = db.prepare('SELECT code FROM facilities WHERE id = ?').get(row.destination_facility_id);
  const srcCode = facSrc?.code ?? row.source_facility_id;
  const dstCode = facDst?.code ?? row.destination_facility_id;

  const finalOutcome =
    outcomeNote?.trim() ||
    `Delivered & Cold-Chain Verified at ${dstCode} (${row.transfer_quantity} units received intact; stockout averted).`;

  db.prepare(`
    UPDATE transfer_proposals
    SET status = 'Delivered',
        received_at = ?,
        received_by = ?,
        final_outcome = ?,
        dispatched_at = COALESCE(dispatched_at, reviewed_at, ?)
    WHERE id = ?
  `).run(nowIso, receiverName, finalOutcome, nowIso, proposalId);

  const destBatch: any = db
    .prepare(
      `SELECT id, transfer_history_json FROM inventory_batches
       WHERE facility_id = ? AND medicine_id = ? AND quantity > 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(row.destination_facility_id, row.medicine_id);

  if (destBatch) {
    let hist: any[] = [];
    try {
      hist = JSON.parse(destBatch.transfer_history_json ?? '[]');
    } catch {
      hist = [];
    }
    hist.push({
      timestamp: nowIso.slice(0, 16).replace('T', ' ') + ' UTC',
      fromFacilityCode: srcCode,
      toFacilityCode: dstCode,
      quantity: row.transfer_quantity,
      proposalId,
      status: 'Delivered',
    });
    db.prepare('UPDATE inventory_batches SET transfer_history_json = ? WHERE id = ?').run(
      JSON.stringify(hist),
      destBatch.id
    );
  }

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'PROOF_OF_RESCUE_DELIVERED',
    receiverName,
    `Confirmed physical receipt for ${proposalId} at ${dstCode} (${row.transfer_quantity} units). Outcome: ${finalOutcome}`,
    nowIso
  );

  return {
    ok: true,
    message: `Proof-of-Rescue completed: ${proposalId} marked Delivered at ${dstCode} by ${receiverName}.`,
  };
}

export function setOutbreakSimulation(
  db: DatabaseSync,
  params: {
    outbreakType: OutbreakType;
    severityMultiplier?: number;
    affectedStates?: string[];
    affectedMedicineIds?: string[];
  }
): void {
  const presets: Record<
    OutbreakType,
    { states: string[]; meds: string[]; mult: number; label: string }
  > = {
    none: { states: [], meds: [], mult: 1.0, label: 'Cleared Outbreak Mode' },
    dengue: {
      states: ['Maharashtra', 'Karnataka', 'Uttar Pradesh', 'Odisha'],
      meds: ['MED-01', 'MED-02', 'MED-09', 'MED-16', 'MED-18'],
      mult: 1.85,
      label: 'Dengue Hemorrhagic / IV Fluid Surge',
    },
    malaria: {
      states: ['Maharashtra', 'Odisha', 'Chhattisgarh', 'Jharkhand', 'Assam'],
      meds: ['MED-01', 'MED-02', 'MED-03', 'MED-17'],
      mult: 1.75,
      label: 'Monsoon Malaria Spike',
    },
    seasonal_respiratory: {
      states: ['Delhi NCR', 'Uttar Pradesh', 'Bihar', 'Himachal Pradesh', 'Rajasthan'],
      meds: ['MED-X', 'MED-03', 'MED-04', 'MED-05', 'MED-08', 'MED-15', 'MED-19'],
      mult: 1.95,
      label: 'Seasonal Acute Respiratory Surge',
    },
    custom_spike: {
      states: [],
      meds: ['MED-X', 'MED-02', 'MED-04', 'MED-05'],
      mult: 2.1,
      label: 'Custom Public-Health Demand Surge',
    },
  };

  const preset = presets[params.outbreakType] ?? presets.none;
  const mult =
    params.outbreakType === 'none'
      ? 1.0
      : Math.max(1.1, Math.min(4.0, Number(params.severityMultiplier ?? preset.mult)));
  const states = params.affectedStates && params.affectedStates.length > 0 ? params.affectedStates : preset.states;
  const meds =
    params.affectedMedicineIds && params.affectedMedicineIds.length > 0
      ? params.affectedMedicineIds
      : preset.meds;
  const nowIso = new Date().toISOString();

  db.prepare(`
    UPDATE outbreak_state
    SET active_outbreak = ?, severity_multiplier = ?, affected_states_json = ?, affected_medicines_json = ?, triggered_at = ?
    WHERE id = 1
  `).run(
    params.outbreakType,
    mult,
    JSON.stringify(states),
    JSON.stringify(meds),
    params.outbreakType === 'none' ? null : nowIso
  );

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'OUTBREAK_SIMULATION_UPDATED',
    'Outbreak Demand Forecaster',
    `${preset.label} (${params.outbreakType}, ${mult.toFixed(2)}x across ${states.length || 'all'} states)`,
    nowIso
  );
}

export function triggerRouteDisaster(
  db: DatabaseSync,
  params: {
    routeId: string;
    disasterType: 'Flood' | 'Road Block' | 'Cold-Van Fault' | 'Restore';
  }
): { ok: boolean; message: string } {
  const route: any = db.prepare('SELECT * FROM transport_routes WHERE id = ?').get(params.routeId);
  if (!route) {
    return { ok: false, message: `Transport route ${params.routeId} not found.` };
  }

  const nowIso = new Date().toISOString();
  if (params.disasterType === 'Restore') {
    db.prepare('UPDATE transport_routes SET is_disrupted = 0, disruption_reason = NULL WHERE id = ?').run(
      params.routeId
    );
    db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
      'ROUTE_RESTORED',
      'Disaster & Route Intelligence',
      `Restored corridor ${route.from_facility_id} -> ${route.to_facility_id} (${params.routeId}) to normal transit.`,
      nowIso
    );
    return { ok: true, message: `Corridor ${params.routeId} restored to operational status.` };
  }

  const reasonMap = {
    Flood: 'Simulated Flood — Highway Submerged / Bridge Closed',
    'Road Block': 'Simulated Landslide / Road Block — Corridor Closed',
    'Cold-Van Fault': 'Simulated Cold-Van Refrigeration Compressor Fault (2-8°C Unsafe)',
  };
  const reason = reasonMap[params.disasterType];

  db.prepare('UPDATE transport_routes SET is_disrupted = 1, disruption_reason = ? WHERE id = ?').run(
    reason,
    params.routeId
  );

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'ROUTE_DISASTER_TRIGGERED',
    'Disaster & Route Intelligence',
    `Disrupted corridor ${route.from_facility_id} -> ${route.to_facility_id} (${params.routeId}): ${reason}`,
    nowIso
  );

  return { ok: true, message: `Triggered ${params.disasterType} on corridor ${params.routeId}; optimizer re-routing active.` };
}

export function startNationalCrisisMission(
  db: DatabaseSync,
  computeOverviewFn: () => {
    predictions: StockoutPrediction[];
    proposals: TransferProposal[];
    digitalTwin: { beforeMetrics: { criticalShortages: number }; afterMetrics: { criticalShortages: number } };
  }
): RescueMissionSession {
  resetAndSeedDatabase(db);

  // Trigger an acute national respiratory + regional demand crisis & corridor flood to showcase full workflow
  db.prepare(`
    UPDATE simulation_state
    SET active_scenario = 'multiple_shortages',
        scenario_title = 'NATIONAL CRISIS MISSION · Acute Multi-Hospital Essential Supply Shock',
        scenario_description = 'Simulated national emergency: acute respiratory & ICU demand surge across priority hospitals + flooded Mumbai→Nagpur highway corridor forcing Truth-Verified AI re-routing.',
        triggered_at = ?,
        demand_multiplier = 2.15,
        lead_time_delta_days = 4,
        affected_facility_ids = '["FAC-A","FAC-D","FAC-H","FAC-M"]'
    WHERE id = 1
  `).run(SIM_CURRENT_DATE + 'T11:30:00Z');

  setOutbreakSimulation(db, {
    outbreakType: 'seasonal_respiratory',
    severityMultiplier: 1.65,
  });

  db.prepare(`
    UPDATE transport_routes
    SET is_disrupted = 1,
        disruption_reason = 'Simulated Flood — Corridor Temporarily Impassable'
    WHERE from_facility_id = 'FAC-B' AND to_facility_id = 'FAC-H'
  `).run();

  const overview = computeOverviewFn();
  const topCritical = overview.predictions
    .filter((p) => p.riskCategory === 'Critical')
    .sort((a, b) => a.estimatedDaysRemaining - b.estimatedDaysRemaining)[0];

  const primaryProp =
    overview.proposals.find(
      (p) => p.proofReport?.overallStatus === 'PROVEN_SAFE' && p.status === 'Pending Approval'
    ) ?? overview.proposals[0];

  const missionId = `MISSION-${Date.now().toString().slice(-6)}`;
  const nowIso = new Date().toISOString();

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'NATIONAL_CRISIS_MISSION_STARTED',
    'Command Center',
    `Launched National Medicine Crisis Mission ${missionId}; primary safe proposal ${primaryProp?.id ?? 'N/A'} staged for human authorization.`,
    nowIso
  );

  return {
    missionId,
    startedAt: nowIso,
    title: 'National Medicine Crisis Rescue Mission',
    targetFacilityCode: topCritical?.facilityCode ?? primaryProp?.destinationFacilityCode ?? 'FAC-A',
    targetMedicineName: topCritical?.medicineName ?? primaryProp?.medicineName ?? 'Oxygen Cylinders',
    primaryProposalId: primaryProp?.id ?? '',
    criticalBefore: overview.digitalTwin.beforeMetrics.criticalShortages,
    projectedCriticalAfter: overview.digitalTwin.afterMetrics.criticalShortages,
    stage: primaryProp ? 'AWAITING_APPROVAL' : 'COMPLETED',
    steps: [
      { id: 1, phase: 'PREDICT', label: 'Outbreak & Holt-Winters + GBDT Surge Forecast', detail: `Detected ${overview.digitalTwin.beforeMetrics.criticalShortages} acute shortage pairs across priority & rural hubs.`, completed: true },
      { id: 2, phase: 'VERIFY', label: 'Truth Engine & Cold-Chain Audit', detail: 'Excluded unverified, negative, duplicate, expired, and damaged batches from usable supply pool.', completed: true },
      { id: 3, phase: 'EXPLAIN', label: '12-Item Explainable AI Decision Brief Generated', detail: `Ranked ${topCritical?.facilityCode ?? 'critical'} deficit with empirical MAE accuracy & counterfactual donor rejections.`, completed: true },
      { id: 4, phase: 'OPTIMIZE', label: 'Constraint-Aware & Flood Re-Routing Optimizer', detail: primaryProp ? `Selected ${primaryProp.sourceFacilityCode} → ${primaryProp.destinationFacilityCode} (${primaryProp.transferQuantity} ${primaryProp.unit}, Batch ${primaryProp.batchNumber}) passing all Proof gates.` : 'Evaluated feasible donor corridors.', completed: true },
      { id: 5, phase: 'APPROVE', label: 'Mandatory Human Officer Authorization (ADMIN)', detail: 'Blocked automatic movement until Chief Supply Officer reviews Proof checks & signs off.', completed: false },
      { id: 6, phase: 'RESCUE', label: 'Proof-of-Rescue Dispatch & Receiving Confirmation', detail: 'Marks In Transit -> Delivered with timestamp, receiving officer, and hash-chained audit seal.', completed: false },
      { id: 7, phase: 'MEASURE', label: 'Impact Delta & Scientific Validation Update', detail: `Projects drop from ${overview.digitalTwin.beforeMetrics.criticalShortages} to ${overview.digitalTwin.afterMetrics.criticalShortages} critical shortages.`, completed: false },
    ],
  };
}



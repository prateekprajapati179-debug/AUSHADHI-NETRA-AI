import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import type { BackupSnapshotMeta } from '../shared/types.js';
import { isServerlessRuntime } from './db.js';

function getBackupsDir(): string {
  if (isServerlessRuntime()) {
    return path.join(os.tmpdir(), 'aushadhi_backups');
  }
  try {
    fs.accessSync(process.cwd(), fs.constants.W_OK);
    return path.resolve(process.cwd(), 'backups');
  } catch {
    return path.join(os.tmpdir(), 'aushadhi_backups');
  }
}

function ensureBackupsDir(): string {
  const dir = getBackupsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function resolveSafeBackupPath(filename: string): string {
  const baseDir = ensureBackupsDir();
  if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    throw new Error('Blocked unsafe backup path traversal attempt.');
  }
  const cleanName = path.basename(filename);
  if (cleanName !== filename || !/^[a-zA-Z0-9._-]+\.json$/.test(cleanName)) {
    throw new Error('Invalid backup filename format.');
  }
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Blocked unsafe backup path traversal attempt.');
  }
  return resolved;
}

export function createDatabaseBackupSnapshot(
  db: DatabaseSync,
  actorName: string
): BackupSnapshotMeta {
  const createdAt = new Date().toISOString();
  const stamp = createdAt.replace(/[:.]/g, '-');
  const filename = `aushadhi-backup-${stamp}.json`;
  const targetPath = resolveSafeBackupPath(filename);

  const tables = {
    facilities: db.prepare('SELECT * FROM facilities').all(),
    medicines: db.prepare('SELECT * FROM medicines').all(),
    inventory_batches: db.prepare('SELECT * FROM inventory_batches').all(),
    pending_orders: db.prepare('SELECT * FROM pending_orders').all(),
    transport_routes: db.prepare('SELECT * FROM transport_routes').all(),
    transfer_proposals: db.prepare('SELECT * FROM transfer_proposals').all(),
    simulation_state: db.prepare('SELECT * FROM simulation_state').all(),
    equity_priority_config: db.prepare('SELECT * FROM equity_priority_config').all(),
    evidence_vault: db.prepare('SELECT * FROM evidence_vault').all(),
    inventory_truth_audits: db.prepare('SELECT * FROM inventory_truth_audits').all(),
    phc_voice_transactions: db.prepare('SELECT * FROM phc_voice_transactions').all(),
    outbreak_state: db.prepare('SELECT * FROM outbreak_state').all(),
  };

  const payloadString = JSON.stringify(
    {
      schemaVersion: 1,
      createdAt,
      createdBy: actorName,
      tables,
    },
    null,
    2
  );
  const sha256 = crypto.createHash('sha256').update(payloadString).digest('hex');

  fs.writeFileSync(targetPath, payloadString, 'utf8');

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'SYSTEM_BACKUP_CREATED',
    actorName,
    `Created encrypted-checksum SQLite JSON snapshot ${filename} (SHA-256: ${sha256.slice(0, 12)}...).`,
    createdAt
  );

  return {
    filename,
    createdAt,
    sizeBytes: Buffer.byteLength(payloadString, 'utf8'),
    sha256,
    recordCounts: {
      facilities: tables.facilities.length,
      medicines: tables.medicines.length,
      batches: tables.inventory_batches.length,
      proposals: tables.transfer_proposals.length,
      evidenceVault: tables.evidence_vault.length,
      truthAudits: tables.inventory_truth_audits.length,
      voiceTx: tables.phc_voice_transactions.length,
    },
  };
}

export function listDatabaseBackups(): BackupSnapshotMeta[] {
  const dir = ensureBackupsDir();
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json') && /^[a-zA-Z0-9._-]+\.json$/.test(f))
    .sort()
    .reverse()
    .slice(0, 20);

  return files.map((filename) => {
    const filePath = resolveSafeBackupPath(filename);
    const raw = fs.readFileSync(filePath, 'utf8');
    const sha256 = crypto.createHash('sha256').update(raw).digest('hex');
    const stat = fs.statSync(filePath);
    try {
      const parsed = JSON.parse(raw) as any;
      const t = parsed.tables ?? {};
      return {
        filename,
        createdAt: parsed.createdAt ?? stat.mtime.toISOString(),
        sizeBytes: stat.size,
        sha256,
        recordCounts: {
          facilities: Array.isArray(t.facilities) ? t.facilities.length : 0,
          medicines: Array.isArray(t.medicines) ? t.medicines.length : 0,
          batches: Array.isArray(t.inventory_batches) ? t.inventory_batches.length : 0,
          proposals: Array.isArray(t.transfer_proposals) ? t.transfer_proposals.length : 0,
          evidenceVault: Array.isArray(t.evidence_vault) ? t.evidence_vault.length : 0,
          truthAudits: Array.isArray(t.inventory_truth_audits) ? t.inventory_truth_audits.length : 0,
          voiceTx: Array.isArray(t.phc_voice_transactions) ? t.phc_voice_transactions.length : 0,
        },
      };
    } catch {
      return {
        filename,
        createdAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
        sha256,
        recordCounts: {
          facilities: 0,
          medicines: 0,
          batches: 0,
          proposals: 0,
          evidenceVault: 0,
          truthAudits: 0,
          voiceTx: 0,
        },
      };
    }
  });
}

export function restoreDatabaseBackupSnapshot(
  db: DatabaseSync,
  filename: string,
  actorName: string
): { ok: boolean; message: string } {
  let targetPath: string;
  try {
    targetPath = resolveSafeBackupPath(filename);
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Invalid backup filename.' };
  }
  if (!fs.existsSync(targetPath)) {
    return { ok: false, message: `Backup snapshot '${filename}' not found.` };
  }
  const raw = fs.readFileSync(targetPath, 'utf8');
  const parsed = JSON.parse(raw) as any;
  const t = parsed?.tables;
  if (
    !t ||
    !Array.isArray(t.facilities) ||
    !Array.isArray(t.medicines) ||
    !Array.isArray(t.inventory_batches)
  ) {
    return { ok: false, message: 'Corrupted or incompatible backup snapshot schema.' };
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN TRANSACTION;');
  try {
    db.exec(`
      DELETE FROM evidence_vault;
      DELETE FROM transfer_proposals;
      DELETE FROM pending_orders;
      DELETE FROM inventory_batches;
      DELETE FROM transport_routes;
      DELETE FROM medicines;
      DELETE FROM facilities;
      DELETE FROM simulation_state;
      DELETE FROM equity_priority_config;
      DELETE FROM inventory_truth_audits;
      DELETE FROM phc_voice_transactions;
      DELETE FROM outbreak_state;
    `);

    const insertFac = db.prepare(`
      INSERT INTO facilities (id, code, name, city, state, tier, lat, lng, bed_capacity, icu_beds, cold_chain_capable, storage_reliability, priority_weight, population_served, remoteness_score, route_accessibility_score, storage_capacity_units)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.facilities) {
      insertFac.run(r.id, r.code, r.name, r.city, r.state, r.tier, r.lat, r.lng, r.bed_capacity, r.icu_beds, r.cold_chain_capable, r.storage_reliability, r.priority_weight, r.population_served, r.remoteness_score, r.route_accessibility_score, r.storage_capacity_units);
    }

    const insertMed = db.prepare(`
      INSERT INTO medicines (id, code, name, generic_name, category, unit, strength, dosage_form, compatible_pack_units_json, is_essential, criticality_weight, storage_requirement, min_shelf_life_days_for_transfer, unit_cost_inr, default_lead_time_days)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.medicines) {
      insertMed.run(r.id, r.code, r.name, r.generic_name, r.category, r.unit, r.strength, r.dosage_form, r.compatible_pack_units_json, r.is_essential, r.criticality_weight, r.storage_requirement, r.min_shelf_life_days_for_transfer, r.unit_cost_inr, r.default_lead_time_days);
    }

    const insertRoute = db.prepare(`
      INSERT INTO transport_routes (id, from_facility_id, to_facility_id, distance_km, transit_hours, cold_chain_supported, transport_cost_per_unit_inr, is_disrupted, disruption_reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.transport_routes ?? []) {
      insertRoute.run(r.id, r.from_facility_id, r.to_facility_id, r.distance_km, r.transit_hours, r.cold_chain_supported, r.transport_cost_per_unit_inr, r.is_disrupted, r.disruption_reason);
    }

    const insertBatch = db.prepare(`
      INSERT INTO inventory_batches (id, facility_id, medicine_id, batch_number, manufacturer, strength, dosage_form, pack_unit, manufactured_date, expiry_date, quantity, storage_condition, storage_verified, is_recalled, quality_status, temperature_history_json, transfer_history_json, verification_history_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.inventory_batches) {
      insertBatch.run(r.id, r.facility_id, r.medicine_id, r.batch_number, r.manufacturer, r.strength, r.dosage_form, r.pack_unit, r.manufactured_date, r.expiry_date, r.quantity, r.storage_condition, r.storage_verified, r.is_recalled, r.quality_status, r.temperature_history_json, r.transfer_history_json, r.verification_history_json);
    }

    const insertPo = db.prepare(`
      INSERT INTO pending_orders (id, facility_id, medicine_id, quantity, expected_arrival_date, supplier_name, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.pending_orders ?? []) {
      insertPo.run(r.id, r.facility_id, r.medicine_id, r.quantity, r.expected_arrival_date, r.supplier_name, r.status);
    }

    const insertProp = db.prepare(`
      INSERT INTO transfer_proposals (id, source_facility_id, destination_facility_id, medicine_id, batch_id, transfer_quantity, distance_km, estimated_arrival_hours, transport_cost_inr, reason, risk_reduction_pct, fairness_priority_score, is_expiry_rescue, status, created_at, reviewed_by, reviewed_at, source_stock_before, dest_stock_before, dispatched_at, received_at, received_by, final_outcome)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.transfer_proposals ?? []) {
      insertProp.run(r.id, r.source_facility_id, r.destination_facility_id, r.medicine_id, r.batch_id, r.transfer_quantity, r.distance_km, r.estimated_arrival_hours, r.transport_cost_inr, r.reason, r.risk_reduction_pct, r.fairness_priority_score, r.is_expiry_rescue, r.status, r.created_at, r.reviewed_by, r.reviewed_at, r.source_stock_before, r.dest_stock_before, r.dispatched_at ?? null, r.received_at ?? null, r.received_by ?? null, r.final_outcome ?? null);
    }

    const insertSim = db.prepare(`
      INSERT INTO simulation_state (id, active_scenario, scenario_title, scenario_description, triggered_at, live_demo_mode, live_demo_step, demand_multiplier, lead_time_delta_days, affected_facility_ids)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.simulation_state ?? []) {
      insertSim.run(r.id, r.active_scenario, r.scenario_title, r.scenario_description, r.triggered_at, r.live_demo_mode, r.live_demo_step, r.demand_multiplier, r.lead_time_delta_days, r.affected_facility_ids);
    }

    const insertEq = db.prepare(`
      INSERT INTO equity_priority_config (id, urgency_weight_pct, stockout_time_weight_pct, demand_weight_pct, remoteness_weight_pct, accessibility_weight_pct, population_weight_pct, rural_bonus_multiplier, last_reviewed_by, last_reviewed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.equity_priority_config ?? []) {
      insertEq.run(r.id, r.urgency_weight_pct, r.stockout_time_weight_pct, r.demand_weight_pct, r.remoteness_weight_pct, r.accessibility_weight_pct, r.population_weight_pct, r.rural_bonus_multiplier, r.last_reviewed_by, r.last_reviewed_at);
    }

    const insertEv = db.prepare(`
      INSERT INTO evidence_vault (id, seq_index, prev_hash, record_hash, proposal_id, event_type, record_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.evidence_vault ?? []) {
      insertEv.run(r.id, r.seq_index, r.prev_hash, r.record_hash, r.proposal_id, r.event_type, r.record_json, r.created_at);
    }

    const insertAudit = db.prepare(`
      INSERT INTO inventory_truth_audits (id, facility_id, medicine_id, batch_id, digital_qty, physical_qty, variance_qty, issue_type, status, verified_by, notes, audited_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.inventory_truth_audits ?? []) {
      insertAudit.run(r.id, r.facility_id, r.medicine_id, r.batch_id, r.digital_qty, r.physical_qty, r.variance_qty, r.issue_type, r.status, r.verified_by, r.notes, r.audited_at);
    }

    const insertVoice = db.prepare(`
      INSERT INTO phc_voice_transactions (client_tx_id, facility_id, medicine_id, action, quantity, unit, raw_transcript, language, actor, synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.phc_voice_transactions ?? []) {
      insertVoice.run(r.client_tx_id, r.facility_id, r.medicine_id, r.action, r.quantity, r.unit, r.raw_transcript, r.language, r.actor, r.synced_at);
    }

    const insertOut = db.prepare(`
      INSERT INTO outbreak_state (id, active_outbreak, severity_multiplier, affected_states_json, affected_medicines_json, triggered_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const r of t.outbreak_state ?? []) {
      insertOut.run(r.id, r.active_outbreak, r.severity_multiplier, r.affected_states_json, r.affected_medicines_json, r.triggered_at);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'SYSTEM_BACKUP_RESTORED',
    actorName,
    `Restored national supply SQLite state cleanly from snapshot ${filename}.`,
    new Date().toISOString()
  );

  return { ok: true, message: `Restored SQLite state from snapshot '${filename}'.` };
}

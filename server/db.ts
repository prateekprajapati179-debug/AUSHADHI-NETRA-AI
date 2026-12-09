import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import os from 'os';
import path from 'path';

let dbInstance: DatabaseSync | null = null;
let resolvedDbPath = '';

export function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NOW_REGION
  );
}

function isDirWritable(dir: string): boolean {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function getRuntimeStorageInfo() {
  const serverless = isServerlessRuntime() || !isDirWritable(process.cwd());
  return {
    environment: serverless ? 'vercel-serverless' : 'local-node',
    storageMode: serverless ? 'ephemeral-serverless-tmp' : 'local-sqlite-file',
    dbPath: resolvedDbPath || (serverless ? path.join(os.tmpdir(), 'aushadhi_netra.db') : path.resolve(process.cwd(), 'aushadhi_netra.db')),
  };
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    const useTmp = isServerlessRuntime() || !isDirWritable(process.cwd());
    resolvedDbPath = useTmp
      ? path.join(os.tmpdir(), 'aushadhi_netra.db')
      : path.resolve(process.cwd(), 'aushadhi_netra.db');

    dbInstance = new DatabaseSync(resolvedDbPath);
    try {
      dbInstance.exec('PRAGMA journal_mode = WAL;');
    } catch {
      // Fallback safely if /tmp or container FS disallows WAL mode
    }
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initializeSchema(dbInstance);
  }
  return dbInstance;
}

export function initializeSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS facilities (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      tier TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      bed_capacity INTEGER NOT NULL,
      icu_beds INTEGER NOT NULL,
      cold_chain_capable INTEGER NOT NULL,
      storage_reliability REAL NOT NULL,
      priority_weight REAL NOT NULL,
      population_served INTEGER NOT NULL DEFAULT 500000,
      remoteness_score REAL NOT NULL DEFAULT 2.0,
      route_accessibility_score REAL NOT NULL DEFAULT 8.5,
      storage_capacity_units INTEGER NOT NULL DEFAULT 6000
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      generic_name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit TEXT NOT NULL,
      strength TEXT NOT NULL DEFAULT 'Standard',
      dosage_form TEXT NOT NULL DEFAULT 'Unit Pack',
      compatible_pack_units_json TEXT NOT NULL DEFAULT '[]',
      is_essential INTEGER NOT NULL,
      criticality_weight INTEGER NOT NULL,
      storage_requirement TEXT NOT NULL,
      min_shelf_life_days_for_transfer INTEGER NOT NULL,
      unit_cost_inr REAL NOT NULL,
      default_lead_time_days INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_batches (
      id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      batch_number TEXT NOT NULL,
      manufacturer TEXT NOT NULL DEFAULT 'Cipla Ltd',
      strength TEXT NOT NULL DEFAULT '',
      dosage_form TEXT NOT NULL DEFAULT '',
      pack_unit TEXT NOT NULL DEFAULT '',
      manufactured_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      storage_condition TEXT NOT NULL,
      storage_verified INTEGER NOT NULL,
      is_recalled INTEGER NOT NULL,
      quality_status TEXT NOT NULL DEFAULT 'Verified QA',
      temperature_history_json TEXT NOT NULL DEFAULT '[]',
      transfer_history_json TEXT NOT NULL DEFAULT '[]',
      verification_history_json TEXT NOT NULL DEFAULT '[]',
      FOREIGN KEY (facility_id) REFERENCES facilities(id),
      FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    );

    CREATE TABLE IF NOT EXISTS consumption_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      date TEXT NOT NULL,
      units_consumed REAL NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES facilities(id),
      FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    );

    CREATE INDEX IF NOT EXISTS idx_consumption_fac_med
      ON consumption_history(facility_id, medicine_id, date);

    CREATE TABLE IF NOT EXISTS pending_orders (
      id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      expected_arrival_date TEXT NOT NULL,
      supplier_name TEXT NOT NULL,
      status TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES facilities(id),
      FOREIGN KEY (medicine_id) REFERENCES medicines(id)
    );

    CREATE TABLE IF NOT EXISTS transport_routes (
      id TEXT PRIMARY KEY,
      from_facility_id TEXT NOT NULL,
      to_facility_id TEXT NOT NULL,
      distance_km REAL NOT NULL,
      transit_hours REAL NOT NULL,
      cold_chain_supported INTEGER NOT NULL,
      transport_cost_per_unit_inr REAL NOT NULL,
      is_disrupted INTEGER NOT NULL DEFAULT 0,
      disruption_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS transfer_proposals (
      id TEXT PRIMARY KEY,
      source_facility_id TEXT NOT NULL,
      destination_facility_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      transfer_quantity INTEGER NOT NULL,
      distance_km REAL NOT NULL,
      estimated_arrival_hours REAL NOT NULL,
      transport_cost_inr REAL NOT NULL,
      reason TEXT NOT NULL,
      risk_reduction_pct REAL NOT NULL,
      fairness_priority_score REAL NOT NULL,
      is_expiry_rescue INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reviewed_by TEXT,
      reviewed_at TEXT,
      source_stock_before INTEGER,
      dest_stock_before INTEGER
    );

    CREATE TABLE IF NOT EXISTS simulation_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      active_scenario TEXT NOT NULL,
      scenario_title TEXT NOT NULL,
      scenario_description TEXT NOT NULL,
      triggered_at TEXT,
      live_demo_mode INTEGER NOT NULL DEFAULT 0,
      live_demo_step INTEGER NOT NULL DEFAULT 0,
      demand_multiplier REAL NOT NULL DEFAULT 1.0,
      lead_time_delta_days INTEGER NOT NULL DEFAULT 0,
      affected_facility_ids TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS equity_priority_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      urgency_weight_pct REAL NOT NULL DEFAULT 25,
      stockout_time_weight_pct REAL NOT NULL DEFAULT 25,
      demand_weight_pct REAL NOT NULL DEFAULT 15,
      remoteness_weight_pct REAL NOT NULL DEFAULT 15,
      accessibility_weight_pct REAL NOT NULL DEFAULT 10,
      population_weight_pct REAL NOT NULL DEFAULT 10,
      rural_bonus_multiplier REAL NOT NULL DEFAULT 1.35,
      last_reviewed_by TEXT NOT NULL DEFAULT 'National Supply Equity Committee',
      last_reviewed_at TEXT NOT NULL DEFAULT '2026-12-08T08:00:00Z'
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evidence_vault (
      id TEXT PRIMARY KEY,
      seq_index INTEGER NOT NULL DEFAULT 0,
      prev_hash TEXT NOT NULL DEFAULT 'GENESIS-0000000000000000',
      record_hash TEXT NOT NULL DEFAULT '',
      proposal_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      record_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_truth_audits (
      id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      batch_id TEXT NOT NULL,
      digital_qty INTEGER NOT NULL,
      physical_qty INTEGER NOT NULL,
      variance_qty INTEGER NOT NULL,
      issue_type TEXT NOT NULL,
      status TEXT NOT NULL,
      verified_by TEXT NOT NULL,
      notes TEXT NOT NULL,
      audited_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS phc_voice_transactions (
      client_tx_id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      medicine_id TEXT NOT NULL,
      action TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit TEXT NOT NULL,
      raw_transcript TEXT NOT NULL,
      language TEXT NOT NULL,
      actor TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbreak_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      active_outbreak TEXT NOT NULL DEFAULT 'none',
      severity_multiplier REAL NOT NULL DEFAULT 1.0,
      affected_states_json TEXT NOT NULL DEFAULT '[]',
      affected_medicines_json TEXT NOT NULL DEFAULT '[]',
      triggered_at TEXT
    );
  `);

  // Safe migrations for pre-existing SQLite database files
  const facCols = db.prepare(`PRAGMA table_info(facilities)`).all() as { name: string }[];
  if (!facCols.some((c) => c.name === 'population_served')) {
    db.exec(`ALTER TABLE facilities ADD COLUMN population_served INTEGER NOT NULL DEFAULT 500000;`);
  }
  if (!facCols.some((c) => c.name === 'remoteness_score')) {
    db.exec(`ALTER TABLE facilities ADD COLUMN remoteness_score REAL NOT NULL DEFAULT 2.0;`);
  }
  if (!facCols.some((c) => c.name === 'route_accessibility_score')) {
    db.exec(`ALTER TABLE facilities ADD COLUMN route_accessibility_score REAL NOT NULL DEFAULT 8.5;`);
  }
  if (!facCols.some((c) => c.name === 'storage_capacity_units')) {
    db.exec(`ALTER TABLE facilities ADD COLUMN storage_capacity_units INTEGER NOT NULL DEFAULT 6000;`);
  }

  const medCols = db.prepare(`PRAGMA table_info(medicines)`).all() as { name: string }[];
  if (!medCols.some((c) => c.name === 'strength')) {
    db.exec(`ALTER TABLE medicines ADD COLUMN strength TEXT NOT NULL DEFAULT 'Standard';`);
  }
  if (!medCols.some((c) => c.name === 'dosage_form')) {
    db.exec(`ALTER TABLE medicines ADD COLUMN dosage_form TEXT NOT NULL DEFAULT 'Unit Pack';`);
  }
  if (!medCols.some((c) => c.name === 'compatible_pack_units_json')) {
    db.exec(`ALTER TABLE medicines ADD COLUMN compatible_pack_units_json TEXT NOT NULL DEFAULT '[]';`);
  }

  const simCols = db.prepare(`PRAGMA table_info(simulation_state)`).all() as { name: string }[];
  if (!simCols.some((c) => c.name === 'affected_facility_ids')) {
    db.exec(`ALTER TABLE simulation_state ADD COLUMN affected_facility_ids TEXT NOT NULL DEFAULT '[]';`);
  }

  const batchCols = db.prepare(`PRAGMA table_info(inventory_batches)`).all() as { name: string }[];
  if (!batchCols.some((c) => c.name === 'manufacturer')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN manufacturer TEXT NOT NULL DEFAULT 'Cipla Ltd';`);
  }
  if (!batchCols.some((c) => c.name === 'strength')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN strength TEXT NOT NULL DEFAULT '';`);
  }
  if (!batchCols.some((c) => c.name === 'dosage_form')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN dosage_form TEXT NOT NULL DEFAULT '';`);
  }
  if (!batchCols.some((c) => c.name === 'pack_unit')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN pack_unit TEXT NOT NULL DEFAULT '';`);
  }
  if (!batchCols.some((c) => c.name === 'quality_status')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN quality_status TEXT NOT NULL DEFAULT 'Verified QA';`);
  }
  if (!batchCols.some((c) => c.name === 'temperature_history_json')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN temperature_history_json TEXT NOT NULL DEFAULT '[]';`);
  }
  if (!batchCols.some((c) => c.name === 'transfer_history_json')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN transfer_history_json TEXT NOT NULL DEFAULT '[]';`);
  }
  if (!batchCols.some((c) => c.name === 'verification_history_json')) {
    db.exec(`ALTER TABLE inventory_batches ADD COLUMN verification_history_json TEXT NOT NULL DEFAULT '[]';`);
  }

  const propCols = db.prepare(`PRAGMA table_info(transfer_proposals)`).all() as { name: string }[];
  if (!propCols.some((c) => c.name === 'source_stock_before')) {
    db.exec(`ALTER TABLE transfer_proposals ADD COLUMN source_stock_before INTEGER;`);
  }
  if (!propCols.some((c) => c.name === 'dest_stock_before')) {
    db.exec(`ALTER TABLE transfer_proposals ADD COLUMN dest_stock_before INTEGER;`);
  }
  if (!propCols.some((c) => c.name === 'dispatched_at')) {
    db.exec(`ALTER TABLE transfer_proposals ADD COLUMN dispatched_at TEXT;`);
  }
  if (!propCols.some((c) => c.name === 'received_at')) {
    db.exec(`ALTER TABLE transfer_proposals ADD COLUMN received_at TEXT;`);
  }
  if (!propCols.some((c) => c.name === 'received_by')) {
    db.exec(`ALTER TABLE transfer_proposals ADD COLUMN received_by TEXT;`);
  }
  if (!propCols.some((c) => c.name === 'final_outcome')) {
    db.exec(`ALTER TABLE transfer_proposals ADD COLUMN final_outcome TEXT;`);
  }

  const evCols = db.prepare(`PRAGMA table_info(evidence_vault)`).all() as { name: string }[];
  if (!evCols.some((c) => c.name === 'seq_index')) {
    db.exec(`ALTER TABLE evidence_vault ADD COLUMN seq_index INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!evCols.some((c) => c.name === 'prev_hash')) {
    db.exec(`ALTER TABLE evidence_vault ADD COLUMN prev_hash TEXT NOT NULL DEFAULT 'GENESIS-0000000000000000';`);
  }
  if (!evCols.some((c) => c.name === 'record_hash')) {
    db.exec(`ALTER TABLE evidence_vault ADD COLUMN record_hash TEXT NOT NULL DEFAULT '';`);
  }
}

import { DatabaseSync } from 'node:sqlite';
import type {
  Facility,
  FacilityTruthScore,
  InventoryBatch,
  Medicine,
  TruthAnomalyRecord,
  TruthEngineReport,
} from '../shared/types.js';
import { SIM_CURRENT_DATE, diffDaysIso } from './seed.js';

export interface TruthEngineAuditOutput {
  report: TruthEngineReport;
  excludedBatchIds: Set<string>;
  physicalStockCaps: Map<string, number>; // key: `${facilityId}|${medicineId}` -> verified physical cap
}

/**
 * AI Inventory Truth Engine:
 * Scans ALL inventory batch rows (including <=0, duplicate lot numbers, missing telemetry, recalled/damaged),
 * consumption history spikes (>3.5σ), and cycle-count physical vs digital discrepancies.
 * Ensures unverified/corrupted/duplicate stock is NEVER treated as available supply.
 */
export function runInventoryTruthEngine(
  db: DatabaseSync,
  facilities: Facility[],
  medicines: Medicine[]
): TruthEngineAuditOutput {
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const medMap = new Map(medicines.map((m) => [m.id, m]));

  const allBatches = db
    .prepare('SELECT * FROM inventory_batches ORDER BY facility_id, medicine_id, id')
    .all() as any[];

  const auditRows = db
    .prepare('SELECT * FROM inventory_truth_audits ORDER BY audited_at DESC')
    .all() as any[];

  const anomalies: TruthAnomalyRecord[] = [];
  const excludedBatchIds = new Set<string>();
  const physicalStockCaps = new Map<string, number>();

  // 1. Detect duplicate batch numbers at the same facility + medicine
  const seenBatchKeys = new Map<string, any>();
  for (const row of allBatches) {
    const dupKey = `${row.facility_id}|${row.medicine_id}|${String(row.batch_number).trim().toUpperCase()}`;
    const existing = seenBatchKeys.get(dupKey);
    const fac = facMap.get(row.facility_id);
    const med = medMap.get(row.medicine_id);

    // Negative or impossible zero/negative quantities
    if (Number(row.quantity) < 0) {
      excludedBatchIds.add(row.id);
      anomalies.push({
        id: `TRUTH-NEG-${row.id}`,
        anomalyType: 'NEGATIVE_OR_IMPOSSIBLE_QTY',
        severity: 'Critical',
        facilityId: row.facility_id,
        facilityCode: fac?.code ?? row.facility_id,
        facilityName: fac?.name ?? row.facility_id,
        medicineId: row.medicine_id,
        medicineName: med?.name ?? row.medicine_id,
        batchId: row.id,
        batchNumber: row.batch_number,
        digitalQty: Number(row.quantity),
        verifiedPhysicalQty: 0,
        // Negative ledger entries are blocked from reducing physical inventory (0 positive units removed)
        excludedUnits: 0,
        status: 'EXCLUDED',
        detectionRule: 'Impossible Negative Ledger Quantity (< 0)',
        detail: `Batch ${row.batch_number} reports impossible negative balance (${row.quantity} ${med?.unit ?? 'units'}). Quarantined from stock summation.`,
        auditedAt: `${SIM_CURRENT_DATE}T08:00:00Z`,
      });
      continue;
    }

    if (existing) {
      // Both colliding duplicates without physical reconciliation are suspicious; exclude duplicate record strictly
      excludedBatchIds.add(row.id);
      if (row.quality_status !== 'Verified QA') {
        excludedBatchIds.add(existing.id);
      }
      anomalies.push({
        id: `TRUTH-DUP-${row.id}`,
        anomalyType: 'DUPLICATE_RECORD',
        severity: 'High',
        facilityId: row.facility_id,
        facilityCode: fac?.code ?? row.facility_id,
        facilityName: fac?.name ?? row.facility_id,
        medicineId: row.medicine_id,
        medicineName: med?.name ?? row.medicine_id,
        batchId: row.id,
        batchNumber: row.batch_number,
        digitalQty: Number(row.quantity),
        verifiedPhysicalQty: 0,
        excludedUnits: Number(row.quantity),
        status: 'EXCLUDED',
        detectionRule: 'Duplicate Facility + Medicine + Batch Lot ID',
        detail: `Duplicate batch lot ${row.batch_number} collided with ${existing.id}; phantom duplicate units (${row.quantity}) excluded from usable supply.`,
        auditedAt: `${SIM_CURRENT_DATE}T08:00:00Z`,
      });
      continue;
    }
    seenBatchKeys.set(dupKey, row);

    // Expired / Recalled / Damaged / Unverified Storage / Unknown Telemetry / Incompatible Dosage-Pack
    const daysLeft = diffDaysIso(SIM_CURRENT_DATE, row.expiry_date);
    const packIncompatible =
      Boolean(med) &&
      ((Boolean(row.strength) && row.strength !== med!.strength) ||
        (Boolean(row.dosage_form) && row.dosage_form !== med!.dosageForm) ||
        (Boolean(row.pack_unit) && !med!.compatiblePackUnits.includes(row.pack_unit)));

    if (
      daysLeft <= 0 ||
      Boolean(row.is_recalled) ||
      row.quality_status === 'Expired' ||
      row.quality_status === 'Damaged' ||
      row.quality_status === 'Quality Hold'
    ) {
      excludedBatchIds.add(row.id);
      anomalies.push({
        id: `TRUTH-QA-${row.id}`,
        anomalyType: 'EXPIRED_OR_RECALLED_OR_DAMAGED',
        severity: 'Critical',
        facilityId: row.facility_id,
        facilityCode: fac?.code ?? row.facility_id,
        facilityName: fac?.name ?? row.facility_id,
        medicineId: row.medicine_id,
        medicineName: med?.name ?? row.medicine_id,
        batchId: row.id,
        batchNumber: row.batch_number,
        digitalQty: Number(row.quantity),
        verifiedPhysicalQty: 0,
        excludedUnits: Math.max(0, Number(row.quantity)),
        status: 'EXCLUDED',
        detectionRule: 'QA Integrity / Expiry / Recall Exclusion',
        detail: `Status ${row.quality_status}${row.is_recalled ? ' (Recalled)' : ''}${daysLeft <= 0 ? ` (Expired ${Math.abs(daysLeft)}d ago)` : ''}; ${row.quantity} ${med?.unit ?? 'units'} barred from usable stock.`,
        auditedAt: `${SIM_CURRENT_DATE}T08:00:00Z`,
      });
    } else if (!Boolean(row.storage_verified) || row.quality_status === 'Unknown Telemetry') {
      excludedBatchIds.add(row.id);
      anomalies.push({
        id: `TRUTH-TEL-${row.id}`,
        anomalyType: 'MISSING_TELEMETRY',
        severity: 'High',
        facilityId: row.facility_id,
        facilityCode: fac?.code ?? row.facility_id,
        facilityName: fac?.name ?? row.facility_id,
        medicineId: row.medicine_id,
        medicineName: med?.name ?? row.medicine_id,
        batchId: row.id,
        batchNumber: row.batch_number,
        digitalQty: Number(row.quantity),
        verifiedPhysicalQty: 0,
        excludedUnits: Math.max(0, Number(row.quantity)),
        status: 'EXCLUDED',
        detectionRule: 'Cold-Chain Telemetry Verification Gate',
        detail: `Batch ${row.batch_number} lacks verified storage telemetry (${row.quality_status}); ${row.quantity} ${med?.unit ?? 'units'} treated as unverified and excluded until QA clearance.`,
        auditedAt: `${SIM_CURRENT_DATE}T08:00:00Z`,
      });
    } else if (packIncompatible) {
      excludedBatchIds.add(row.id);
      anomalies.push({
        id: `TRUTH-PACK-${row.id}`,
        anomalyType: 'PHYSICAL_DIGITAL_DISCREPANCY',
        severity: 'High',
        facilityId: row.facility_id,
        facilityCode: fac?.code ?? row.facility_id,
        facilityName: fac?.name ?? row.facility_id,
        medicineId: row.medicine_id,
        medicineName: med?.name ?? row.medicine_id,
        batchId: row.id,
        batchNumber: row.batch_number,
        digitalQty: Number(row.quantity),
        verifiedPhysicalQty: 0,
        excludedUnits: Math.max(0, Number(row.quantity)),
        status: 'EXCLUDED',
        detectionRule: 'Strength / Dosage Form / Pack-Unit Integrity Check',
        detail: `Batch ${row.batch_number} (${row.strength} ${row.dosage_form}, ${row.pack_unit}) conflicts with master SKU (${med!.strength} ${med!.dosageForm}); ${row.quantity} units excluded.`,
        auditedAt: `${SIM_CURRENT_DATE}T08:00:00Z`,
      });
    }
  }

  // 2. Digital vs Physical cycle-count discrepancies persisted in inventory_truth_audits
  let reconciledCount = 0;
  for (const ar of auditRows) {
    const fac = facMap.get(ar.facility_id);
    const med = medMap.get(ar.medicine_id);
    if (ar.status === 'RECONCILED') {
      reconciledCount++;
    } else if (ar.status === 'OPEN') {
      const pairKey = `${ar.facility_id}|${ar.medicine_id}`;
      const cap = Math.max(0, Number(ar.physical_qty));
      const existingCap = physicalStockCaps.get(pairKey);
      physicalStockCaps.set(pairKey, existingCap !== undefined ? Math.min(existingCap, cap) : cap);

      // Compute actual live Verified QA digital stock in SQLite for exact reconciliation consistency
      const liveDigitalQty = allBatches
        .filter(
          (b) =>
            b.facility_id === ar.facility_id &&
            b.medicine_id === ar.medicine_id &&
            Number(b.quantity) > 0 &&
            !excludedBatchIds.has(b.id)
        )
        .reduce((s, b) => s + Number(b.quantity), 0);
      const effectiveDigital = liveDigitalQty > 0 ? liveDigitalQty : Number(ar.digital_qty);

      anomalies.push({
        id: ar.id,
        anomalyType: 'PHYSICAL_DIGITAL_DISCREPANCY',
        severity: Math.abs(effectiveDigital - cap) >= 20 ? 'Critical' : 'High',
        facilityId: ar.facility_id,
        facilityCode: fac?.code ?? ar.facility_id,
        facilityName: fac?.name ?? ar.facility_id,
        medicineId: ar.medicine_id,
        medicineName: med?.name ?? ar.medicine_id,
        batchId: ar.batch_id,
        batchNumber: ar.batch_id,
        digitalQty: effectiveDigital,
        verifiedPhysicalQty: cap,
        excludedUnits: Math.max(0, effectiveDigital - cap),
        status: 'OPEN',
        detectionRule: 'Digital ERP vs Physical Cycle Count Audit',
        detail: ar.notes,
        auditedAt: ar.audited_at,
      });
    }
  }

  // 3. Detect suspicious single-day consumption spikes (>3.5σ above trailing 30d mean)
  const latestRows = db
    .prepare(
      `SELECT facility_id, medicine_id, units_consumed
       FROM consumption_history
       WHERE date >= date(?, '-31 days')
       ORDER BY facility_id, medicine_id, date ASC`
    )
    .all(SIM_CURRENT_DATE) as { facility_id: string; medicine_id: string; units_consumed: number }[];

  const seriesByPair = new Map<string, number[]>();
  for (const r of latestRows) {
    const key = `${r.facility_id}|${r.medicine_id}`;
    const arr = seriesByPair.get(key) ?? [];
    arr.push(Number(r.units_consumed));
    seriesByPair.set(key, arr);
  }
  for (const [pairKey, vals] of seriesByPair.entries()) {
    if (vals.length < 15) continue;
    const base = vals.slice(0, -1);
    const last = vals[vals.length - 1];
    const mean = base.reduce((a, b) => a + b, 0) / base.length;
    const std = Math.max(0.25, Math.sqrt(base.reduce((a, b) => a + (b - mean) ** 2, 0) / base.length));
    const z = (last - mean) / std;
    if (z >= 3.5) {
      const [fid, mid] = pairKey.split('|');
      const fac = facMap.get(fid);
      const med = medMap.get(mid);
      anomalies.push({
        id: `TRUTH-SPIKE-${fid}-${mid}`,
        anomalyType: 'SUSPICIOUS_LEDGER_SPIKE',
        severity: 'Moderate',
        facilityId: fid,
        facilityCode: fac?.code ?? fid,
        facilityName: fac?.name ?? fid,
        medicineId: mid,
        medicineName: med?.name ?? mid,
        batchId: 'LEDGER-CONSUMPTION',
        batchNumber: '30D-LEDGER',
        digitalQty: Math.round(last),
        verifiedPhysicalQty: Math.round(mean),
        excludedUnits: 0,
        status: 'OPEN',
        detectionRule: 'Statistical Spike Guard (>3.5σ daily burn)',
        detail: `Latest day burn ${last.toFixed(1)} vs 30d mean ${mean.toFixed(1)} (z=${z.toFixed(1)}). Flagged for pharmacist dispensing audit.`,
        auditedAt: `${SIM_CURRENT_DATE}T08:15:00Z`,
      });
    }
  }

  // 4. Per-facility Truth Confidence & Data Quality Scores
  const facilityScores: FacilityTruthScore[] = facilities.map((fac) => {
    const facBatches = allBatches.filter((b) => b.facility_id === fac.id);
    const facAnomalies = anomalies.filter((a) => a.facilityId === fac.id);
    const verifiedBatches = facBatches.filter((b) => !excludedBatchIds.has(b.id) && Number(b.quantity) > 0);
    const excludedUnits = facAnomalies.reduce((s, a) => s + a.excludedUnits, 0);
    const verifiedUnits = verifiedBatches.reduce((s, b) => s + Math.max(0, Number(b.quantity)), 0);
    const completenessPct = facBatches.length > 0 ? Math.round((verifiedBatches.length / facBatches.length) * 100) : 100;
    const penalty = Math.min(35, facAnomalies.length * 4.5 + (100 - completenessPct) * 0.4);
    const truthConfidencePct = Math.max(55, Number((100 - penalty).toFixed(1)));
    return {
      facilityId: fac.id,
      facilityCode: fac.code,
      facilityName: fac.name,
      truthConfidencePct,
      completenessPct,
      anomalyCount: facAnomalies.length,
      excludedUnits,
      verifiedUnits,
    };
  });

  const verifiedCleanBatches = allBatches.filter(
    (b) => !excludedBatchIds.has(b.id) && Number(b.quantity) > 0
  ).length;
  const quarantinedOrExcludedBatches = excludedBatchIds.size;
  const excludedUnverifiedUnits = anomalies
    .filter((a) => a.status !== 'RECONCILED')
    .reduce((s, a) => s + a.excludedUnits, 0);

  const avgFacTruth =
    facilityScores.length > 0
      ? facilityScores.reduce((s, f) => s + f.truthConfidencePct, 0) / facilityScores.length
      : 100;
  const dataQualityScorePct =
    allBatches.length > 0
      ? Number(((verifiedCleanBatches / allBatches.length) * 100).toFixed(1))
      : 100;

  return {
    report: {
      overallTruthConfidencePct: Number(avgFacTruth.toFixed(1)),
      dataQualityScorePct,
      totalBatchesScanned: allBatches.length,
      verifiedCleanBatches,
      quarantinedOrExcludedBatches,
      excludedUnverifiedUnits,
      openAnomaliesCount: anomalies.filter((a) => a.status !== 'RECONCILED').length,
      reconciledCount,
      anomalies,
      facilityScores,
      auditPolicyNote:
        'Unverified, negative, duplicate, expired, recalled, damaged, or cycle-count discrepant quantities are strictly excluded from usable supply and redistribution eligibility until resolved.',
    },
    excludedBatchIds,
    physicalStockCaps,
  };
}

export function reconcilePhysicalCount(
  db: DatabaseSync,
  input: {
    facilityId: string;
    medicineId: string;
    physicalQty: number;
    actor: string;
    notes?: string;
  }
): { ok: boolean; message: string } {
  const { facilityId, medicineId, physicalQty, actor, notes } = input;
  if (!facilityId || !medicineId || !Number.isFinite(physicalQty) || physicalQty < 0) {
    return { ok: false, message: 'Valid facilityId, medicineId, and non-negative physicalQty are required.' };
  }
  const cleanPhysical = Math.round(physicalQty);
  const facRow = db.prepare(`SELECT id FROM facilities WHERE id = ?`).get(facilityId);
  const medRow = db.prepare(`SELECT id FROM medicines WHERE id = ?`).get(medicineId);
  if (!facRow || !medRow) {
    return { ok: false, message: 'Facility or medicine not found in SQLite database.' };
  }

  const batches = db
    .prepare(
      `SELECT id, batch_number, quantity, quality_status, storage_verified, is_recalled, expiry_date
       FROM inventory_batches
       WHERE facility_id = ? AND medicine_id = ? AND quantity > 0
         AND quality_status = 'Verified QA' AND storage_verified = 1 AND is_recalled = 0
       ORDER BY expiry_date ASC`
    )
    .all(facilityId, medicineId) as any[];

  if (batches.length === 0 && cleanPhysical > 0) {
    return {
      ok: false,
      message: `No active QA-verified batch exists for ${facilityId}/${medicineId} to reconcile ${cleanPhysical} units.`,
    };
  }

  const digitalQty = batches.reduce((s, b) => s + Number(b.quantity), 0);
  const nowIso = new Date().toISOString();

  // Adjust batches proportionally or cap excess/shortfall cleanly to match verified physical count
  if (batches.length > 0 && cleanPhysical !== digitalQty) {
    const primaryBatch = batches[0];
    const delta = cleanPhysical - digitalQty;
    if (delta > 0) {
      db.prepare(`UPDATE inventory_batches SET quantity = quantity + ? WHERE id = ?`).run(delta, primaryBatch.id);
    } else {
      let remainingDeduction = Math.abs(delta);
      for (const b of batches) {
        if (remainingDeduction <= 0) break;
        const take = Math.min(Number(b.quantity), remainingDeduction);
        db.prepare(`UPDATE inventory_batches SET quantity = quantity - ? WHERE id = ?`).run(take, b.id);
        remainingDeduction -= take;
      }
    }
  }

  // Mark any open discrepancy audits for this pair as RECONCILED
  db.prepare(`
    UPDATE inventory_truth_audits
    SET status = 'RECONCILED', verified_by = ?, audited_at = ?
    WHERE facility_id = ? AND medicine_id = ? AND status = 'OPEN'
  `).run(actor, nowIso, facilityId, medicineId);

  const auditId = `TRUTH-VER-${Date.now().toString().slice(-6)}`;
  db.prepare(`
    INSERT INTO inventory_truth_audits (
      id, facility_id, medicine_id, batch_id, digital_qty, physical_qty, variance_qty,
      issue_type, status, verified_by, notes, audited_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'RECONCILED', 'RECONCILED', ?, ?, ?)
  `).run(
    auditId,
    facilityId,
    medicineId,
    batches[0]?.id ?? 'PHYSICAL-CYCLE-COUNT',
    digitalQty,
    cleanPhysical,
    cleanPhysical - digitalQty,
    actor,
    notes?.trim() || `Physical cycle count reconciled (${digitalQty} digital -> ${cleanPhysical} physical units).`,
    nowIso
  );

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    'TRUTH_RECONCILED',
    actor,
    `Reconciled physical cycle count for ${facilityId}/${medicineId}: digital=${digitalQty}, physical=${cleanPhysical} (variance=${cleanPhysical - digitalQty}).`,
    nowIso
  );

  return {
    ok: true,
    message: `Physical inventory verified at ${cleanPhysical} units (variance ${cleanPhysical - digitalQty >= 0 ? '+' : ''}${cleanPhysical - digitalQty} reconciled).`,
  };
}

export function batchMatchesVerifiedUsable(
  batch: InventoryBatch,
  excludedBatchIds: Set<string>
): boolean {
  return (
    batch.quantity > 0 &&
    !excludedBatchIds.has(batch.id) &&
    batch.daysUntilExpiry > 0 &&
    !batch.isRecalled &&
    batch.storageVerified &&
    batch.qualityStatus === 'Verified QA'
  );
}

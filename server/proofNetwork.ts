import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  ButterflyCascadeResult,
  ButterflyShockType,
  ColdChainAlert,
  EmergencyStrategyId,
  EmergencyStrategyOutcome,
  EvidenceVaultChainStatus,
  EvidenceVaultRecord,
  Facility,
  InventoryBatch,
  Medicine,
  MedicineDnaPassport,
  NationalEmergencyResult,
  PendingPurchaseOrder,
  ProcurementRecommendation,
  ProofCheckStatus,
  ProofVerificationCheck,
  StockoutPrediction,
  TransferProposal,
  TransferProofReport,
  TransportRoute,
  WarRoomDailyCurvePoint,
  WarRoomTimelineEvent,
} from '../shared/types.js';
import { GENESIS_HASH, SIM_CURRENT_DATE, STORAGE_TEMP_SPECS, addDaysIso } from './seed.js';

export function computeBatchQrPayload(
  batch: InventoryBatch,
  medicine: Medicine,
  facility: Facility
): string {
  const strength = batch.strength || medicine.strength;
  const dosageForm = batch.dosageForm || medicine.dosageForm;
  const packUnit = batch.packUnit || medicine.unit;
  const raw = `${batch.id}|${batch.batchNumber}|${medicine.code}|${strength}|${dosageForm}|${packUnit}|EXP:${batch.expiryDate}|FAC:${facility.code}|QA:${batch.qualityStatus}`;
  const sig = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12).toUpperCase();
  return `ANAI-QR|${batch.batchNumber}|${medicine.id}|${strength}|${packUnit}|EXP:${batch.expiryDate}|${facility.code}|SIG:${sig}`;
}

export function evaluateBatchColdChain(
  batch: InventoryBatch,
  facility: Facility,
  medicine: Medicine
): { status: ProofCheckStatus; notes: string[]; alerts: ColdChainAlert[] } {
  const spec = STORAGE_TEMP_SPECS[medicine.storageRequirement];
  const notes: string[] = [];
  const alerts: ColdChainAlert[] = [];

  const readings = batch.temperatureHistory ?? [];
  const hasMissing =
    readings.length === 0 || readings.some((r) => r.status === 'Missing' || r.tempC === null);
  const excursions = readings.filter(
    (r) =>
      r.tempC !== null &&
      (r.status === 'Excursion' || r.tempC < spec.minTempC || r.tempC > spec.maxTempC)
  );
  const storageMismatch =
    batch.storageCondition !== medicine.storageRequirement ||
    ((medicine.storageRequirement === 'Cold Chain (2-8°C)' ||
      medicine.storageRequirement === 'Frozen (-20°C)') &&
      !facility.coldChainCapable);

  const strengthMismatch = Boolean(batch.strength && batch.strength !== medicine.strength);
  const formMismatch = Boolean(batch.dosageForm && batch.dosageForm !== medicine.dosageForm);
  const packMismatch = Boolean(
    batch.packUnit && !medicine.compatiblePackUnits.includes(batch.packUnit)
  );

  if (batch.daysUntilExpiry <= 0) {
    notes.push(`Expired ${Math.abs(batch.daysUntilExpiry)}d ago (${batch.expiryDate}).`);
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Expired Batch',
      status: 'FAIL',
      severity: 'Critical',
      detail: `Batch ${batch.batchNumber} expired on ${batch.expiryDate}; quarantined from all clinical redistribution.`,
      timestamp: `${SIM_CURRENT_DATE} 08:00 IST`,
    });
  }

  if (batch.isRecalled) {
    notes.push('Active CDSCO / Manufacturer recall block.');
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Recalled Batch',
      status: 'FAIL',
      severity: 'Critical',
      detail: `Batch ${batch.batchNumber} flagged under recall order; permanently blocked.`,
      timestamp: `${SIM_CURRENT_DATE} 08:00 IST`,
    });
  }

  if (batch.qualityStatus === 'Damaged') {
    notes.push('Physical package damage / compromised seal reported.');
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Damaged Package',
      status: 'FAIL',
      severity: 'Critical',
      detail: `Batch ${batch.batchNumber} flagged as physically damaged / compromised seal; locked from transfer.`,
      timestamp: `${SIM_CURRENT_DATE} 07:30 IST`,
    });
  }

  if (strengthMismatch || formMismatch || packMismatch) {
    notes.push(
      `Dosage/pack incompatibility: batch carries ${batch.strength || medicine.strength} ${batch.dosageForm || medicine.dosageForm} (${batch.packUnit || medicine.unit}) vs required ${medicine.strength} ${medicine.dosageForm}.`
    );
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Quality Hold',
      status: 'FAIL',
      severity: 'High',
      detail: `Incompatible batch strength/dosage form/pack unit detected on ${batch.batchNumber}; quarantined from auto-matching.`,
      timestamp: `${SIM_CURRENT_DATE} 07:45 IST`,
    });
  }

  if (excursions.length > 0) {
    const temps = excursions.map((e) => `${e.tempC}°C`).join(', ');
    notes.push(
      `Temperature excursion detected (${temps} vs configured ${spec.minTempC}–${spec.maxTempC}°C).`
    );
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Temperature Excursion',
      status: 'FAIL',
      severity: 'Critical',
      detail: `Sensor reading(s) ${temps} breached configured ${spec.minTempC}–${spec.maxTempC}°C range (${spec.policySource}). Transfer blocked.`,
      timestamp: excursions[excursions.length - 1]?.timestamp ?? `${SIM_CURRENT_DATE} 08:00 IST`,
    });
  }

  if (batch.qualityStatus === 'Quality Hold' && !batch.isRecalled && excursions.length === 0) {
    notes.push('Batch placed on Quality Hold.');
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Quality Hold',
      status: 'FAIL',
      severity: 'Critical',
      detail: `Batch ${batch.batchNumber} is on QA Quarantine Hold and cannot be transferred.`,
      timestamp: `${SIM_CURRENT_DATE} 08:00 IST`,
    });
  }

  if (storageMismatch) {
    notes.push(
      `Storage condition violation: facility cold-chain capability=${facility.coldChainCapable}, batch log=${batch.storageCondition} vs required=${medicine.storageRequirement}.`
    );
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Storage Condition Violation',
      status: 'FAIL',
      severity: 'Critical',
      detail: `${facility.code} lacks compatible ${medicine.storageRequirement} refrigeration certification for batch ${batch.batchNumber}.`,
      timestamp: `${SIM_CURRENT_DATE} 08:00 IST`,
    });
  }

  if (hasMissing || (!batch.storageVerified && batch.qualityStatus !== 'Damaged' && excursions.length === 0)) {
    notes.push('Missing or unverified temperature telemetry gap detected.');
    alerts.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      medicineId: medicine.id,
      medicineName: medicine.name,
      unit: medicine.unit,
      quantity: batch.quantity,
      storageRequirement: medicine.storageRequirement,
      configuredThreshold: spec.label,
      issueType: 'Missing Temperature Records',
      status: excursions.length > 0 || storageMismatch ? 'FAIL' : 'UNKNOWN',
      severity: 'High',
      detail: `Batch ${batch.batchNumber} has missing/unverified IoT temperature telemetry; eligibility cannot be proven.`,
      timestamp: `${SIM_CURRENT_DATE} 08:00 IST`,
    });
  }

  if (alerts.some((a) => a.status === 'FAIL')) {
    return { status: 'FAIL', notes, alerts };
  }
  if (alerts.some((a) => a.status === 'UNKNOWN') || batch.qualityStatus === 'Unknown Telemetry') {
    return { status: 'UNKNOWN', notes, alerts };
  }

  notes.push(
    `All ${readings.length} temperature telemetry points within configured ${spec.minTempC}–${spec.maxTempC}°C specification.`
  );
  return { status: 'PASS', notes, alerts: [] };
}

export function buildMedicinePassportsAndAlerts(
  batches: InventoryBatch[],
  facilities: Facility[],
  medicines: Medicine[]
): { passports: MedicineDnaPassport[]; coldChainAlerts: ColdChainAlert[] } {
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const passports: MedicineDnaPassport[] = [];
  const coldChainAlerts: ColdChainAlert[] = [];

  for (const b of batches) {
    const fac = facMap.get(b.facilityId);
    const med = medMap.get(b.medicineId);
    if (!fac || !med) continue;
    const cc = evaluateBatchColdChain(b, fac, med);
    coldChainAlerts.push(...cc.alerts);

    passports.push({
      batchId: b.id,
      batchNumber: b.batchNumber,
      medicineId: med.id,
      medicineName: med.name,
      unit: med.unit,
      strength: b.strength || med.strength,
      dosageForm: b.dosageForm || med.dosageForm,
      packUnit: b.packUnit || med.unit,
      manufacturer: b.manufacturer,
      manufacturedDate: b.manufacturedDate,
      expiryDate: b.expiryDate,
      daysUntilExpiry: b.daysUntilExpiry,
      quantity: b.quantity,
      storageRequirement: med.storageRequirement,
      configuredTempRange: STORAGE_TEMP_SPECS[med.storageRequirement],
      temperatureHistory: b.temperatureHistory ?? [],
      recallStatus: b.isRecalled ? 'Recalled' : 'Clear',
      qualityStatus: b.qualityStatus,
      coldChainStatus: cc.status,
      coldChainNotes: cc.notes,
      currentFacilityId: fac.id,
      currentFacilityCode: fac.code,
      currentFacilityName: fac.name,
      transferHistory: b.transferHistory ?? [],
      verificationHistory: b.verificationHistory ?? [],
      qrPayload: computeBatchQrPayload(b, med, fac),
      qrDisclaimer: 'Simulated Digital Batch QR (Demo Only — No Physical Camera Scanner Connected)',
    });
  }

  coldChainAlerts.sort((a, b) => (a.status === 'FAIL' ? -1 : 1) - (b.status === 'FAIL' ? -1 : 1));
  return { passports, coldChainAlerts };
}

/**
 * Evaluates all 10 formal verification checks for every proposed medicine rescue transfer.
 * Any FAIL or UNKNOWN check blocks automatic & human approval.
 */
export function evaluateTransferProofReport(params: {
  proposalId: string;
  transferQuantity: number;
  estimatedArrivalHours: number;
  isExpiryRescue: boolean;
  alreadyExecuted?: boolean;
  batch: InventoryBatch | undefined;
  medicine: Medicine;
  sourceFacility: Facility;
  destFacility: Facility;
  sourcePred: StockoutPrediction;
  destPred: StockoutPrediction;
  route: TransportRoute | undefined;
  sourceStockBeforeTransfer?: number;
  destCurrentTotalUnits?: number;
}): TransferProofReport {
  const {
    proposalId,
    transferQuantity,
    estimatedArrivalHours,
    isExpiryRescue,
    alreadyExecuted = false,
    batch,
    medicine,
    sourceFacility,
    destFacility,
    sourcePred,
    destPred,
    route,
    sourceStockBeforeTransfer,
    destCurrentTotalUnits = 0,
  } = params;

  const checks: ProofVerificationCheck[] = [];

  // 1. Batch Eligibility
  if (!batch) {
    checks.push({
      checkName: 'Batch Eligibility',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'Batch record unavailable',
      thresholdRule: 'Non-expired active FEFO lot must exist in donor ledger',
      detail: 'Batch telemetry could not be resolved against SQLite ledger.',
    });
  } else {
    const expired = batch.daysUntilExpiry <= 0;
    const minShelfOk = batch.daysUntilExpiry >= medicine.minShelfLifeDaysForTransfer;
    checks.push({
      checkName: 'Batch Eligibility',
      status: expired ? 'FAIL' : minShelfOk ? 'PASS' : 'FAIL',
      critical: true,
      observedValue: `${batch.batchNumber} (${batch.daysUntilExpiry}d shelf life)`,
      thresholdRule: `>= ${medicine.minShelfLifeDaysForTransfer}d minimum transfer window`,
      detail: expired
        ? `Batch expired on ${batch.expiryDate}.`
        : minShelfOk
          ? `Active FEFO batch ${batch.batchNumber} passes minimum shelf-life policy.`
          : `Remaining shelf life (${batch.daysUntilExpiry}d) is below ${medicine.minShelfLifeDaysForTransfer}d policy.`,
    });
  }

  // 2. Expiry at Expected Arrival
  const transitDays = Math.ceil(estimatedArrivalHours / 24);
  if (!batch) {
    checks.push({
      checkName: 'Expiry at Expected Arrival',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'Unknown',
      thresholdRule: `Expiry after ${estimatedArrivalHours}h transit + utilization buffer`,
      detail: 'Cannot verify arrival shelf life without active batch record.',
    });
  } else {
    const remainingAtArrival = Number((batch.daysUntilExpiry - estimatedArrivalHours / 24).toFixed(1));
    const ok = batch.daysUntilExpiry > transitDays && remainingAtArrival >= 3;
    checks.push({
      checkName: 'Expiry at Expected Arrival',
      status: ok ? 'PASS' : 'FAIL',
      critical: true,
      observedValue: `${remainingAtArrival}d remaining on arrival (${estimatedArrivalHours}h transit)`,
      thresholdRule: '>= 3.0d usable shelf life remaining upon destination arrival',
      detail: ok
        ? `Arrives with ${remainingAtArrival} days remaining before expiry (${batch.expiryDate}).`
        : `Expires during or immediately after transit (${remainingAtArrival}d at arrival).`,
    });
  }

  // 3. Donor Safety Stock
  const effectiveBefore = sourceStockBeforeTransfer ?? sourcePred.currentStock;
  const donorPost = alreadyExecuted ? sourcePred.currentStock : effectiveBefore - transferQuantity;
  const safetyOk = donorPost >= sourcePred.safetyStock;
  checks.push({
    checkName: 'Donor Safety Stock',
    status: safetyOk ? 'PASS' : 'FAIL',
    critical: true,
    observedValue: `${donorPost} ${medicine.unit} post-transfer (safety floor ${sourcePred.safetyStock})`,
    thresholdRule: `Donor remaining stock >= ${sourcePred.safetyStock} ${medicine.unit}`,
    detail: safetyOk
      ? `Donor ${sourceFacility.code} retains ${donorPost - sourcePred.safetyStock} ${medicine.unit} safety margin.`
      : `Transfer would breach donor safety stock floor (${donorPost} < ${sourcePred.safetyStock}).`,
  });

  // 4. Receiver Demand
  const receiverNeeds =
    destPred.riskCategory === 'Critical' ||
    destPred.riskCategory === 'High' ||
    destPred.currentStock < destPred.reorderPoint ||
    isExpiryRescue;
  checks.push({
    checkName: 'Receiver Demand',
    status: receiverNeeds ? 'PASS' : destPred.avgDailyDemand > 0 ? 'UNKNOWN' : 'FAIL',
    critical: true,
    observedValue: `${destPred.currentStock} ${medicine.unit} (${destPred.estimatedDaysRemaining}d cover · ${destPred.riskCategory})`,
    thresholdRule: 'Destination at shortage risk / below reorder point or absorbing FEFO rescue',
    detail: receiverNeeds
      ? `Destination ${destFacility.code} demand (${destPred.avgDailyDemand} ${medicine.unit}/d) justifies rescue inflow.`
      : `Destination need could not be established from current depletion forecast.`,
  });

  // 5. Dosage Form & Pack Compatibility
  if (!batch) {
    checks.push({
      checkName: 'Dosage Form & Pack Compatibility',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'Unknown lot formulation',
      thresholdRule: `${medicine.strength} · ${medicine.dosageForm} · compatible packs (${medicine.compatiblePackUnits.join('/')})`,
      detail: 'Batch formulation & pack metadata missing.',
    });
  } else {
    const bStrength = batch.strength || medicine.strength;
    const bForm = batch.dosageForm || medicine.dosageForm;
    const bPack = batch.packUnit || medicine.unit;
    const strengthOk = bStrength === medicine.strength;
    const formOk = bForm === medicine.dosageForm;
    const packOk = medicine.compatiblePackUnits.includes(bPack);
    const compatible = strengthOk && formOk && packOk;
    checks.push({
      checkName: 'Dosage Form & Pack Compatibility',
      status: compatible ? 'PASS' : 'FAIL',
      critical: true,
      observedValue: `${bStrength} · ${bForm} (${bPack})`,
      thresholdRule: `Exact match: ${medicine.strength} · ${medicine.dosageForm} · [${medicine.compatiblePackUnits.join(', ')}]`,
      detail: compatible
        ? `Exact match confirmed (${bStrength}, ${bForm}, pack=${bPack}).`
        : `Blocked incompatible batch (${bStrength} ${bForm} [${bPack}] != required ${medicine.strength} ${medicine.dosageForm}).`,
    });
  }

  // 6. Storage Compatibility & Cold Chain Guardian
  if (!batch) {
    checks.push({
      checkName: 'Storage Compatibility',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'Unknown storage telemetry',
      thresholdRule: `${STORAGE_TEMP_SPECS[medicine.storageRequirement].label}`,
      detail: 'Batch temperature history unavailable.',
    });
  } else {
    const cc = evaluateBatchColdChain(batch, sourceFacility, medicine);
    const destColdOk =
      (medicine.storageRequirement !== 'Cold Chain (2-8°C)' &&
        medicine.storageRequirement !== 'Frozen (-20°C)') ||
      (destFacility.coldChainCapable && (route ? route.coldChainSupported : false));
    const finalStorageStatus: ProofCheckStatus =
      cc.status === 'FAIL' || !destColdOk
        ? 'FAIL'
        : cc.status === 'UNKNOWN'
          ? 'UNKNOWN'
          : 'PASS';

    checks.push({
      checkName: 'Storage Compatibility',
      status: finalStorageStatus,
      critical: true,
      observedValue:
        finalStorageStatus === 'PASS'
          ? `${medicine.storageRequirement} verified across donor, corridor & destination`
          : !destColdOk
            ? `${destFacility.code} or corridor lacks ${medicine.storageRequirement} capability`
            : cc.notes[0] ?? 'Cold chain telemetry unverified',
      thresholdRule: STORAGE_TEMP_SPECS[medicine.storageRequirement].label,
      detail:
        finalStorageStatus === 'PASS'
          ? cc.notes[0] ?? 'Cold-chain integrity verified.'
          : !destColdOk
            ? `Corridor or destination ${destFacility.code} cannot maintain ${medicine.storageRequirement}.`
            : cc.notes.join(' '),
    });
  }

  // 7. Storage Capacity Headroom at Receiving Facility
  const projectedDestTotal = alreadyExecuted
    ? destCurrentTotalUnits
    : destCurrentTotalUnits + transferQuantity;
  const capacityOk = projectedDestTotal <= destFacility.storageCapacityUnits;
  checks.push({
    checkName: 'Storage Capacity Headroom',
    status: capacityOk ? 'PASS' : 'FAIL',
    critical: true,
    observedValue: `${projectedDestTotal.toLocaleString('en-IN')} / ${destFacility.storageCapacityUnits.toLocaleString('en-IN')} total vault units`,
    thresholdRule: `Destination total inventory post-transfer <= ${destFacility.storageCapacityUnits} units`,
    detail: capacityOk
      ? `${destFacility.code} retains ${destFacility.storageCapacityUnits - projectedDestTotal} units of licensed storage headroom.`
      : `${destFacility.code} storage capacity (${destFacility.storageCapacityUnits}) exceeded by ${projectedDestTotal - destFacility.storageCapacityUnits} units.`,
  });

  // 8. Transport Feasibility
  if (!route) {
    checks.push({
      checkName: 'Transport Feasibility',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'No route record found',
      thresholdRule: 'Active unobstructed transport corridor',
      detail: `No corridor link mapped between ${sourceFacility.code} and ${destFacility.code}.`,
    });
  } else {
    checks.push({
      checkName: 'Transport Feasibility',
      status: route.isDisrupted ? 'FAIL' : 'PASS',
      critical: true,
      observedValue: route.isDisrupted
        ? `DISRUPTED (${route.disruptionReason ?? 'Unavailable'})`
        : `${route.distanceKm} km · ${route.transitHours}h transit`,
      thresholdRule: 'Unobstructed medical logistics corridor',
      detail: route.isDisrupted
        ? `Corridor disrupted: ${route.disruptionReason ?? 'Route offline'}.`
        : `Corridor ${route.id} operational (${route.transitHours}h ETA).`,
    });
  }

  // 9. Quantity Availability
  if (alreadyExecuted) {
    checks.push({
      checkName: 'Quantity Availability',
      status: transferQuantity > 0 ? 'PASS' : 'FAIL',
      critical: true,
      observedValue: `${transferQuantity} ${medicine.unit} committed to ledger`,
      thresholdRule: 'Donor batch quantity >= transfer quantity at dispatch',
      detail: `Transfer already executed on SQLite batch ledger.`,
    });
  } else if (!batch) {
    checks.push({
      checkName: 'Quantity Availability',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'Unknown',
      thresholdRule: `>= ${transferQuantity} ${medicine.unit} available in donor batch`,
      detail: 'Donor batch quantity cannot be verified.',
    });
  } else {
    const qtyOk = batch.quantity >= transferQuantity && transferQuantity > 0;
    checks.push({
      checkName: 'Quantity Availability',
      status: qtyOk ? 'PASS' : 'FAIL',
      critical: true,
      observedValue: `${batch.quantity} ${medicine.unit} in batch vs ${transferQuantity} ${medicine.unit} requested`,
      thresholdRule: `Batch on-hand >= ${transferQuantity} ${medicine.unit}`,
      detail: qtyOk
        ? `Donor lot ${batch.batchNumber} holds sufficient physical stock (${batch.quantity} >= ${transferQuantity}).`
        : `Insufficient stock in lot ${batch.batchNumber} (${batch.quantity} < ${transferQuantity}).`,
    });
  }

  // 10. Recall, Damage & Quality Status
  if (!batch) {
    checks.push({
      checkName: 'Recall & Quality Status',
      status: 'UNKNOWN',
      critical: true,
      observedValue: 'Unknown',
      thresholdRule: 'Recall = Clear AND Quality = Verified QA (not Damaged/Hold)',
      detail: 'Recall/QA status missing.',
    });
  } else {
    const qaStatus: ProofCheckStatus =
      batch.isRecalled ||
      batch.qualityStatus === 'Quality Hold' ||
      batch.qualityStatus === 'Expired' ||
      batch.qualityStatus === 'Damaged'
        ? 'FAIL'
        : batch.qualityStatus === 'Unknown Telemetry'
          ? 'UNKNOWN'
          : 'PASS';
    checks.push({
      checkName: 'Recall & Quality Status',
      status: qaStatus,
      critical: true,
      observedValue: `Recall=${batch.isRecalled ? 'RECALLED' : 'Clear'}, QA=${batch.qualityStatus}`,
      thresholdRule: 'Zero recalls, zero damage, and Verified QA clearance',
      detail:
        qaStatus === 'PASS'
          ? `Manufacturer lot clear of CDSCO recalls, physically intact, and QA-released.`
          : qaStatus === 'UNKNOWN'
            ? `Quality telemetry incomplete; automatic & human approval blocked until verified.`
            : `Blocked due to recall, damage, or QA hold status (${batch.qualityStatus}).`,
    });
  }

  const failedChecks = checks.filter((c) => c.status === 'FAIL');
  const unknownChecks = checks.filter((c) => c.status === 'UNKNOWN');

  const overallStatus: TransferProofReport['overallStatus'] =
    failedChecks.length > 0
      ? 'BLOCKED_FAIL'
      : unknownChecks.length > 0
        ? 'BLOCKED_UNKNOWN'
        : 'PROVEN_SAFE';

  return {
    proposalId,
    overallStatus,
    autoApprovalAllowed: overallStatus === 'PROVEN_SAFE',
    blockingReasons: [
      ...failedChecks.map((c) => `[FAIL] ${c.checkName}: ${c.detail}`),
      ...unknownChecks.map((c) => `[UNKNOWN] ${c.checkName}: ${c.detail}`),
    ],
    checks,
    verifiedAt: `${SIM_CURRENT_DATE} 09:20 IST`,
  };
}

/**
 * Simulates multi-stage cascading failures ("Butterfly Effect") across Suppliers -> Hubs -> Dependent Hospitals & PHCs.
 */
export function simulateButterflyEffect(
  shocks: ButterflyShockType[],
  facilities: Facility[],
  medicines: Medicine[],
  predictions: StockoutPrediction[],
  routes: TransportRoute[],
  pendingOrders: PendingPurchaseOrder[]
): ButterflyCascadeResult {
  const activeShocks: ButterflyShockType[] = shocks.length > 0 ? shocks : ['supplier_shutdown'];
  const hasSupplier = activeShocks.includes('supplier_shutdown');
  const hasDc = activeShocks.includes('dc_failure');
  const hasRoute = activeShocks.includes('transport_disruption');
  const hasSurge = activeShocks.includes('demand_surge');
  const hasColdFail = activeShocks.includes('cold_chain_failure');
  const hasExpirySpike = activeShocks.includes('expiry_spike');

  const medMap = new Map(medicines.map((m) => [m.id, m]));

  const stage1Nodes = new Set<string>(['FAC-B', 'FAC-G']);
  if (hasSurge) {
    stage1Nodes.add('FAC-A');
    stage1Nodes.add('FAC-D');
  }
  if (hasColdFail) {
    stage1Nodes.add('FAC-I');
    stage1Nodes.add('FAC-K');
  }
  const stage2Nodes = new Set<string>(['FAC-A', 'FAC-D', 'FAC-F', 'FAC-H']);
  const stage3Nodes = new Set<string>(['FAC-C', 'FAC-E', 'FAC-J', 'FAC-L', 'FAC-M', 'FAC-N']);

  const hospitalImpacts: ButterflyCascadeResult['hospitalImpacts'] = [];
  const stageMetrics: Record<1 | 2 | 3, { facs: Set<string>; meds: Set<string>; unmet: number }> = {
    1: { facs: new Set(), meds: new Set(), unmet: 0 },
    2: { facs: new Set(), meds: new Set(), unmet: 0 },
    3: { facs: new Set(), meds: new Set(), unmet: 0 },
  };

  for (const fac of facilities) {
    let stage: 1 | 2 | 3 | 0 = 0;
    let reason = '';
    if (hasDc && (fac.id === 'FAC-B' || fac.id === 'FAC-G')) {
      stage = 1;
      reason = 'Primary Distribution Center outage (-75% deployable vault stock)';
    } else if (hasColdFail && (fac.id === 'FAC-I' || fac.id === 'FAC-K')) {
      stage = 1;
      reason = 'Cold-chain chiller grid outage (2–8°C biologics placed on quarantine hold)';
    } else if (
      hasSupplier &&
      pendingOrders.some((po) => po.facilityId === fac.id) &&
      (fac.tier === 'Regional Depot' || fac.tier === 'Apex Trauma')
    ) {
      stage = 1;
      reason = 'Direct vendor PO pipeline stalled (+10d supplier delay)';
    } else if (hasSurge && (fac.id === 'FAC-A' || fac.id === 'FAC-D')) {
      stage = 1;
      reason = 'Direct mass-casualty consumption surge (+140% daily burn)';
    } else if (stage2Nodes.has(fac.id) && !stage1Nodes.has(fac.id)) {
      stage = 2;
      reason = 'Secondary supply squeeze from offline donor depots & arterial corridor delays';
    } else if (stage3Nodes.has(fac.id)) {
      stage = 3;
      reason =
        fac.tier === 'PHC' || fac.tier === 'CHC'
          ? 'Rural/last-mile spillover: feeder reserve exhausted before peripheral dispatch'
          : 'Tertiary spillover: surplus exhausted protecting Stage 1–2 trauma centers';
    }

    if (stage === 0) continue;

    const fPreds = predictions.filter((p) => p.facilityId === fac.id);
    let facUnmet = 0;
    const facMeds: string[] = [];

    for (const p of fPreds) {
      const med = medMap.get(p.medicineId);
      const isCold = med?.storageRequirement === 'Cold Chain (2-8°C)';
      const demandFactor =
        hasSurge && stage <= 2 ? 2.4 : hasSurge ? 1.5 : stage === 2 && hasRoute ? 1.25 : 1.05;
      let stockFactor = hasDc && (fac.id === 'FAC-B' || fac.id === 'FAC-G') ? 0.25 : 1.0;
      if (hasColdFail && isCold) stockFactor *= 0.4;
      if (hasExpirySpike) stockFactor *= 0.82;
      const poFactor = hasSupplier ? 0 : 1;
      const horizonDemand = p.avgDailyDemand * demandFactor * 14;
      const available = p.currentStock * stockFactor + p.pendingPoUnits * poFactor;
      const unmet = Math.max(0, Math.round(horizonDemand - available));
      if (unmet > 0 || p.riskCategory === 'Critical') {
        facUnmet += unmet;
        facMeds.push(p.medicineName);
        stageMetrics[stage].meds.add(p.medicineId);
      }
    }

    if (facUnmet > 0 || facMeds.length > 0) {
      stageMetrics[stage].facs.add(fac.id);
      stageMetrics[stage].unmet += facUnmet;
      hospitalImpacts.push({
        stage,
        facilityId: fac.id,
        facilityCode: fac.code,
        facilityName: fac.name,
        impactReason: reason || 'Downstream cascade strain across supply dependency chain',
        affectedMedicines: facMeds.slice(0, 4),
        unmetUnits: facUnmet,
      });
    }
  }

  hospitalImpacts.sort((a, b) => a.stage - b.stage || b.unmetUnits - a.unmetUnits);

  const dependencyGraphNodes: ButterflyCascadeResult['dependencyGraphNodes'] = [
    {
      id: 'SUP-NAT',
      code: 'VENDOR-API',
      label: 'Primary Pharma Manufacturers',
      kind: 'Supplier',
      stageAffected: hasSupplier ? 1 : 0,
      unmetUnits: 0,
      criticalMedicines: medicines.slice(0, 3).map((m) => m.name),
    },
    ...facilities.slice(0, 8).map((f) => {
      const imp = hospitalImpacts.find((h) => h.facilityId === f.id);
      return {
        id: f.id,
        code: f.code,
        label: f.city,
        kind: (f.tier === 'Regional Depot' ? 'Depot' : 'Hospital') as 'Depot' | 'Hospital',
        stageAffected: (imp?.stage ?? 0) as 0 | 1 | 2 | 3,
        unmetUnits: imp?.unmetUnits ?? 0,
        criticalMedicines: imp?.affectedMedicines ?? [],
      };
    }),
  ];

  const dependencyEdges: ButterflyCascadeResult['dependencyEdges'] = [
    {
      fromId: 'SUP-NAT',
      toId: 'FAC-B',
      stage: 1,
      status: hasSupplier ? 'Disrupted' : 'Strained',
      label: hasSupplier ? 'Manufacturing Halt (+10d)' : 'Normal replenishment',
    },
    {
      fromId: 'SUP-NAT',
      toId: 'FAC-G',
      stage: 1,
      status: hasSupplier ? 'Disrupted' : 'Strained',
      label: hasSupplier ? 'API Delay' : 'Standard PO flow',
    },
    {
      fromId: 'FAC-B',
      toId: 'FAC-A',
      stage: 2,
      status: hasDc || hasRoute ? 'Disrupted' : 'Rescue Corridor',
      label: hasDc ? 'Hub Offline' : 'West-North Corridor',
    },
    {
      fromId: 'FAC-G',
      toId: 'FAC-D',
      stage: 2,
      status: hasDc || hasRoute ? 'Strained' : 'Rescue Corridor',
      label: 'East Hub Feeder',
    },
    {
      fromId: 'FAC-B',
      toId: 'FAC-H',
      stage: 2,
      status: hasRoute ? 'Disrupted' : 'Strained',
      label: hasRoute ? 'NH-48 Corridor Blocked' : 'Secondary Feeder',
    },
    {
      fromId: 'FAC-I',
      toId: 'FAC-A',
      stage: 3,
      status: hasColdFail ? 'Disrupted' : 'Rescue Corridor',
      label: hasColdFail ? 'Cold-Chain Bypass Needed' : 'Alternate South-North Airlift',
    },
    {
      fromId: 'FAC-E',
      toId: 'FAC-C',
      stage: 3,
      status: 'Rescue Corridor',
      label: 'Backup Southern Pool',
    },
  ];

  const backupHubs = facilities.filter((f) => f.id === 'FAC-I' || f.id === 'FAC-E' || f.id === 'FAC-K');
  const usableBackupRoutes = routes.filter(
    (r) => !r.isDisrupted && backupHubs.some((b) => b.id === r.fromFacilityId)
  );
  const protectedCount = Math.min(facilities.length, hospitalImpacts.length);
  const altPlans: ButterflyCascadeResult['alternativePlans'] = [
    {
      label: 'Plan 1 · Alternate Depot Air-Rail Reroute (NIMS HYD + CMC VEL)',
      planDescription: `Bypasses disrupted primary depots via ${usableBackupRoutes.length} verified alternate corridors from Hyderabad & Vellore.`,
      hospitalsProtected: Math.max(2, Math.min(protectedCount, 8)),
      corridorCount: Math.min(12, usableBackupRoutes.length),
      feasible: usableBackupRoutes.length > 0,
      estimatedEtaHours: hasColdFail ? 11.5 : 8.5,
      costInr: hasColdFail ? 54000 : 42500,
    },
    {
      label: 'Plan 2 · Pre-Approved Emergency Vendor Spot Procurement + Cold-Chain Split',
      planDescription:
        'Activates emergency consortium spot orders for non-redistributable Cold Chain batches while pooling ambient reserves for rural PHCs/CHCs.',
      hospitalsProtected: protectedCount,
      corridorCount: 8,
      feasible: !hasSupplier,
      estimatedEtaHours: hasSupplier ? 96 : 24,
      costInr: 185000,
    },
  ];

  const shockNames: Record<ButterflyShockType, string> = {
    supplier_shutdown: 'Supplier Shutdown',
    dc_failure: 'Distribution Center Failure',
    transport_disruption: 'Transport Corridor Disruption',
    demand_surge: 'Sudden Regional Demand Surge',
    cold_chain_failure: 'Cold-Chain Power / Chiller Failure',
    expiry_spike: 'Accelerated Batch Expiry Wave',
  };

  return {
    activeShocks,
    shockSummary: activeShocks.map((s) => shockNames[s]).join(' + '),
    stageSummary: [
      {
        stage: 1,
        label: 'Stage 1 · Direct Shock Epicenter',
        hospitalsAffected: stageMetrics[1].facs.size,
        medicinesImpacted: stageMetrics[1].meds.size,
        unmetUnits: stageMetrics[1].unmet,
      },
      {
        stage: 2,
        label: 'Stage 2 · Dependent Depot & Corridor Cascade',
        hospitalsAffected: stageMetrics[2].facs.size,
        medicinesImpacted: stageMetrics[2].meds.size,
        unmetUnits: stageMetrics[2].unmet,
      },
      {
        stage: 3,
        label: 'Stage 3 · Downstream Network & Rural Spillover',
        hospitalsAffected: stageMetrics[3].facs.size,
        medicinesImpacted: stageMetrics[3].meds.size,
        unmetUnits: stageMetrics[3].unmet,
      },
    ],
    dependencyGraphNodes,
    dependencyEdges,
    hospitalImpacts: hospitalImpacts.slice(0, 12),
    alternativePlans: altPlans,
    simulatedNotice: 'Simulated Cascading Dependency Projection (Deterministic Graph Replay)',
  };
}

/**
 * National Crisis War-Room: compares all 5 strategies across compound crises + builds Day 1..14 trajectories & timeline.
 */
export function simulateNationalEmergency(
  crises: ButterflyShockType[],
  facilities: Facility[],
  medicines: Medicine[],
  predictions: StockoutPrediction[],
  batches: InventoryBatch[],
  routes: TransportRoute[],
  pendingOrders: PendingPurchaseOrder[],
  procurement: ProcurementRecommendation[]
): NationalEmergencyResult {
  const activeCrises: ButterflyShockType[] =
    crises.length > 0 ? crises : ['supplier_shutdown', 'transport_disruption', 'demand_surge'];

  const hasSupplier = activeCrises.includes('supplier_shutdown');
  const hasDc = activeCrises.includes('dc_failure');
  const hasRoute = activeCrises.includes('transport_disruption');
  const hasSurge = activeCrises.includes('demand_surge');
  const hasColdFail = activeCrises.includes('cold_chain_failure');
  const hasExpirySpike = activeCrises.includes('expiry_spike');

  const medMap = new Map(medicines.map((m) => [m.id, m]));
  const routeMap = new Map(routes.map((r) => [`${r.fromFacilityId}->${r.toFacilityId}`, r]));
  const procMap = new Map(procurement.map((p) => [`${p.facilityId}|${p.medicineId}`, p]));

  const usableBatchesByPair = new Map<string, InventoryBatch[]>();
  for (const b of batches) {
    if (
      b.daysUntilExpiry <= 0 ||
      b.isRecalled ||
      !b.storageVerified ||
      b.qualityStatus !== 'Verified QA'
    ) {
      continue;
    }
    const med = medMap.get(b.medicineId);
    if (hasColdFail && med && (med.storageRequirement === 'Cold Chain (2-8°C)' || med.storageRequirement === 'Frozen (-20°C)') && (b.facilityId === 'FAC-I' || b.facilityId === 'FAC-K')) {
      continue;
    }
    const k = `${b.facilityId}|${b.medicineId}`;
    const arr = usableBatchesByPair.get(k) ?? [];
    arr.push(b);
    usableBatchesByPair.set(k, arr);
  }

  function runStrategy(strategyId: EmergencyStrategyId): {
    outcome: EmergencyStrategyOutcome;
    dailyStockouts: number[];
    dailyUnmet: number[];
  } {
    const stockState = new Map<string, number>();
    const facSet = new Set<string>();
    let redistributed = 0;
    let procured = 0;
    let transferCost = 0;
    let procCost = 0;

    for (const p of predictions) {
      const k = `${p.facilityId}|${p.medicineId}`;
      const med = medMap.get(p.medicineId);
      let mult = hasDc && (p.facilityId === 'FAC-B' || p.facilityId === 'FAC-G') ? 0.25 : 1.0;
      if (hasColdFail && med?.storageRequirement === 'Cold Chain (2-8°C)' && (p.facilityId === 'FAC-I' || p.facilityId === 'FAC-K')) {
        mult *= 0.35;
      }
      if (hasExpirySpike) {
        mult *= 0.85;
      }
      stockState.set(k, Math.round(p.currentStock * mult));
    }

    const maxDistKm = strategyId === 'local_redistribution' ? 750 : 99999;
    if (
      strategyId === 'local_redistribution' ||
      strategyId === 'regional_redistribution' ||
      strategyId === 'combined_rescue'
    ) {
      for (const dest of predictions.filter((x) => x.riskCategory === 'Critical' || x.riskCategory === 'High' || hasSurge)) {
        const destKey = `${dest.facilityId}|${dest.medicineId}`;
        const curDest = stockState.get(destKey) ?? 0;
        const need = Math.max(0, Math.ceil(dest.avgDailyDemand * (hasSurge ? 10 : 7) + dest.safetyStock - curDest));
        if (need < 3) continue;

        let remainingNeed = need;
        for (const donor of predictions.filter((x) => x.medicineId === dest.medicineId && x.facilityId !== dest.facilityId)) {
          if (remainingNeed <= 0) break;
          const route = routeMap.get(`${donor.facilityId}->${dest.facilityId}`);
          if (!route || route.isDisrupted || route.distanceKm > maxDistKm) continue;
          if (hasRoute && route.distanceKm > 1100) continue;
          const med = medMap.get(dest.medicineId);
          if (hasColdFail && med?.storageRequirement === 'Cold Chain (2-8°C)' && (donor.facilityId === 'FAC-I' || donor.facilityId === 'FAC-K')) {
            continue;
          }
          const donorLots = usableBatchesByPair.get(`${donor.facilityId}|${dest.medicineId}`) ?? [];
          if (donorLots.length === 0) continue;

          const donorKey = `${donor.facilityId}|${dest.medicineId}`;
          const curDonor = stockState.get(donorKey) ?? 0;
          const avail = Math.max(0, curDonor - donor.safetyStock);
          if (avail < 3) continue;

          const moveQty = Math.min(avail, remainingNeed);
          stockState.set(donorKey, curDonor - moveQty);
          stockState.set(destKey, (stockState.get(destKey) ?? 0) + moveQty);
          remainingNeed -= moveQty;
          redistributed += moveQty;
          transferCost += Math.round(moveQty * route.transportCostPerUnitInr);
        }
      }
    }

    const dailyStockouts = new Array<number>(14).fill(0);
    const dailyUnmet = new Array<number>(14).fill(0);
    let stockouts = 0;
    let unmet = 0;
    let covDaysSum = 0;

    for (const p of predictions) {
      const k = `${p.facilityId}|${p.medicineId}`;
      const med = medMap.get(p.medicineId)!;
      let stock = stockState.get(k) ?? 0;
      const dailyRate = p.avgDailyDemand * (hasSurge ? 1.75 : 1.0);
      const poDelay = hasSupplier ? 10 : 0;

      const procQty =
        strategyId === 'emergency_procurement' || strategyId === 'combined_rescue'
          ? Math.max(procMap.get(k)?.suggestedOrderQty ?? 0, p.riskCategory === 'Critical' ? Math.ceil(dailyRate * 12) : 0)
          : 0;
      const procArrival =
        strategyId === 'emergency_procurement' || strategyId === 'combined_rescue'
          ? Math.min(12, Math.max(3, p.supplierLeadTimeDays + (hasSupplier ? 2 : -1)))
          : 99;
      procured += procQty;
      procCost += Math.round(procQty * med.unitCostInr * (strategyId === 'emergency_procurement' ? 1.18 : 1.0));

      let stockedOut = false;
      for (let d = 1; d <= 14; d++) {
        const dayIso = addDaysIso(SIM_CURRENT_DATE, d);
        for (const po of pendingOrders) {
          if (po.facilityId === p.facilityId && po.medicineId === p.medicineId) {
            const arr = addDaysIso(po.expectedArrivalDate, poDelay);
            if (arr === dayIso) stock += po.quantity;
          }
        }
        if (procQty > 0 && d === procArrival) stock += procQty;

        if (stock < dailyRate) {
          const dayShort = Math.max(0, Math.round(dailyRate - stock));
          unmet += dayShort;
          dailyUnmet[d - 1] += dayShort;
          dailyStockouts[d - 1] += 1;
          stock = 0;
          if (!stockedOut) {
            stockedOut = true;
            stockouts++;
            facSet.add(p.facilityId);
          }
        } else {
          stock -= dailyRate;
        }
      }
      covDaysSum += Math.min(30, stock / Math.max(0.1, dailyRate));
    }

    const totalNearExp = batches
      .filter(
        (b) =>
          b.daysUntilExpiry > 0 &&
          b.daysUntilExpiry <= (hasExpirySpike ? 75 : 45) &&
          b.storageVerified &&
          !b.isRecalled
      )
      .reduce((a, b) => a + Math.round(b.quantity * (hasExpirySpike ? 0.5 : 0.35)), 0);
    const wasteUnits = Math.max(0, totalNearExp - Math.round(redistributed * 0.25));

    const names: Record<EmergencyStrategyId, string> = {
      no_intervention: '1 · No Intervention (Baseline Unassisted)',
      local_redistribution: '2 · Local Redistribution (<750 km Corridors)',
      regional_redistribution: '3 · Regional Redistribution (National Corridors)',
      emergency_procurement: '4 · Emergency Procurement (Expedited Vendor Spot POs)',
      combined_rescue: '5 · Combined Rescue Strategy (AI Redistribution + Spot POs)',
    };
    const tradeOffs: Record<EmergencyStrategyId, string> = {
      no_intervention: 'Zero coordination spend, but highest patient-care unmet demand & expiry write-offs.',
      local_redistribution: 'Fastest (<12h) neighbor dispatch; insufficient when entire state cluster surges.',
      regional_redistribution: 'Mobilizes national depot reserves via air-rail at low freight cost; misses lead-time deficits when aggregate reserve dips.',
      emergency_procurement: 'Solves prolonged multi-week shortfalls but incurs ~18% rush premium and leaves Day 1–4 exposed during lead time.',
      combined_rescue: 'Bridges Day 1–5 acuity via safe FEFO redistribution while backstopping Week 2 with right-sized vendor orders.',
    };

    const recoveryDays =
      strategyId === 'no_intervention'
        ? 14
        : strategyId === 'emergency_procurement'
          ? hasSupplier
            ? 9
            : 6
          : strategyId === 'local_redistribution'
            ? 3
            : strategyId === 'regional_redistribution'
              ? 2
              : 1.5;

    return {
      outcome: {
        strategyId,
        strategyName: names[strategyId],
        projectedStockouts: stockouts,
        facilitiesAffected: facSet.size,
        unmetDemandUnits: unmet,
        expiryWasteUnits: wasteUnits,
        redistributedUnits: redistributed,
        procuredUnits: procured,
        estimatedCostInr: transferCost + procCost,
        avgCoverageDays: Number((covDaysSum / Math.max(1, predictions.length)).toFixed(1)),
        maxRecoveryDays: recoveryDays,
        tradeOffNote: tradeOffs[strategyId],
      },
      dailyStockouts,
      dailyUnmet,
    };
  }

  const sNone = runStrategy('no_intervention');
  const sLocal = runStrategy('local_redistribution');
  const sRegional = runStrategy('regional_redistribution');
  const sProc = runStrategy('emergency_procurement');
  const sCombined = runStrategy('combined_rescue');

  const strategies: EmergencyStrategyOutcome[] = [
    sNone.outcome,
    sLocal.outcome,
    sRegional.outcome,
    sProc.outcome,
    sCombined.outcome,
  ];

  const dailyCurves: WarRoomDailyCurvePoint[] = Array.from({ length: 14 }, (_, idx) => ({
    day: idx + 1,
    label: `Day +${idx + 1}`,
    noInterventionStockouts: sNone.dailyStockouts[idx],
    procurementOnlyStockouts: sProc.dailyStockouts[idx],
    aiCombinedStockouts: sCombined.dailyStockouts[idx],
    unmetNoIntervention: sNone.dailyUnmet[idx],
    unmetProcurementOnly: sProc.dailyUnmet[idx],
    unmetAiCombined: sCombined.dailyUnmet[idx],
  }));

  const eventTimeline: WarRoomTimelineEvent[] = [
    {
      timeLabel: 'T + 00:10h',
      phase: 'Detection',
      severity: 'Critical',
      event: `Simultaneous compound shocks detected: ${activeCrises.join(', ')}.`,
      impactSummary: `Baseline unassisted trajectory projects ${sNone.outcome.projectedStockouts} stockouts across ${sNone.outcome.facilitiesAffected} facilities.`,
    },
    {
      timeLabel: 'T + 00:25h',
      phase: 'Safety Gate',
      severity: 'High',
      event: 'Cold Chain & Batch Proof Engine isolated unsafe lots before routing.',
      impactSummary: `Blocked expired, recalled, damaged, incompatible-pack & excursion lots across affected centers${hasColdFail ? ' (+ 2–8°C chiller hold)' : ''}.`,
    },
    {
      timeLabel: 'T + 01:00h',
      phase: 'Escalation',
      severity: 'High',
      event: 'Rural & equity-aware prioritization re-ranked acute PHC/CHC deficits.',
      impactSummary: `Locked priority triage slots for high-remoteness nodes (GAD-PHC, BST-CHC, GUW-GMC) ahead of well-buffered metro nodes.`,
    },
    {
      timeLabel: 'T + 04:30h',
      phase: 'Redistribution',
      severity: 'Resolved',
      event: `Dispatched ${sCombined.outcome.redistributedUnits} verified units over unobstructed inter-state corridors.`,
      impactSummary: `Reduces Day 1–5 acute stockout exposure before vendor replenishment can physically arrive.`,
    },
    {
      timeLabel: 'T + 144:00h',
      phase: 'Procurement Recovery',
      severity: 'Resolved',
      event: `Transfer-credited consortium POs (${sCombined.outcome.procuredUnits} units) replenish network buffer.`,
      impactSummary: `Cuts 14-day unmet demand from ${sNone.outcome.unmetDemandUnits} to ${sCombined.outcome.unmetDemandUnits} units vs No Intervention.`,
    },
  ];

  const severityLabel =
    activeCrises.length >= 3
      ? 'LEVEL 4 · NATIONAL COMPOUND EMERGENCY'
      : activeCrises.length === 2
        ? 'LEVEL 3 · MULTI-REGIONAL CRISIS'
        : 'LEVEL 2 · TARGETED SHOCK';

  return {
    activeCrises,
    severityLabel,
    crisisDescription: `Simulates simultaneous stress across ${facilities.length} facilities (${activeCrises.join(', ')}) comparing 5 distinct response policies.`,
    strategies,
    recommendedStrategyId: 'combined_rescue',
    dailyCurves,
    eventTimeline,
    simulatedNotice: 'Simulated National Crisis War-Room Stress Test (Deterministic 14-Day Ledger Model)',
  };
}

export function computeCanonicalRecordHash(
  seqIndex: number,
  prevHash: string,
  record: Pick<EvidenceVaultRecord, 'createdAt' | 'proposalId' | 'eventType' | 'decisionStatus' | 'reproducibilityDigest'>
): string {
  const canonical = JSON.stringify({
    seqIndex,
    prevHash,
    createdAt: record.createdAt,
    proposalId: record.proposalId,
    eventType: record.eventType,
    decisionStatus: record.decisionStatus,
    reproducibilityDigest: record.reproducibilityDigest,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function buildVaultRecordFromProposal(params: {
  eventType: EvidenceVaultRecord['eventType'];
  proposal: TransferProposal;
  batch: InventoryBatch | undefined;
  destPred: StockoutPrediction;
  reviewer: string;
  decision: string;
  destBatchNumber?: string;
  demandMultiplier: number;
  executed: boolean;
  donorAfter: number;
  receiverAfter: number;
}): EvidenceVaultRecord {
  const {
    eventType,
    proposal,
    batch,
    destPred,
    reviewer,
    decision,
    destBatchNumber,
    demandMultiplier,
    executed,
    donorAfter,
    receiverAfter,
  } = params;

  const probBeforePct = Number((destPred.shortageProbability * 100).toFixed(1));
  const probAfterPct = Number(
    Math.max(0.2, probBeforePct * (1 - proposal.riskReductionPct / 100)).toFixed(1)
  );
  const zAfter = Number(
    (
      (destPred.calculationBreakdown.leadTimeDemand -
        (destPred.calculationBreakdown.availableWithinLead + proposal.transferQuantity)) /
      Math.max(0.5, destPred.calculationBreakdown.leadTimeStdDev)
    ).toFixed(2)
  );

  const payload = {
    proposalId: proposal.id,
    eventType,
    routeLabel: `${proposal.sourceFacilityCode} → ${proposal.destinationFacilityCode}`,
    medicineName: proposal.medicineName,
    unit: proposal.unit,
    decisionStatus: decision,
    originalInventorySnapshot: {
      donorFacilityCode: proposal.sourceFacilityCode,
      donorStockBefore: proposal.sourceStockBefore,
      donorSafetyStock: proposal.sourceSafetyStock,
      receiverFacilityCode: proposal.destinationFacilityCode,
      receiverStockBefore: proposal.destStockBefore,
      batchNumber: proposal.batchNumber,
      batchQtyBefore: batch?.quantity ?? proposal.transferQuantity,
    },
    forecastInputs: {
      receiverDailyDemand: destPred.avgDailyDemand,
      demandStdDev: destPred.demandStdDev,
      leadTimeDays: destPred.supplierLeadTimeDays,
      demandMultiplier,
      method: destPred.forecastMethod,
    },
    calculationResults: {
      zScoreBefore: destPred.calculationBreakdown.zScore,
      probBeforePct,
      zScoreAfter: zAfter,
      probAfterPct,
      riskReductionPct: proposal.riskReductionPct,
      safetyMarginAfterUnits: Math.max(0, donorAfter - proposal.sourceSafetyStock),
    },
    selectedRecommendation: `${proposal.transferQuantity} ${proposal.unit} from ${proposal.sourceFacilityCode} (Batch ${proposal.batchNumber}, ETA ${proposal.estimatedArrivalLabel})`,
    rejectedAlternatives: proposal.counterfactualReasoning.whyOthersRejected,
    humanApproval: {
      reviewer,
      decision,
      reviewedAt: proposal.reviewedAt ?? new Date().toISOString(),
      proofGatePassed: proposal.proofReport?.overallStatus === 'PROVEN_SAFE',
    },
    transferExecution: {
      executed,
      quantityMoved: executed ? proposal.transferQuantity : 0,
      destBatchNumber,
    },
    finalInventoryState: {
      donorStockAfter: donorAfter,
      receiverStockAfter: receiverAfter,
    },
  };

  const digest = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16);
  return {
    id: `EV-${proposal.id}-${eventType}-${Date.now().toString().slice(-6)}`,
    createdAt: new Date().toISOString(),
    ...payload,
    reproducibilityDigest: digest,
  };
}

/**
 * Append-only SQLite hash-chained insertion. Never overwrites existing committed sequence numbers.
 */
export function persistEvidenceVaultRecord(db: DatabaseSync, record: EvidenceVaultRecord): EvidenceVaultRecord {
  const latest = db
    .prepare('SELECT seq_index, record_hash FROM evidence_vault ORDER BY seq_index DESC LIMIT 1')
    .get() as { seq_index: number; record_hash: string } | undefined;

  const seqIndex = (latest?.seq_index ?? 0) + 1;
  const prevHash = latest?.record_hash && latest.record_hash.length > 0 ? latest.record_hash : GENESIS_HASH;
  const recordHash = computeCanonicalRecordHash(seqIndex, prevHash, record);

  const chainedRecord: EvidenceVaultRecord = {
    ...record,
    seqIndex,
    prevHash,
    recordHash,
  };

  db.prepare(`
    INSERT INTO evidence_vault (id, seq_index, prev_hash, record_hash, proposal_id, event_type, record_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    chainedRecord.id,
    seqIndex,
    prevHash,
    recordHash,
    chainedRecord.proposalId,
    chainedRecord.eventType,
    JSON.stringify(chainedRecord),
    chainedRecord.createdAt
  );

  return chainedRecord;
}

export function verifyEvidenceVaultChain(db: DatabaseSync): EvidenceVaultChainStatus {
  const rows = db
    .prepare('SELECT id, seq_index, prev_hash, record_hash, record_json FROM evidence_vault ORDER BY seq_index ASC')
    .all() as {
      id: string;
      seq_index: number;
      prev_hash: string;
      record_hash: string;
      record_json: string;
    }[];

  if (rows.length === 0) {
    return {
      valid: true,
      totalCommittedRecords: 0,
      genesisHash: GENESIS_HASH,
      headHash: GENESIS_HASH,
      verifiedAt: new Date().toISOString(),
      disclaimer: 'Simulated Append-Only Hash-Chained Audit Ledger (Local SQLite Demo — Not External Blockchain/KMS)',
    };
  }

  let expectedPrev = GENESIS_HASH;
  let valid = true;
  let brokenAtSeq: number | undefined;
  let headHash = GENESIS_HASH;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const expectedSeq = i + 1;
    let parsed: EvidenceVaultRecord | null = null;
    try {
      parsed = JSON.parse(row.record_json);
    } catch {
      parsed = null;
    }

    if (
      !parsed ||
      row.seq_index !== expectedSeq ||
      row.prev_hash !== expectedPrev ||
      !row.record_hash
    ) {
      valid = false;
      brokenAtSeq = row.seq_index || expectedSeq;
      break;
    }

    const recomputed = computeCanonicalRecordHash(row.seq_index, row.prev_hash, parsed);
    if (recomputed !== row.record_hash || (parsed.recordHash && parsed.recordHash !== row.record_hash)) {
      valid = false;
      brokenAtSeq = row.seq_index;
      break;
    }

    expectedPrev = row.record_hash;
    headHash = row.record_hash;
  }

  return {
    valid,
    totalCommittedRecords: rows.length,
    genesisHash: rows[0]?.prev_hash ?? GENESIS_HASH,
    headHash,
    brokenAtSeq,
    verifiedAt: new Date().toISOString(),
    disclaimer: 'Simulated Append-Only Hash-Chained Audit Ledger (Local SQLite Demo — Not External Blockchain/KMS)',
  };
}

export function loadAndMergeEvidenceVault(
  db: DatabaseSync,
  proposals: TransferProposal[],
  batches: InventoryBatch[],
  predictions: StockoutPrediction[],
  demandMultiplier: number
): EvidenceVaultRecord[] {
  const persistedRows = db
    .prepare('SELECT seq_index, prev_hash, record_hash, record_json FROM evidence_vault ORDER BY seq_index DESC LIMIT 30')
    .all() as { seq_index: number; prev_hash: string; record_hash: string; record_json: string }[];

  const persisted: EvidenceVaultRecord[] = [];
  for (const r of persistedRows) {
    try {
      const parsed = JSON.parse(r.record_json) as EvidenceVaultRecord;
      persisted.push({
        ...parsed,
        seqIndex: r.seq_index || parsed.seqIndex,
        prevHash: r.prev_hash || parsed.prevHash,
        recordHash: r.record_hash || parsed.recordHash,
      });
    } catch {
      // skip malformed historical row
    }
  }

  const batchMap = new Map(batches.map((b) => [b.id, b]));
  const predMap = new Map(predictions.map((p) => [`${p.facilityId}|${p.medicineId}`, p]));

  const liveEvaluated: EvidenceVaultRecord[] = proposals.slice(0, 8).map((p) => {
    const destPred = predMap.get(`${p.destinationFacilityId}|${p.medicineId}`);
    const batch = batchMap.get(p.batchId);
    const executed = p.status === 'Approved';
    return {
      ...buildVaultRecordFromProposal({
        eventType: executed ? 'TRANSFER_APPROVED' : 'PROPOSAL_EVALUATED',
        proposal: p,
        batch,
        destPred: destPred ?? predictions[0],
        reviewer: p.reviewedBy ?? 'Pending Chief Medical Supply Officer Review',
        decision: p.status,
        destBatchNumber: executed ? `${p.batchNumber}-R` : undefined,
        demandMultiplier,
        executed,
        donorAfter: p.sourceStockAfter,
        receiverAfter: p.destStockAfter,
      }),
      id: `LIVE-EV-${p.id}`,
      createdAt: p.reviewedAt ?? p.createdAt,
    };
  });

  const seen = new Set(persisted.map((r) => `${r.proposalId}|${r.eventType}`));
  const merged = [...persisted];
  for (const lv of liveEvaluated) {
    if (!seen.has(`${lv.proposalId}|${lv.eventType}`)) {
      merged.push(lv);
    }
  }
  return merged.slice(0, 26);
}


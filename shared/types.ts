export type StorageType = 'Ambient (15-25°C)' | 'Cold Chain (2-8°C)' | 'Frozen (-20°C)' | 'Pressurized Gas';

export type RiskCategory = 'Critical' | 'High' | 'Moderate' | 'Healthy';

export type ProposalStatus =
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'In Transit'
  | 'Delivered';

export type ScenarioType =
  | 'baseline'
  | 'pandemic_surge'
  | 'supplier_failure'
  | 'hospital_stock_failure'
  | 'route_disruption'
  | 'regional_demand_increase'
  | 'multiple_shortages';

export interface Facility {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  tier: 'Apex Trauma' | 'Tertiary Hub' | 'Regional Depot' | 'District Hospital' | 'CHC' | 'PHC' | 'Rural Hospital';
  lat: number;
  lng: number;
  bedCapacity: number;
  icuBeds: number;
  coldChainCapable: boolean;
  storageReliability: number; // 0.85 to 0.99
  priorityWeight: number; // Clinical acuity & catchment weight (no protected personal attributes)
  populationServed: number;
  remotenessScore: number; // 1 (urban metro) to 10 (remote/tribal last-mile)
  routeAccessibilityScore: number; // 1 (difficult terrain/weather corridor) to 10 (expressway hub)
  storageCapacityUnits: number;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  genericName: string;
  category: string;
  unit: string;
  strength: string;
  dosageForm: string;
  compatiblePackUnits: string[];
  isEssential: boolean;
  criticalityWeight: number; // 1 to 10
  storageRequirement: StorageType;
  minShelfLifeDaysForTransfer: number;
  unitCostInr: number;
  defaultLeadTimeDays: number;
}

export interface BatchVerificationEvent {
  timestamp: string;
  verifier: string;
  action: 'Verified QA' | 'Quarantined' | 'Telemetry Gap Flagged' | 'Released';
  note: string;
}

export interface InventoryBatch {
  id: string;
  facilityId: string;
  medicineId: string;
  batchNumber: string;
  manufacturer: string;
  strength?: string;
  dosageForm?: string;
  packUnit?: string;
  manufacturedDate: string;
  expiryDate: string;
  quantity: number;
  storageCondition: StorageType;
  storageVerified: boolean;
  isRecalled: boolean;
  qualityStatus: 'Verified QA' | 'Quality Hold' | 'Unknown Telemetry' | 'Expired' | 'Damaged';
  temperatureHistory: TemperatureReading[];
  transferHistory: BatchTransferLogEntry[];
  verificationHistory: BatchVerificationEvent[];
  daysUntilExpiry: number;
}

export interface StorageTempSpec {
  storageType: StorageType;
  minTempC: number;
  maxTempC: number;
  label: string;
  policySource: string;
}

export interface TemperatureReading {
  timestamp: string;
  tempC: number | null;
  status: 'OK' | 'Excursion' | 'Missing';
  sensorNote: string;
}

export interface BatchTransferLogEntry {
  timestamp: string;
  fromFacilityCode: string;
  toFacilityCode: string;
  quantity: number;
  proposalId: string;
  status: 'Receipt' | 'Approved' | 'Reversed' | 'Quarantined' | 'Released';
}

export type ProofCheckStatus = 'PASS' | 'FAIL' | 'UNKNOWN';

export interface MedicineDnaPassport {
  batchId: string;
  batchNumber: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  strength: string;
  dosageForm: string;
  packUnit: string;
  manufacturer: string;
  manufacturedDate: string;
  expiryDate: string;
  daysUntilExpiry: number;
  quantity: number;
  storageRequirement: StorageType;
  configuredTempRange: StorageTempSpec;
  temperatureHistory: TemperatureReading[];
  recallStatus: 'Clear' | 'Recalled';
  qualityStatus: 'Verified QA' | 'Quality Hold' | 'Unknown Telemetry' | 'Expired' | 'Damaged';
  coldChainStatus: ProofCheckStatus;
  coldChainNotes: string[];
  currentFacilityId: string;
  currentFacilityCode: string;
  currentFacilityName: string;
  transferHistory: BatchTransferLogEntry[];
  verificationHistory: BatchVerificationEvent[];
  qrPayload: string;
  qrDisclaimer: string;
}

export interface ColdChainAlert {
  batchId: string;
  batchNumber: string;
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  quantity: number;
  storageRequirement: StorageType;
  configuredThreshold: string;
  issueType:
    | 'Temperature Excursion'
    | 'Missing Temperature Records'
    | 'Storage Condition Violation'
    | 'Quality Hold'
    | 'Expired Batch'
    | 'Recalled Batch'
    | 'Damaged Package';
  status: ProofCheckStatus;
  severity: 'Critical' | 'High';
  detail: string;
  timestamp: string;
}

export interface ProofVerificationCheck {
  checkName:
    | 'Batch Eligibility'
    | 'Expiry at Expected Arrival'
    | 'Donor Safety Stock'
    | 'Receiver Demand'
    | 'Dosage Form & Pack Compatibility'
    | 'Storage Compatibility'
    | 'Storage Capacity Headroom'
    | 'Transport Feasibility'
    | 'Quantity Availability'
    | 'Recall & Quality Status';
  status: ProofCheckStatus;
  critical: boolean;
  observedValue: string;
  thresholdRule: string;
  detail: string;
}

export interface TransferProofReport {
  proposalId: string;
  overallStatus: 'PROVEN_SAFE' | 'BLOCKED_FAIL' | 'BLOCKED_UNKNOWN';
  autoApprovalAllowed: boolean;
  blockingReasons: string[];
  checks: ProofVerificationCheck[];
  verifiedAt: string;
}

export type ButterflyShockType =
  | 'supplier_shutdown'
  | 'dc_failure'
  | 'transport_disruption'
  | 'demand_surge'
  | 'cold_chain_failure'
  | 'expiry_spike';

export interface ButterflyCascadeResult {
  activeShocks: ButterflyShockType[];
  shockSummary: string;
  stageSummary: {
    stage: 1 | 2 | 3;
    label: string;
    hospitalsAffected: number;
    medicinesImpacted: number;
    unmetUnits: number;
  }[];
  dependencyGraphNodes: {
    id: string;
    code: string;
    label: string;
    kind: 'Supplier' | 'Depot' | 'Hospital';
    stageAffected: 0 | 1 | 2 | 3;
    unmetUnits: number;
    criticalMedicines: string[];
  }[];
  dependencyEdges: {
    fromId: string;
    toId: string;
    stage: 1 | 2 | 3;
    status: 'Disrupted' | 'Strained' | 'Rescue Corridor';
    label: string;
  }[];
  hospitalImpacts: {
    stage: 1 | 2 | 3;
    facilityId: string;
    facilityCode: string;
    facilityName: string;
    impactReason: string;
    affectedMedicines: string[];
    unmetUnits: number;
  }[];
  alternativePlans: {
    label: string;
    planDescription: string;
    hospitalsProtected: number;
    corridorCount: number;
    feasible: boolean;
    estimatedEtaHours: number;
    costInr: number;
  }[];
  simulatedNotice: string;
}

export interface EvidenceVaultRecord {
  id: string;
  seqIndex?: number;
  prevHash?: string;
  recordHash?: string;
  createdAt: string;
  proposalId: string;
  eventType:
    | 'PROPOSAL_EVALUATED'
    | 'TRANSFER_APPROVED'
    | 'TRANSFER_REJECTED'
    | 'TRANSFER_ROLLED_BACK'
    | 'BATCH_QUARANTINED'
    | 'BATCH_VERIFIED'
    | 'EQUITY_WEIGHTS_UPDATED'
    | 'NETWORK_BASELINE';
  routeLabel: string;
  medicineName: string;
  unit: string;
  decisionStatus: string;
  originalInventorySnapshot: {
    donorFacilityCode: string;
    donorStockBefore: number;
    donorSafetyStock: number;
    receiverFacilityCode: string;
    receiverStockBefore: number;
    batchNumber: string;
    batchQtyBefore: number;
  };
  forecastInputs: {
    receiverDailyDemand: number;
    demandStdDev: number;
    leadTimeDays: number;
    demandMultiplier: number;
    method: string;
  };
  calculationResults: {
    zScoreBefore: number;
    probBeforePct: number;
    zScoreAfter: number;
    probAfterPct: number;
    riskReductionPct: number;
    safetyMarginAfterUnits: number;
  };
  selectedRecommendation: string;
  rejectedAlternatives: string[];
  humanApproval: {
    reviewer: string;
    decision: string;
    reviewedAt: string;
    proofGatePassed: boolean;
  };
  transferExecution: {
    executed: boolean;
    quantityMoved: number;
    destBatchNumber?: string;
  };
  finalInventoryState: {
    donorStockAfter: number;
    receiverStockAfter: number;
  };
  reproducibilityDigest: string;
}

export type EmergencyStrategyId =
  | 'no_intervention'
  | 'local_redistribution'
  | 'regional_redistribution'
  | 'emergency_procurement'
  | 'combined_rescue';

export interface EmergencyStrategyOutcome {
  strategyId: EmergencyStrategyId;
  strategyName: string;
  projectedStockouts: number;
  facilitiesAffected: number;
  unmetDemandUnits: number;
  expiryWasteUnits: number;
  redistributedUnits: number;
  procuredUnits: number;
  estimatedCostInr: number;
  avgCoverageDays: number;
  maxRecoveryDays: number;
  tradeOffNote: string;
}

export interface EvidenceVaultChainStatus {
  valid: boolean;
  totalCommittedRecords: number;
  genesisHash: string;
  headHash: string;
  brokenAtSeq?: number;
  verifiedAt: string;
  disclaimer: string;
}

export interface EquityPriorityConfig {
  urgencyWeightPct: number;
  stockoutTimeWeightPct: number;
  demandWeightPct: number;
  remotenessWeightPct: number;
  accessibilityWeightPct: number;
  populationWeightPct: number;
  ruralBonusMultiplier: number;
  lastReviewedBy: string;
  lastReviewedAt: string;
}

export interface EquityFacilityRanking {
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  tier: Facility['tier'];
  city: string;
  state: string;
  populationServed: number;
  remotenessScore: number;
  routeAccessibilityScore: number;
  criticalPairsCount: number;
  minDaysRemaining: number;
  avgDailyDemand: number;
  compositePriorityScore: number;
  rank: number;
  explanation: string;
}

export interface WarRoomTimelineEvent {
  timeLabel: string;
  phase: 'Detection' | 'Escalation' | 'Safety Gate' | 'Redistribution' | 'Procurement Recovery';
  severity: 'Critical' | 'High' | 'Resolved';
  event: string;
  impactSummary: string;
}

export interface WarRoomDailyCurvePoint {
  day: number;
  label: string;
  noInterventionStockouts: number;
  procurementOnlyStockouts: number;
  aiCombinedStockouts: number;
  unmetNoIntervention: number;
  unmetProcurementOnly: number;
  unmetAiCombined: number;
}

export interface NationalEmergencyResult {
  activeCrises: ButterflyShockType[];
  severityLabel: string;
  crisisDescription: string;
  strategies: EmergencyStrategyOutcome[];
  recommendedStrategyId: EmergencyStrategyId;
  dailyCurves: WarRoomDailyCurvePoint[];
  eventTimeline: WarRoomTimelineEvent[];
  simulatedNotice: string;
}

export interface UnitInventoryBreakdown {
  unit: string;
  skuCount: number;
  totalUsableStock: number;
  totalSafetyStock: number;
  transferableSurplus: number;
  expiringUnits: number;
  nearExpiryRescueableUnits: number;
  totalStockValueInr: number;
}

export interface DailyConsumptionRecord {
  date: string;
  unitsConsumed: number;
}

export interface PendingPurchaseOrder {
  id: string;
  facilityId: string;
  medicineId: string;
  quantity: number;
  expectedArrivalDate: string;
  supplierName: string;
  status: 'Ordered' | 'Dispatched';
}

export interface TransportRoute {
  id: string;
  fromFacilityId: string;
  toFacilityId: string;
  distanceKm: number;
  transitHours: number;
  coldChainSupported: boolean;
  transportCostPerUnitInr: number;
  isDisrupted: boolean;
  disruptionReason?: string;
  coldChainRiskScore?: number; // 0 to 100
  coldChainRiskLevel?: 'Low' | 'Elevated' | 'Critical';
  disasterType?: 'None' | 'Flood' | 'Road Block' | 'Cold-Van Fault';
}

export interface ForecastPoint {
  dayOffset: number;
  date: string;
  historicalUnits?: number;
  forecastUnits: number;
  lowerBound: number;
  upperBound: number;
  projectedStock: number;
}

export interface StockoutPrediction {
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  city: string;
  medicineId: string;
  medicineName: string;
  medicineCode: string;
  category: string;
  isEssential: boolean;
  unit: string;
  currentStock: number;
  safetyStock: number;
  avgDailyDemand: number;
  demandStdDev: number;
  demandTrendPct: number;
  supplierLeadTimeDays: number;
  pendingPoUnits: number;
  estimatedDaysRemaining: number;
  expectedStockoutDate: string | null;
  reorderPoint: number;
  shortageProbability: number; // 0 to 1 analytical normal CDF
  riskCategory: RiskCategory;
  forecastMethod: string;
  riskExplanation: string;
  assumptions: string[];
  calculationBreakdown: {
    leadTimeDemand: number;
    leadTimeStdDev: number;
    availableWithinLead: number;
    zScore: number;
    safetyStockFormula: string;
    reorderPointFormula: string;
  };
  forecast7DayTotal: number;
  forecast7DayDaily: {
    date: string;
    dayLabel: string;
    units: number;
    lowerBound: number;
    upperBound: number;
  }[];
  demandAnomaly: {
    detected: boolean;
    severity: 'Spike' | 'Elevated' | 'Normal';
    zScore: number;
    pctAboveBaseline: number;
    reason: string;
  };
  supplierDelayImpact: {
    baseLeadTimeDays: number;
    stressedLeadTimeDays: number;
    addedDeficitUnits: number;
    baseProbability: number;
    stressedProbability: number;
    note: string;
  };
  dataQuality: {
    completenessPct: number;
    observationDays: number;
    outlierDays: number;
    missingDataWarning: string | null;
    status: 'Verified' | 'Partial' | 'Degraded';
  };
  forecastEvaluation: {
    method: string;
    backtestWindowDays: number;
    mae: number;
    rmse: number;
    mapePct: number;
    note: string;
  };
  mlModelComparison?: MlModelComparison;
  explainability12?: ExplainableAiRecommendationCard;
  dataSource: string;
  limitations: string[];
  dataReliabilityScore: number;
  timeSeries: ForecastPoint[];
}

export interface ExpiryRescueItem {
  batchId: string;
  batchNumber: string;
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  quantity: number;
  manufacturedDate: string;
  expiryDate: string;
  daysUntilExpiry: number;
  facilityAvgDailyDemand: number;
  projectedUnitsUsedBeforeExpiry: number;
  projectedWastedUnits: number;
  estimatedWasteValueInr: number;
  fefoRank: number;
  storageCondition: StorageType;
  storageVerified: boolean;
  isRecalled: boolean;
  safeToRedistribute: boolean;
  safetyChecks: {
    notExpired: boolean;
    sufficientShelfLife: boolean;
    storageVerified: boolean;
    notRecalled: boolean;
    transportFeasible: boolean;
    reason: string;
  };
  recommendedTargetFacilityId?: string;
  recommendedTargetFacilityName?: string;
  recommendedTransferQty?: number;
}

export interface TransferProposal {
  id: string;
  sourceFacilityId: string;
  sourceFacilityName: string;
  sourceFacilityCode: string;
  destinationFacilityId: string;
  destinationFacilityName: string;
  destinationFacilityCode: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  batchId: string;
  batchNumber: string;
  batchExpiryDate: string;
  daysUntilExpiry: number;
  transferQuantity: number;
  sourceStockBefore: number;
  sourceSafetyStock: number;
  sourceStockAfter: number;
  destStockBefore: number;
  destStockAfter: number;
  distanceKm: number;
  estimatedArrivalHours: number;
  estimatedArrivalLabel: string;
  transportCostInr: number;
  reason: string;
  riskReductionPct: number;
  fairnessPriorityScore: number;
  safetyValidationPassed: boolean;
  safetyValidationNotes: string[];
  objectiveBreakdown: {
    totalScore: number;
    shortageReductionScore: number;
    expiryPreventionScore: number;
    transitSpeedScore: number;
    fairnessScore: number;
    safetyMarginAfterUnits: number;
  };
  alternativeSolutions: {
    candidateLabel: string;
    sourceFacilityCode: string;
    batchNumber: string;
    transferQuantity: number;
    transitHours: number;
    compositeScore: number;
    feasible: boolean;
    whyNotPreferred: string;
  }[];
  counterfactualReasoning: {
    whyFacilitySelected: string;
    whyQuantityRecommended: string;
    whyOthersRejected: string[];
    whatIfNoAction: string;
    alternativeAction: string;
    fairnessAllocationNote: string;
  };
  status: ProposalStatus;
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  dispatchedAt?: string;
  receivedAt?: string;
  receivedBy?: string;
  finalOutcome?: string;
  isExpiryRescue: boolean;
  proofReport?: TransferProofReport;
}

export interface RejectedTransferCandidate {
  sourceFacilityName: string;
  destinationFacilityName: string;
  medicineName: string;
  batchNumber: string;
  rejectionReason: string;
  ruleViolated:
    | 'Expired Batch'
    | 'Recalled Batch'
    | 'Damaged Batch'
    | 'Insufficient Shelf Life'
    | 'Expires Before Arrival'
    | 'Cold-Chain Mismatch'
    | 'Unverified Storage'
    | 'Incompatible Dosage/Pack'
    | 'Storage Capacity Exceeded'
    | 'Route Unavailable'
    | 'Donor Safety Stock Breach';
}

export interface ProcurementRecommendation {
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  currentStock: number;
  pendingPoUnits: number;
  incomingRedistributionUnits: number;
  forecast30DayDemand: number;
  leadTimeDemand: number;
  safetyStock: number;
  reorderPoint: number;
  suggestedOrderQty: number;
  recommendedReorderDate: string;
  estimatedCostInr: number;
  overPurchaseAvoidedUnits: number;
  overPurchaseSavingsInr: number;
  urgency: 'Immediate' | 'Within 7 Days' | 'Scheduled' | 'No Order Needed';
  explanation: string;
}

export interface CounterfactualComparison {
  strategy: 'No Intervention' | 'Redistribution Only' | 'Procurement Only' | 'Combined AI Strategy';
  projectedStockouts: number;
  criticalFacilitiesAffected: number;
  unmetDemandUnits: number;
  expiringInventoryUnits: number;
  transferUnits: number;
  procurementRequiredUnits: number;
  estimatedWasteUnits: number;
  remainingSafetyStockUnits: number;
  estimatedTotalCostInr: number;
  avgDaysOfCoverage: number;
}

export interface SimulationTimelineStep {
  day: number;
  label: string;
  phase: 'Before Crisis' | 'During Crisis' | 'After Intervention';
  noInterventionStockouts: number;
  combinedInterventionStockouts: number;
  networkCoveragePct: number;
  eventNote: string;
  facilityStates: {
    facilityId: string;
    facilityCode: string;
    totalUnits: number;
    criticalCount: number;
    surplusUnits: number;
    status: 'Critical' | 'Strained' | 'Surplus' | 'Healthy';
  }[];
}

export interface DigitalTwinState {
  activeScenario: ScenarioType;
  scenarioTitle: string;
  scenarioDescription: string;
  triggeredAt: string | null;
  liveDemoMode: boolean;
  liveDemoStep: number;
  demandMultiplier: number;
  leadTimeDeltaDays: number;
  affectedFacilityIds: string[];
  disruptedRouteCount: number;
  whatIfNothingNarrative: string;
  beforeMetrics: {
    criticalShortages: number;
    highRiskCount: number;
    projectedWastageUnits: number;
    avgCoverageDays: number;
  };
  afterMetrics: {
    criticalShortages: number;
    highRiskCount: number;
    projectedWastageUnits: number;
    avgCoverageDays: number;
  };
  counterfactuals: CounterfactualComparison[];
  timeline: SimulationTimelineStep[];
}

export interface DecisionBrief {
  id: string;
  title: string;
  severity: 'Critical' | 'High' | 'Advisory';
  whatIsHappening: string;
  whyItIsHappening: string;
  whyRiskDetected: string;
  whyHospitalSelected: string;
  whyQuantityChosen: string;
  whyOthersRejected: string;
  whatIfNoAction: string;
  alternativeSolution: string;
  affectedHospitals: string[];
  recommendedAction: string;
  alternatives: string[];
  assumptions: string[];
  limitations: string[];
  dataReliability: string;
  relatedProposalId?: string;
}

export interface FairnessSummary {
  allocationPrinciples: string[];
  antiHoardingAlerts: {
    facilityCode: string;
    facilityName: string;
    medicineName: string;
    currentStock: number;
    safetyPlusBuffer: number;
    excessHoardedUnits: number;
  }[];
  competingRequests: {
    medicineName: string;
    competingFacilities: string[];
    allocationMethod: string;
  }[];
}

export interface ImpactAnalyticsSummary {
  simulatedNotice: string;
  potentialStockoutsPrevented: number;
  medicineWastageAvoidedUnits: number;
  medicineWastageAvoidedInr: number;
  procurementExpenditureEstimateInr: number;
  overPurchasingAvoidedInr: number;
  transferEfficiencyPct: number;
  criticalFacilitiesProtected: number;
  estimatedDecisionTimeSavedHours: number;
  baselineVsIntervention: {
    metric: string;
    baseline: number;
    withIntervention: number;
    unit: string;
  }[];
  wastageBreakdown: {
    category: string;
    atRiskUnits: number;
    rescuedUnits: number;
  }[];
}

export type RescuePlanStrategyId =
  | 'fastest'
  | 'lowest_cost'
  | 'min_expiry_waste'
  | 'max_shortage_reduction';

export type BlackoutMode =
  | 'supplier_failure'
  | 'hub_failure'
  | 'route_disruption'
  | 'regional_surge'
  | 'combined';

export interface RescueTransferHop {
  hopId: string;
  sourceFacilityId: string;
  sourceFacilityCode: string;
  sourceFacilityName: string;
  destinationFacilityId: string;
  destinationFacilityCode: string;
  destinationFacilityName: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  batchId: string;
  batchNumber: string;
  batchExpiryDate: string;
  daysUntilExpiry: number;
  quantity: number;
  transitHours: number;
  transportCostInr: number;
  sourceStockBefore: number;
  sourceSafetyStock: number;
  sourceStockAfter: number;
  sourceDaysBefore: number;
  sourceDaysAfter: number;
  destStockBefore: number;
  destStockAfter: number;
  destDaysBefore: number;
  destDaysAfter: number;
  shortageReducedUnits: number;
  expiryWasteRescuedUnits: number;
  storageRequirement: StorageType;
  routeId: string;
}

export interface RippleCheckResult {
  hopId: string;
  sourceFacilityCode: string;
  destinationFacilityCode: string;
  medicineName: string;
  quantity: number;
  donorDaysRemainingAfter: number;
  donorBreachesSafetyStock: boolean;
  donorCreatedNewShortage: boolean;
  circularDetected: boolean;
  verdict:
    | 'Safe'
    | 'Rejected - Donor Strain'
    | 'Rejected - Secondary Shortage'
    | 'Rejected - Circular Chain'
    | 'Rejected - Safety Constraint';
  simulationDetail: string;
}

export interface RescueMissionPlan {
  strategyId: RescuePlanStrategyId;
  label: string;
  objectiveTag: string;
  summary: string;
  transfers: RescueTransferHop[];
  totalUnitsRedistributed: number;
  totalShortageReducedUnits: number;
  expiryWastePreventedUnits: number;
  totalTransportCostInr: number;
  maxTransitHours: number;
  avgTransitHours: number;
  hospitalsProtectedCount: number;
  tradeOffAnalysis: string;
  simulatedNotice: string;
}

export interface RescueDecisionAudit {
  recommendationId: string;
  title: string;
  inputData: string[];
  calculation: string;
  constraints: string[];
  alternatives: string[];
  rejectionReasons: string[];
  finalRecommendation: string;
}

export interface BlackoutSimulationResult {
  mode: BlackoutMode;
  modeLabel: string;
  simulatedNotice: string;
  affectedFacilityCount: number;
  affectedMedicineCount: number;
  totalUnmetDemandUnits: number;
  projectedStockoutPairs: number;
  avgRecoveryDays: number;
  affectedHospitals: {
    facilityId: string;
    facilityCode: string;
    facilityName: string;
    city: string;
    medicineCountAtRisk: number;
    criticalMedicines: string[];
    unmetDemandUnits: number;
    recoveryHours: number;
    severity: 'Blackout Risk' | 'Severe Strain' | 'Moderate';
  }[];
  affectedMedicines: {
    medicineId: string;
    medicineName: string;
    totalShortfallUnits: number;
    facilitiesImpacted: number;
    blackoutEtaDays: number;
  }[];
}

export interface ResilienceIndicator {
  name: string;
  rawValueLabel: string;
  weightPct: number;
  normalizedScore: number;
  weightedContribution: number;
  formula: string;
}

export interface NetworkResilienceScore {
  overallScore: number;
  grade: 'High Resilience' | 'Moderate Resilience' | 'Elevated Vulnerability' | 'Critical Fragility';
  formulaDescription: string;
  indicators: ResilienceIndicator[];
  simulatedNotice: string;
}

export interface RescueNodeState {
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  city: string;
  lat: number;
  lng: number;
  totalStock: number;
  totalSafetyStock: number;
  incomingRescueUnits: number;
  outgoingRescueUnits: number;
  preRescueCriticalCount: number;
  postRescueCriticalCount: number;
}

export interface RescueNetworkIntelligence {
  autopilotStatus: string;
  recommendedPlanId: RescuePlanStrategyId;
  plans: RescueMissionPlan[];
  rippleChecks: RippleCheckResult[];
  rejectedChainsCount: number;
  resilience: NetworkResilienceScore;
  blackoutPrediction: BlackoutSimulationResult;
  decisionAudits: RescueDecisionAudit[];
  nodeStates: RescueNodeState[];
}

export interface NetworkOverview {
  simulatedDataNotice: string;
  currentDate: string;
  kpis: {
    totalConnectedHospitals: number;
    totalMedicineInventoryUnits: number;
    totalDistinctMedicines: number;
    medicinesAtCriticalRisk: number;
    predictedStockoutEvents: number;
    expiringMedicineBatches: number;
    availableSurplusUnits: number;
    pendingTransferProposals: number;
    approvedTransferProposals: number;
    estimatedWastageAvoidedUnits: number;
    estimatedWastageAvoidedInr: number;
  };
  riskDistribution: { category: RiskCategory; count: number }[];
  recentAlerts: {
    id: string;
    severity: 'Critical' | 'High' | 'Info';
    title: string;
    detail: string;
    facilityName: string;
    medicineName: string;
    timestamp: string;
  }[];
  facilities: Facility[];
  medicines: Medicine[];
  batches: InventoryBatch[];
  routes: TransportRoute[];
  pendingOrders: PendingPurchaseOrder[];
  predictions: StockoutPrediction[];
  expiryRescues: ExpiryRescueItem[];
  proposals: TransferProposal[];
  rejectedCandidates: RejectedTransferCandidate[];
  procurement: ProcurementRecommendation[];
  digitalTwin: DigitalTwinState;
  decisionBriefs: DecisionBrief[];
  fairnessSummary: FairnessSummary;
  impactAnalytics: ImpactAnalyticsSummary;
  rescueNetwork: RescueNetworkIntelligence;
  equityPriority: {
    config: EquityPriorityConfig;
    rankings: EquityFacilityRanking[];
    formulaNote: string;
  };
  unitBreakdowns: UnitInventoryBreakdown[];
  proofNetwork: {
    passports: MedicineDnaPassport[];
    coldChainAlerts: ColdChainAlert[];
    tempSpecs: StorageTempSpec[];
    butterflyEffect: ButterflyCascadeResult;
    evidenceVault: EvidenceVaultRecord[];
    evidenceVaultChain: EvidenceVaultChainStatus;
    nationalEmergency: NationalEmergencyResult;
  };
  truthEngine: TruthEngineReport;
  outbreakState: OutbreakState;
  validationLab: ValidationLabReport;
}

export type AuthRole = 'ADMIN' | 'QA_OFFICER' | 'AUDITOR';

export interface AuthSessionUser {
  id: string;
  username: string;
  displayName: string;
  role: AuthRole;
}

export interface MlModelEvaluationRow {
  modelId: 'holt_winters' | 'gbdt_regressor' | 'moving_avg_baseline';
  modelName: string;
  forecast7DayTotal: number;
  dailyForecast: number;
  backtestMae: number;
  backtestRmse: number;
  empiricalConfidencePct: number;
  isSelected: boolean;
  rationale: string;
}

export interface MlFeatureContribution {
  featureName: string;
  contributionPct: number;
  direction: 'Increases Demand' | 'Stabilizes' | 'Seasonal Effect';
  observedSummary: string;
}

export interface MlModelComparison {
  selectedModel: 'Holt-Winters Seasonal' | 'GBDT Demand Regressor' | 'Simple Baseline (Short History)';
  historyLengthDays: number;
  ensembleForecastDaily: number;
  empiricalConfidencePct: number;
  confidenceLabel: string;
  models: MlModelEvaluationRow[];
  featureContributions: MlFeatureContribution[];
}

export interface ExplainableAiRecommendationCard {
  problemDetected: string;
  hospitalAffected: string;
  medicineName: string;
  currentStockLabel: string;
  dailyConsumptionLabel: string;
  predictedStockoutDate: string;
  shortageProbabilityPct: number;
  empiricalConfidencePct: number;
  reasonsDetected: string[];
  alternativesEvaluated: string[];
  expectedBenefits: string;
  risksAndAssumptions: string;
}

export type TruthAnomalyType =
  | 'DUPLICATE_RECORD'
  | 'NEGATIVE_OR_IMPOSSIBLE_QTY'
  | 'EXPIRED_OR_RECALLED_OR_DAMAGED'
  | 'SUSPICIOUS_LEDGER_SPIKE'
  | 'PHYSICAL_DIGITAL_DISCREPANCY'
  | 'MISSING_TELEMETRY';

export interface TruthAnomalyRecord {
  id: string;
  anomalyType: TruthAnomalyType;
  severity: 'Critical' | 'High' | 'Moderate';
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  batchId: string;
  batchNumber: string;
  digitalQty: number;
  verifiedPhysicalQty: number;
  excludedUnits: number;
  status: 'OPEN' | 'RECONCILED' | 'EXCLUDED';
  detectionRule: string;
  detail: string;
  auditedAt: string;
}

export interface FacilityTruthScore {
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  truthConfidencePct: number;
  completenessPct: number;
  anomalyCount: number;
  excludedUnits: number;
  verifiedUnits: number;
}

export interface TruthEngineReport {
  overallTruthConfidencePct: number;
  dataQualityScorePct: number;
  totalBatchesScanned: number;
  verifiedCleanBatches: number;
  quarantinedOrExcludedBatches: number;
  excludedUnverifiedUnits: number;
  openAnomaliesCount: number;
  reconciledCount: number;
  anomalies: TruthAnomalyRecord[];
  facilityScores: FacilityTruthScore[];
  auditPolicyNote: string;
}

export type OutbreakType = 'none' | 'dengue' | 'malaria' | 'seasonal_respiratory' | 'custom_spike';

export interface OutbreakState {
  activeOutbreak: OutbreakType;
  label: string;
  severityMultiplier: number;
  affectedStates: string[];
  affectedMedicineIds: string[];
  affectedFacilityCount: number;
  forecastedExtraUnits7d: number;
  startedAt: string | null;
  nonDiagnosticDisclaimer: string;
}

export interface VoiceCommandParseResult {
  clientTxId: string;
  rawTranscript: string;
  detectedLanguage: 'Hindi (Devanagari)' | 'Hinglish' | 'English';
  action: 'RECEIVE' | 'ISSUE' | 'STOCK_CHECK' | 'QUARANTINE' | 'UNKNOWN';
  facilityId: string | null;
  facilityName: string | null;
  medicineId: string | null;
  medicineName: string | null;
  quantity: number | null;
  unit: string | null;
  confidencePct: number;
  requiresConfirmation: boolean;
  warnings: string[];
  confirmationSummary: string;
}

export interface PhcVoiceTransactionRecord {
  clientTxId: string;
  facilityId: string;
  medicineId: string;
  action: string;
  quantity: number;
  unit: string;
  rawTranscript: string;
  language: string;
  actor: string;
  syncedAt: string;
}

export interface ValidationMethodMetrics {
  methodId: 'traditional_inventory' | 'basic_threshold' | 'aushadhi_netra_ai';
  methodName: string;
  stockoutRatePct: number;
  forecastMae: number;
  forecastRmse: number;
  expiryWastePct: number;
  unmetDemandPct: number;
  avgResponseHours: number;
  ruralEquityCoveragePct: number;
  transferSafetyCompliancePct: number;
  notes: string;
}

export interface ValidationLabReport {
  evaluationDatasetLabel: string;
  reproducibilitySeed: string;
  replayHorizonDays: number;
  evaluatedSeriesCount: number;
  backtestWindowDays: number;
  methods: ValidationMethodMetrics[];
  assumptions: string[];
  limitations: string[];
}

export interface QrScanVerificationResult {
  verified: boolean;
  signatureValid: boolean;
  scannedPayload: string;
  batchId?: string;
  batchNumber: string;
  medicineName: string;
  facilityName: string;
  expiryDate: string;
  daysUntilExpiry: number;
  qualityStatus: string;
  isRecalled: boolean;
  isExpired: boolean;
  coldChainVerified: boolean;
  safeToDispenseOrTransfer: boolean;
  verdictLabel: string;
  reasons: string[];
}

export interface RescueMissionSession {
  missionId: string;
  startedAt: string;
  title: string;
  targetFacilityCode: string;
  targetMedicineName: string;
  primaryProposalId: string;
  criticalBefore: number;
  projectedCriticalAfter: number;
  stage: 'AWAITING_APPROVAL' | 'COMPLETED';
  steps: {
    id: number;
    phase: string;
    label: string;
    detail: string;
    completed: boolean;
  }[];
}

export interface BackupSnapshotMeta {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  recordCounts: {
    facilities: number;
    medicines: number;
    batches: number;
    proposals: number;
    evidenceVault: number;
    truthAudits: number;
    voiceTx: number;
  };
}


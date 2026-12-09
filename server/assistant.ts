import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { NetworkOverview } from '../shared/types.js';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export interface AssistantResponse {
  answer: string;
  engineLabel: string;
  mode: 'gemini' | 'deterministic-fallback';
  dataSource: string;
  fallbackReason?: string;
  simulatedNotice: string;
  citedRecords: { label: string; value: string }[];
}

export function getGeminiStatus() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  return {
    configured,
    model: GEMINI_MODEL,
    mode: configured ? 'gemini-live-ready' : 'deterministic-fallback',
  };
}

function buildGroundedContext(overview: NetworkOverview): string {
  const criticalList = overview.predictions
    .filter((p) => p.riskCategory === 'Critical' || p.riskCategory === 'High')
    .slice(0, 15)
    .map(
      (p) =>
        `- ${p.facilityCode} (${p.facilityName}) | ${p.medicineName}: stock=${p.currentStock} ${p.unit}, demand=${p.avgDailyDemand}/day, daysLeft=${p.estimatedDaysRemaining}, safetyStock=${p.safetyStock}, pendingPO=${p.pendingPoUnits}, risk=${p.riskCategory}`
    )
    .join('\n');

  const medXRows = overview.predictions
    .filter((p) => p.medicineId === 'MED-X')
    .map(
      (p) =>
        `- ${p.facilityCode}: ${p.currentStock} ${p.unit}, demand=${p.avgDailyDemand}/day, daysLeft=${p.estimatedDaysRemaining}, safetyStock=${p.safetyStock}, risk=${p.riskCategory}`
    )
    .join('\n');

  const expiryList = overview.expiryRescues
    .slice(0, 10)
    .map(
      (e) =>
        `- Batch ${e.batchNumber} (${e.medicineName}) at ${e.facilityCode}: qty=${e.quantity}, expiresIn=${e.daysUntilExpiry}d, projectedWaste=${e.projectedWastedUnits}, safeToTransfer=${e.safeToRedistribute}, target=${e.recommendedTargetFacilityName ?? 'None'}`
    )
    .join('\n');

  const proposalList = overview.proposals
    .slice(0, 10)
    .map(
      (pr) =>
        `- ${pr.id} [${pr.status}]: ${pr.transferQuantity} ${pr.unit} of ${pr.medicineName} from ${pr.sourceFacilityCode} to ${pr.destinationFacilityCode} (Batch ${pr.batchNumber}, ETA ${pr.estimatedArrivalLabel}, riskReduction=${pr.riskReductionPct}%)`
    )
    .join('\n');

  return `SIMULATED NETWORK SNAPSHOT (${overview.currentDate})
Active Scenario: ${overview.digitalTwin.scenarioTitle}
KPIs: Hospitals=${overview.kpis.totalConnectedHospitals}, TotalUnits=${overview.kpis.totalMedicineInventoryUnits}, CriticalRisks=${overview.kpis.medicinesAtCriticalRisk}, PendingTransfers=${overview.kpis.pendingTransferProposals}, WastageAvoidedUnits=${overview.kpis.estimatedWastageAvoidedUnits}

MEDICINE X STATUS ACROSS HOSPITALS:
${medXRows}

TOP CRITICAL & HIGH RISK ITEMS:
${criticalList}

EXPIRY RESCUE (FEFO):
${expiryList}

REDISTRIBUTION PROPOSALS:
${proposalList}`;
}

function deterministicFallbackAnswer(
  question: string,
  overview: NetworkOverview,
  fallbackReason?: string
): AssistantResponse {
  const q = question.toLowerCase();
  const medX = overview.predictions.filter((p) => p.medicineId === 'MED-X');
  const facA = medX.find((p) => p.facilityId === 'FAC-A');
  const facB = medX.find((p) => p.facilityId === 'FAC-B');
  const facC = medX.find((p) => p.facilityId === 'FAC-C');
  const dataSource = `SQLite Simulated Corpus (${overview.facilities.length} nodes, ${overview.batches.length} batches, Truth Confidence ${overview.truthEngine.overallTruthConfidencePct}%)`;
  const simulatedNotice = overview.simulatedDataNotice;

  if (q.includes('medicine x') || q.includes('facility a') || q.includes('facility b') || q.includes('ceftriaxone')) {
    const prop = overview.proposals.find((p) => p.medicineId === 'MED-X');
    return {
      engineLabel: 'Deterministic Grounded SQLite Engine (Offline / No-Key Demo Mode)',
      mode: 'deterministic-fallback',
      dataSource,
      fallbackReason,
      simulatedNotice,
      answer: `Based on live simulated records as of ${overview.currentDate}: Facility A holds ${facA?.currentStock ?? 0} vials of Medicine X (Ceftriaxone 1g IV) with ${facA?.avgDailyDemand ?? 0}/day demand (~${facA?.estimatedDaysRemaining ?? 0} days remaining — ${facA?.riskCategory}). Facility B holds ${facB?.currentStock ?? 0} vials (safety stock ${facB?.safetyStock}), including an expiring FEFO batch (CEX-2025-EXP45, 24 days remaining). Facility C holds ${facC?.currentStock ?? 0} vials (~${facC?.estimatedDaysRemaining ?? 0} days remaining). ${prop ? `Recommended action: Proposal ${prop.id} transfers ${prop.transferQuantity} vials from Facility B to Facility A (ETA ${prop.estimatedArrivalLabel}), cutting Facility A stockout risk by ${prop.riskReductionPct}% while keeping Facility B well above safety stock.` : 'All Medicine X transfers have already been processed.'}`,
      citedRecords: [
        { label: 'Facility A Medicine X', value: `${facA?.currentStock ?? 0} vials (${facA?.riskCategory})` },
        { label: 'Facility B Medicine X', value: `${facB?.currentStock ?? 0} vials (Surplus)` },
        { label: 'Facility C Medicine X', value: `${facC?.currentStock ?? 0} vials` },
      ],
    };
  }

  if (q.includes('expir') || q.includes('fefo') || q.includes('waste')) {
    const rescueable = overview.expiryRescues.filter((e) => e.safeToRedistribute);
    const blocked = overview.expiryRescues.filter((e) => !e.safeToRedistribute).slice(0, 3);
    return {
      engineLabel: 'Deterministic Grounded SQLite Engine (Offline / No-Key Demo Mode)',
      mode: 'deterministic-fallback',
      dataSource,
      fallbackReason,
      simulatedNotice,
      answer: `FEFO Expiry Rescue currently monitors ${overview.expiryRescues.length} near-expiry or flagged batches. ${rescueable.length} batches pass all 5 safety gates (not expired, sufficient shelf life, verified storage, not recalled, feasible route) representing ${overview.kpis.estimatedWastageAvoidedUnits} rescueable units (₹${overview.kpis.estimatedWastageAvoidedInr.toLocaleString('en-IN')}). Top rescue candidate: ${rescueable[0] ? `${rescueable[0].batchNumber} (${rescueable[0].medicineName}) at ${rescueable[0].facilityCode} expiring in ${rescueable[0].daysUntilExpiry} days.` : 'None currently pending.'} ${blocked.length ? `Safety Engine also blocked ${blocked.length} unsafe batches (e.g., ${blocked[0].batchNumber}: ${blocked[0].safetyChecks.reason}).` : ''}`,
      citedRecords: [
        { label: 'Expiring Batches (<45d)', value: `${overview.kpis.expiringMedicineBatches}` },
        { label: 'Rescueable Units', value: `${overview.kpis.estimatedWastageAvoidedUnits}` },
        { label: 'Estimated Waste Avoided', value: `₹${overview.kpis.estimatedWastageAvoidedInr.toLocaleString('en-IN')}` },
      ],
    };
  }

  const topCrit = overview.predictions
    .filter((p) => p.riskCategory === 'Critical')
    .sort((a, b) => a.estimatedDaysRemaining - b.estimatedDaysRemaining)
    .slice(0, 3);

  return {
    engineLabel: 'Deterministic Grounded SQLite Engine (Offline / No-Key Demo Mode)',
    mode: 'deterministic-fallback',
    dataSource,
    fallbackReason,
    simulatedNotice,
    answer: `Active network state (${overview.digitalTwin.scenarioTitle}): ${overview.kpis.medicinesAtCriticalRisk} facility-medicine pairs are at Critical risk and ${overview.kpis.pendingTransferProposals} human-approval transfer proposals are queued. Most urgent deficits: ${topCrit.map((c) => `${c.facilityCode} ${c.medicineName} (${c.currentStock} ${c.unit}, ${c.estimatedDaysRemaining}d left)`).join('; ')}. Combined redistribution and smart procurement avoids ₹${overview.impactAnalytics.overPurchasingAvoidedInr.toLocaleString('en-IN')} in unnecessary over-purchasing.`,
    citedRecords: [
      { label: 'Critical Risks', value: `${overview.kpis.medicinesAtCriticalRisk}` },
      { label: 'Pending Proposals', value: `${overview.kpis.pendingTransferProposals}` },
      { label: 'Over-Purchase Avoided', value: `₹${overview.impactAnalytics.overPurchasingAvoidedInr.toLocaleString('en-IN')}` },
    ],
  };
}

export async function askDecisionAssistant(
  question: string,
  overview: NetworkOverview
): Promise<AssistantResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const topCrit = overview.predictions
    .filter((p) => p.riskCategory === 'Critical')
    .slice(0, 3);

  const defaultCitations = [
    { label: 'Scenario', value: overview.digitalTwin.scenarioTitle },
    { label: 'Critical Risks', value: `${overview.kpis.medicinesAtCriticalRisk}` },
    {
      label: 'Top Urgent Node',
      value: topCrit[0] ? `${topCrit[0].facilityCode} · ${topCrit[0].medicineCode}` : 'None',
    },
  ];

  const dataSource = `Gemini (${GEMINI_MODEL}) Grounded in SQLite Simulated Corpus (${overview.facilities.length} nodes, Truth ${overview.truthEngine.overallTruthConfidencePct}%)`;

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return deterministicFallbackAnswer(
      question,
      overview,
      'GEMINI_API_KEY is not configured on the server; answering from deterministic grounded SQLite telemetry.'
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contextBlock = buildGroundedContext(overview);
    const geminiPromise = ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Question from Chief Medical Supply Officer: ${question}\n\n${contextBlock}`,
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        systemInstruction:
          'You are the Explainable AI Decision Assistant for AUSHADHI NETRA AI, a simulated Indian healthcare supply network. Answer concisely in 3-5 clear, factual sentences. ONLY cite exact facilities, medicines, batch numbers, quantities, and numbers present in the provided SIMULATED NETWORK SNAPSHOT. Never invent stock numbers, patients saved, or model accuracy scores. Always remind briefly that data is simulated.',
      },
    });

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 15000);
    });

    const response = await Promise.race([geminiPromise, timeoutPromise]);
    if (!response) {
      return deterministicFallbackAnswer(
        question,
        overview,
        'Live Gemini API request timed out after 15s; served verified deterministic SQLite fallback.'
      );
    }

    const text = response.text?.trim();
    if (!text) {
      return deterministicFallbackAnswer(
        question,
        overview,
        'Live Gemini API returned an empty response; served verified deterministic SQLite fallback.'
      );
    }

    return {
      answer: text,
      engineLabel: `Gemini (${GEMINI_MODEL}) · Grounded in SQLite Telemetry`,
      mode: 'gemini',
      dataSource,
      simulatedNotice: overview.simulatedDataNotice,
      citedRecords: defaultCitations,
    };
  } catch (err: any) {
    return deterministicFallbackAnswer(
      question,
      overview,
      `Live Gemini API call failed (${err?.message || 'upstream error'}); served verified deterministic SQLite fallback.`
    );
  }
}

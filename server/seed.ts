import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  BatchTransferLogEntry,
  BatchVerificationEvent,
  EvidenceVaultRecord,
  Facility,
  StorageTempSpec,
  StorageType,
  TemperatureReading,
} from '../shared/types.js';

export const SIM_CURRENT_DATE = '2026-12-07';
export const GENESIS_HASH = 'GENESIS-0000000000000000';

export const STORAGE_TEMP_SPECS: Record<StorageType, StorageTempSpec> = {
  'Cold Chain (2-8°C)': {
    storageType: 'Cold Chain (2-8°C)',
    minTempC: 2.0,
    maxTempC: 8.0,
    label: '2.0°C – 8.0°C (Configured Simulated Product Spec)',
    policySource: 'Simulated WHO PQS / CDSCO Cold-Chain Threshold',
  },
  'Frozen (-20°C)': {
    storageType: 'Frozen (-20°C)',
    minTempC: -25.0,
    maxTempC: -15.0,
    label: '-25.0°C – -15.0°C (Configured Simulated Product Spec)',
    policySource: 'Simulated WHO PQS Deep-Freeze Threshold',
  },
  'Ambient (15-25°C)': {
    storageType: 'Ambient (15-25°C)',
    minTempC: 15.0,
    maxTempC: 25.0,
    label: '15.0°C – 25.0°C (Configured Simulated Product Spec)',
    policySource: 'Simulated IP Controlled Room Temperature Spec',
  },
  'Pressurized Gas': {
    storageType: 'Pressurized Gas',
    minTempC: 10.0,
    maxTempC: 30.0,
    label: '10.0°C – 30.0°C (Configured Simulated Product Spec)',
    policySource: 'Simulated Medical Gas Cylinder Vault Spec',
  },
};

const SEED_MANUFACTURERS = [
  'Cipla Ltd',
  'Sun Pharmaceutical Industries',
  "Dr. Reddy's Laboratories",
  'Biocon Biologics Ltd',
  'Bharat Biotech International',
  'Zydus Lifesciences',
  'Alkem Laboratories',
];

function buildNormalTempHistory(storage: StorageType, seedOffset: number): TemperatureReading[] {
  const spec = STORAGE_TEMP_SPECS[storage];
  const mid = (spec.minTempC + spec.maxTempC) / 2;
  const span = Math.max(0.4, (spec.maxTempC - spec.minTempC) * 0.22);
  return [-18, -12, -6, 0].map((hrOffset, idx) => {
    const t = Number((mid + Math.sin(seedOffset + idx * 1.3) * span).toFixed(1));
    const ts =
      hrOffset === 0
        ? `${SIM_CURRENT_DATE} 08:00 IST`
        : `${addDaysIso(SIM_CURRENT_DATE, -1)} ${String(24 + hrOffset).padStart(2, '0')}:00 IST`;
    return {
      timestamp: ts,
      tempC: t,
      status: 'OK',
      sensorNote: 'Automated calibrated logger reading within configured bounds',
    };
  });
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const d = new Date(baseIso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(fromIso + 'T00:00:00Z').getTime();
  const b = new Date(toIso + 'T00:00:00Z').getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

interface SeedFacility {
  id: string;
  code: string;
  name: string;
  city: string;
  state: string;
  tier: Facility['tier'];
  lat: number;
  lng: number;
  bedCapacity: number;
  icuBeds: number;
  coldChainCapable: boolean;
  storageReliability: number;
  priorityWeight: number;
  populationServed: number;
  remotenessScore: number;
  routeAccessibilityScore: number;
  storageCapacityUnits: number;
}

interface SeedMedicine {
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
  criticalityWeight: number;
  storageRequirement: StorageType;
  minShelfLifeDaysForTransfer: number;
  unitCostInr: number;
  defaultLeadTimeDays: number;
  baseDemand: number;
}

export const SEED_FACILITIES: SeedFacility[] = [
  {
    id: 'FAC-A',
    code: 'DEL-FAC-A',
    name: 'Facility A · Delhi NCR Trauma Hub',
    city: 'New Delhi',
    state: 'Delhi',
    tier: 'Apex Trauma',
    lat: 28.6139,
    lng: 77.209,
    bedCapacity: 950,
    icuBeds: 185,
    coldChainCapable: true,
    storageReliability: 0.97,
    priorityWeight: 1.45,
    populationServed: 2450000,
    remotenessScore: 1.5,
    routeAccessibilityScore: 9.6,
    storageCapacityUnits: 9500,
  },
  {
    id: 'FAC-B',
    code: 'MUM-FAC-B',
    name: 'Facility B · Mumbai Regional Medical Depot',
    city: 'Mumbai',
    state: 'Maharashtra',
    tier: 'Regional Depot',
    lat: 19.076,
    lng: 72.8777,
    bedCapacity: 1200,
    icuBeds: 210,
    coldChainCapable: true,
    storageReliability: 0.98,
    priorityWeight: 1.15,
    populationServed: 3100000,
    remotenessScore: 1.2,
    routeAccessibilityScore: 9.8,
    storageCapacityUnits: 14000,
  },
  {
    id: 'FAC-C',
    code: 'BLR-FAC-C',
    name: 'Facility C · Bengaluru Specialty Hospital',
    city: 'Bengaluru',
    state: 'Karnataka',
    tier: 'Tertiary Hub',
    lat: 12.9716,
    lng: 77.5946,
    bedCapacity: 780,
    icuBeds: 130,
    coldChainCapable: true,
    storageReliability: 0.96,
    priorityWeight: 1.25,
    populationServed: 1650000,
    remotenessScore: 1.8,
    routeAccessibilityScore: 9.2,
    storageCapacityUnits: 7200,
  },
  {
    id: 'FAC-D',
    code: 'PAT-AIIMS',
    name: 'AIIMS Patna Emergency & Critical Node',
    city: 'Patna',
    state: 'Bihar',
    tier: 'Apex Trauma',
    lat: 25.5941,
    lng: 85.1376,
    bedCapacity: 820,
    icuBeds: 140,
    coldChainCapable: true,
    storageReliability: 0.93,
    priorityWeight: 1.4,
    populationServed: 1980000,
    remotenessScore: 4.5,
    routeAccessibilityScore: 6.8,
    storageCapacityUnits: 7500,
  },
  {
    id: 'FAC-E',
    code: 'VEL-CMC',
    name: 'CMC Vellore Referral Center',
    city: 'Vellore',
    state: 'Tamil Nadu',
    tier: 'Tertiary Hub',
    lat: 12.9165,
    lng: 79.1325,
    bedCapacity: 1100,
    icuBeds: 165,
    coldChainCapable: true,
    storageReliability: 0.97,
    priorityWeight: 1.3,
    populationServed: 1420000,
    remotenessScore: 3.2,
    routeAccessibilityScore: 8.1,
    storageCapacityUnits: 8500,
  },
  {
    id: 'FAC-F',
    code: 'CHD-PGI',
    name: 'PGIMER Chandigarh Northern Hub',
    city: 'Chandigarh',
    state: 'Chandigarh',
    tier: 'Apex Trauma',
    lat: 30.7333,
    lng: 76.7794,
    bedCapacity: 900,
    icuBeds: 150,
    coldChainCapable: true,
    storageReliability: 0.96,
    priorityWeight: 1.35,
    populationServed: 1540000,
    remotenessScore: 2.8,
    routeAccessibilityScore: 8.6,
    storageCapacityUnits: 8200,
  },
  {
    id: 'FAC-G',
    code: 'KOL-SSKM',
    name: 'SSKM Kolkata Eastern Medical Hub',
    city: 'Kolkata',
    state: 'West Bengal',
    tier: 'Tertiary Hub',
    lat: 22.5726,
    lng: 88.3639,
    bedCapacity: 850,
    icuBeds: 120,
    coldChainCapable: true,
    storageReliability: 0.94,
    priorityWeight: 1.28,
    populationServed: 2150000,
    remotenessScore: 2.3,
    routeAccessibilityScore: 8.4,
    storageCapacityUnits: 8000,
  },
  {
    id: 'FAC-H',
    code: 'JAI-SMS',
    name: 'SMS Jaipur District Medical Center',
    city: 'Jaipur',
    state: 'Rajasthan',
    tier: 'District Hospital',
    lat: 26.9124,
    lng: 75.7873,
    bedCapacity: 600,
    icuBeds: 85,
    coldChainCapable: true,
    storageReliability: 0.91,
    priorityWeight: 1.2,
    populationServed: 1120000,
    remotenessScore: 4.1,
    routeAccessibilityScore: 7.4,
    storageCapacityUnits: 5400,
  },
  {
    id: 'FAC-I',
    code: 'HYD-NIMS',
    name: 'NIMS Hyderabad Deccan Depot',
    city: 'Hyderabad',
    state: 'Telangana',
    tier: 'Regional Depot',
    lat: 17.385,
    lng: 78.4867,
    bedCapacity: 800,
    icuBeds: 130,
    coldChainCapable: true,
    storageReliability: 0.96,
    priorityWeight: 1.18,
    populationServed: 1780000,
    remotenessScore: 1.9,
    routeAccessibilityScore: 9.1,
    storageCapacityUnits: 11000,
  },
  {
    id: 'FAC-J',
    code: 'PUN-KEM',
    name: 'KEM Pune Clinical Facility',
    city: 'Pune',
    state: 'Maharashtra',
    tier: 'Tertiary Hub',
    lat: 18.5204,
    lng: 73.8567,
    bedCapacity: 650,
    icuBeds: 95,
    coldChainCapable: true,
    storageReliability: 0.95,
    priorityWeight: 1.22,
    populationServed: 1260000,
    remotenessScore: 2.2,
    routeAccessibilityScore: 8.9,
    storageCapacityUnits: 6200,
  },
  {
    id: 'FAC-K',
    code: 'CHE-APL',
    name: 'Chennai Coastal Critical Care Wing',
    city: 'Chennai',
    state: 'Tamil Nadu',
    tier: 'Tertiary Hub',
    lat: 13.0827,
    lng: 80.2707,
    bedCapacity: 720,
    icuBeds: 115,
    coldChainCapable: true,
    storageReliability: 0.95,
    priorityWeight: 1.25,
    populationServed: 1620000,
    remotenessScore: 2.0,
    routeAccessibilityScore: 9.0,
    storageCapacityUnits: 6800,
  },
  {
    id: 'FAC-L',
    code: 'GUW-GMC',
    name: 'GMCH Guwahati North-East CHC Node',
    city: 'Guwahati',
    state: 'Assam',
    tier: 'CHC',
    lat: 26.1445,
    lng: 91.7362,
    bedCapacity: 540,
    icuBeds: 75,
    coldChainCapable: false,
    storageReliability: 0.87,
    priorityWeight: 1.42,
    populationServed: 980000,
    remotenessScore: 7.4,
    routeAccessibilityScore: 4.9,
    storageCapacityUnits: 4600,
  },
  {
    id: 'FAC-M',
    code: 'GAD-PHC',
    name: 'Gadchiroli Tribal Primary Health Centre (PHC)',
    city: 'Gadchiroli',
    state: 'Maharashtra',
    tier: 'PHC',
    lat: 20.1849,
    lng: 80.0036,
    bedCapacity: 60,
    icuBeds: 6,
    coldChainCapable: true,
    storageReliability: 0.89,
    priorityWeight: 1.56,
    populationServed: 215000,
    remotenessScore: 9.3,
    routeAccessibilityScore: 3.4,
    storageCapacityUnits: 1200,
  },
  {
    id: 'FAC-N',
    code: 'BST-CHC',
    name: 'Bastar Rural Community Health Centre (CHC)',
    city: 'Jagdalpur',
    state: 'Chhattisgarh',
    tier: 'CHC',
    lat: 19.0748,
    lng: 82.0085,
    bedCapacity: 140,
    icuBeds: 16,
    coldChainCapable: true,
    storageReliability: 0.9,
    priorityWeight: 1.48,
    populationServed: 365000,
    remotenessScore: 8.6,
    routeAccessibilityScore: 4.1,
    storageCapacityUnits: 2400,
  },
];

export const SEED_MEDICINES: SeedMedicine[] = [
  {
    id: 'MED-X',
    code: 'NLEM-MED-X',
    name: 'Medicine X (Ceftriaxone 1g IV)',
    genericName: 'Ceftriaxone Sodium',
    category: 'Essential Antibiotic',
    unit: 'vials',
    strength: '1 g',
    dosageForm: 'IV Lyophilized Vial',
    compatiblePackUnits: ['vials', 'box-10-vials'],
    isEssential: true,
    criticalityWeight: 10,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 14,
    unitCostInr: 145,
    defaultLeadTimeDays: 7,
    baseDemand: 3.4,
  },
  {
    id: 'MED-02',
    code: 'NLEM-INS-02',
    name: 'Insulin Glargine 100 IU/mL',
    genericName: 'Insulin Glargine',
    category: 'Endocrine & Metabolic',
    unit: 'pens',
    strength: '100 IU/mL',
    dosageForm: 'Pre-filled Pen (SC)',
    compatiblePackUnits: ['pens', 'box-5-pens'],
    isEssential: true,
    criticalityWeight: 9,
    storageRequirement: 'Cold Chain (2-8°C)',
    minShelfLifeDaysForTransfer: 21,
    unitCostInr: 490,
    defaultLeadTimeDays: 6,
    baseDemand: 4.8,
  },
  {
    id: 'MED-03',
    code: 'NLEM-EPI-03',
    name: 'Epinephrine 1mg/mL Ampoule',
    genericName: 'Adrenaline Bitartrate',
    category: 'Cardiac Resuscitation',
    unit: 'ampoules',
    strength: '1 mg/mL',
    dosageForm: 'IV/IM Sterile Ampoule',
    compatiblePackUnits: ['ampoules', 'box-10-ampoules'],
    isEssential: true,
    criticalityWeight: 10,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 15,
    unitCostInr: 65,
    defaultLeadTimeDays: 5,
    baseDemand: 5.5,
  },
  {
    id: 'MED-04',
    code: 'NLEM-HEP-04',
    name: 'Heparin Sodium 5000 IU/mL',
    genericName: 'Unfractionated Heparin',
    category: 'Anticoagulant',
    unit: 'vials',
    strength: '5000 IU/mL',
    dosageForm: 'Multi-Dose Inj Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 9,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 18,
    unitCostInr: 210,
    defaultLeadTimeDays: 7,
    baseDemand: 4.1,
  },
  {
    id: 'MED-05',
    code: 'NLEM-MER-05',
    name: 'Meropenem 1g IV Injection',
    genericName: 'Meropenem Trihydrate',
    category: 'Critical Care Antibiotic',
    unit: 'vials',
    strength: '1 g',
    dosageForm: 'IV Infusion Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 9,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 14,
    unitCostInr: 620,
    defaultLeadTimeDays: 8,
    baseDemand: 3.0,
  },
  {
    id: 'MED-06',
    code: 'NLEM-NOR-06',
    name: 'Norepinephrine 4mg/4mL',
    genericName: 'Noradrenaline',
    category: 'ICU Vasopressor',
    unit: 'ampoules',
    strength: '4 mg/4 mL',
    dosageForm: 'IV Concentrate Ampoule',
    compatiblePackUnits: ['ampoules'],
    isEssential: true,
    criticalityWeight: 10,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 15,
    unitCostInr: 185,
    defaultLeadTimeDays: 6,
    baseDemand: 3.8,
  },
  {
    id: 'MED-07',
    code: 'NLEM-OXY-07',
    name: 'Medical Oxygen Cylinders (B-Type)',
    genericName: 'Compressed Medical O2',
    category: 'Respiratory Support',
    unit: 'cylinders',
    strength: '99.5% USP O2',
    dosageForm: 'B-Type Pressurized Cylinder',
    compatiblePackUnits: ['cylinders'],
    isEssential: true,
    criticalityWeight: 10,
    storageRequirement: 'Pressurized Gas',
    minShelfLifeDaysForTransfer: 30,
    unitCostInr: 950,
    defaultLeadTimeDays: 4,
    baseDemand: 6.2,
  },
  {
    id: 'MED-08',
    code: 'NLEM-REM-08',
    name: 'Remdesivir 100mg Lyophilized',
    genericName: 'Remdesivir',
    category: 'Antiviral',
    unit: 'vials',
    strength: '100 mg',
    dosageForm: 'IV Lyophilized Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 8,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 20,
    unitCostInr: 1650,
    defaultLeadTimeDays: 9,
    baseDemand: 1.9,
  },
  {
    id: 'MED-09',
    code: 'NLEM-AMP-09',
    name: 'Amphotericin B Liposomal 50mg',
    genericName: 'Liposomal Amphotericin B',
    category: 'Critical Antifungal',
    unit: 'vials',
    strength: '50 mg',
    dosageForm: 'Liposomal IV Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 9,
    storageRequirement: 'Cold Chain (2-8°C)',
    minShelfLifeDaysForTransfer: 21,
    unitCostInr: 3400,
    defaultLeadTimeDays: 10,
    baseDemand: 1.4,
  },
  {
    id: 'MED-10',
    code: 'NLEM-VAN-10',
    name: 'Vancomycin 500mg IV',
    genericName: 'Vancomycin HCl',
    category: 'Critical Care Antibiotic',
    unit: 'vials',
    strength: '500 mg',
    dosageForm: 'IV Infusion Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 8,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 14,
    unitCostInr: 310,
    defaultLeadTimeDays: 7,
    baseDemand: 2.8,
  },
  {
    id: 'MED-11',
    code: 'NLEM-ENO-11',
    name: 'Enoxaparin 40mg Pre-filled',
    genericName: 'Enoxaparin Sodium',
    category: 'Anticoagulant',
    unit: 'syringes',
    strength: '40 mg/0.4 mL',
    dosageForm: 'Pre-filled SC Syringe',
    compatiblePackUnits: ['syringes'],
    isEssential: true,
    criticalityWeight: 8,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 18,
    unitCostInr: 390,
    defaultLeadTimeDays: 6,
    baseDemand: 4.5,
  },
  {
    id: 'MED-12',
    code: 'NLEM-ALB-12',
    name: 'Human Albumin 20% 100mL',
    genericName: 'Human Serum Albumin',
    category: 'Plasma Expander',
    unit: 'bottles',
    strength: '20% w/v',
    dosageForm: 'IV Infusion Bottle (100mL)',
    compatiblePackUnits: ['bottles'],
    isEssential: true,
    criticalityWeight: 9,
    storageRequirement: 'Cold Chain (2-8°C)',
    minShelfLifeDaysForTransfer: 25,
    unitCostInr: 4200,
    defaultLeadTimeDays: 8,
    baseDemand: 2.1,
  },
  {
    id: 'MED-13',
    code: 'NLEM-ALT-13',
    name: 'Alteplase 50mg Thrombolytic',
    genericName: 'Recombinant tPA',
    category: 'Stroke & MI Emergency',
    unit: 'kits',
    strength: '50 mg',
    dosageForm: 'IV Lyophilized Kit + Diluent',
    compatiblePackUnits: ['kits'],
    isEssential: true,
    criticalityWeight: 10,
    storageRequirement: 'Cold Chain (2-8°C)',
    minShelfLifeDaysForTransfer: 21,
    unitCostInr: 22500,
    defaultLeadTimeDays: 10,
    baseDemand: 0.7,
  },
  {
    id: 'MED-14',
    code: 'NLEM-PCM-14',
    name: 'Paracetamol IV 1000mg/100mL',
    genericName: 'Acetaminophen IV',
    category: 'Analgesic & Antipyretic',
    unit: 'bottles',
    strength: '1000 mg/100 mL',
    dosageForm: 'IV Infusion Bottle',
    compatiblePackUnits: ['bottles'],
    isEssential: true,
    criticalityWeight: 7,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 14,
    unitCostInr: 95,
    defaultLeadTimeDays: 5,
    baseDemand: 8.5,
  },
  {
    id: 'MED-15',
    code: 'NLEM-SAL-15',
    name: 'Salbutamol Nebuliser Solution',
    genericName: 'Albuterol Sulfate',
    category: 'Respiratory Support',
    unit: 'respules',
    strength: '2.5 mg/2.5 mL',
    dosageForm: 'Inhalation Respule',
    compatiblePackUnits: ['respules'],
    isEssential: true,
    criticalityWeight: 8,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 15,
    unitCostInr: 28,
    defaultLeadTimeDays: 5,
    baseDemand: 9.2,
  },
  {
    id: 'MED-16',
    code: 'NLEM-DEX-16',
    name: 'Dexamethasone 4mg/mL Inj',
    genericName: 'Dexamethasone Phosphate',
    category: 'Corticosteroid',
    unit: 'vials',
    strength: '4 mg/mL',
    dosageForm: 'IV/IM Inj Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 8,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 14,
    unitCostInr: 42,
    defaultLeadTimeDays: 5,
    baseDemand: 6.8,
  },
  {
    id: 'MED-17',
    code: 'NLEM-AZI-17',
    name: 'Azithromycin 500mg IV',
    genericName: 'Azithromycin Dihydrate',
    category: 'Essential Antibiotic',
    unit: 'vials',
    strength: '500 mg',
    dosageForm: 'IV Infusion Vial',
    compatiblePackUnits: ['vials'],
    isEssential: true,
    criticalityWeight: 7,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 14,
    unitCostInr: 165,
    defaultLeadTimeDays: 6,
    baseDemand: 4.4,
  },
  {
    id: 'MED-18',
    code: 'NLEM-ATR-18',
    name: 'Atropine Sulfate 0.6mg/mL',
    genericName: 'Atropine',
    category: 'Emergency Resuscitation',
    unit: 'ampoules',
    strength: '0.6 mg/mL',
    dosageForm: 'IV/IM Sterile Ampoule',
    compatiblePackUnits: ['ampoules'],
    isEssential: true,
    criticalityWeight: 9,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 15,
    unitCostInr: 35,
    defaultLeadTimeDays: 6,
    baseDemand: 3.6,
  },
  {
    id: 'MED-19',
    code: 'NLEM-MET-19',
    name: 'Metformin HCl 500mg Strip',
    genericName: 'Metformin',
    category: 'Chronic Care',
    unit: 'strips',
    strength: '500 mg',
    dosageForm: 'Oral Tablet (10s Strip)',
    compatiblePackUnits: ['strips'],
    isEssential: false,
    criticalityWeight: 5,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 20,
    unitCostInr: 24,
    defaultLeadTimeDays: 7,
    baseDemand: 12.0,
  },
  {
    id: 'MED-20',
    code: 'NLEM-ORS-20',
    name: 'Oral Rehydration Salts (WHO)',
    genericName: 'WHO Low-Osmolarity ORS',
    category: 'Electrolyte & Fluid',
    unit: 'sachets',
    strength: '20.5 g WHO Formula',
    dosageForm: 'Oral Powder Sachet',
    compatiblePackUnits: ['sachets'],
    isEssential: true,
    criticalityWeight: 7,
    storageRequirement: 'Ambient (15-25°C)',
    minShelfLifeDaysForTransfer: 20,
    unitCostInr: 18,
    defaultLeadTimeDays: 4,
    baseDemand: 14.5,
  },
];

export function resetAndSeedDatabase(db: DatabaseSync): void {
  const rand = mulberry32(20261207);

  db.exec(`
    DELETE FROM evidence_vault;
    DELETE FROM transfer_proposals;
    DELETE FROM pending_orders;
    DELETE FROM consumption_history;
    DELETE FROM inventory_batches;
    DELETE FROM transport_routes;
    DELETE FROM medicines;
    DELETE FROM facilities;
    DELETE FROM simulation_state;
    DELETE FROM equity_priority_config;
    DELETE FROM audit_logs;
    DELETE FROM inventory_truth_audits;
    DELETE FROM phc_voice_transactions;
    DELETE FROM outbreak_state;
  `);

  const insertFacility = db.prepare(`
    INSERT INTO facilities (
      id, code, name, city, state, tier, lat, lng, bed_capacity, icu_beds,
      cold_chain_capable, storage_reliability, priority_weight,
      population_served, remoteness_score, route_accessibility_score, storage_capacity_units
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const f of SEED_FACILITIES) {
    insertFacility.run(
      f.id,
      f.code,
      f.name,
      f.city,
      f.state,
      f.tier,
      f.lat,
      f.lng,
      f.bedCapacity,
      f.icuBeds,
      f.coldChainCapable ? 1 : 0,
      f.storageReliability,
      f.priorityWeight,
      f.populationServed,
      f.remotenessScore,
      f.routeAccessibilityScore,
      f.storageCapacityUnits
    );
  }

  const insertMed = db.prepare(`
    INSERT INTO medicines (
      id, code, name, generic_name, category, unit,
      strength, dosage_form, compatible_pack_units_json,
      is_essential, criticality_weight, storage_requirement,
      min_shelf_life_days_for_transfer, unit_cost_inr, default_lead_time_days
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of SEED_MEDICINES) {
    insertMed.run(
      m.id,
      m.code,
      m.name,
      m.genericName,
      m.category,
      m.unit,
      m.strength,
      m.dosageForm,
      JSON.stringify(m.compatiblePackUnits),
      m.isEssential ? 1 : 0,
      m.criticalityWeight,
      m.storageRequirement,
      m.minShelfLifeDaysForTransfer,
      m.unitCostInr,
      m.defaultLeadTimeDays
    );
  }

  const insertRoute = db.prepare(`
    INSERT INTO transport_routes (id, from_facility_id, to_facility_id, distance_km, transit_hours, cold_chain_supported, transport_cost_per_unit_inr, is_disrupted, disruption_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < SEED_FACILITIES.length; i++) {
    for (let j = 0; j < SEED_FACILITIES.length; j++) {
      if (i === j) continue;
      const from = SEED_FACILITIES[i];
      const to = SEED_FACILITIES[j];
      const dist = haversineKm(from.lat, from.lng, to.lat, to.lng);
      // Last-mile rural routes add realistic terrain delay
      const ruralPenalty = to.tier === 'PHC' || from.tier === 'PHC' ? 2.8 : to.tier === 'CHC' ? 1.4 : 0;
      const transitHours =
        dist > 750
          ? Number((3.5 + dist / 320 + ruralPenalty).toFixed(1))
          : Number((1.5 + dist / 62 + ruralPenalty).toFixed(1));
      const coldChain = from.coldChainCapable && to.coldChainCapable ? 1 : 0;
      const costPerUnit = Number((8 + dist * 0.035 + ruralPenalty * 1.5).toFixed(2));
      insertRoute.run(
        `RT-${from.id}-${to.id}`,
        from.id,
        to.id,
        dist,
        transitHours,
        coldChain,
        costPerUnit,
        0,
        null
      );
    }
  }

  const insertBatch = db.prepare(`
    INSERT INTO inventory_batches (
      id, facility_id, medicine_id, batch_number, manufacturer,
      strength, dosage_form, pack_unit, manufactured_date, expiry_date,
      quantity, storage_condition, storage_verified, is_recalled, quality_status,
      temperature_history_json, transfer_history_json, verification_history_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertConsumption = db.prepare(`
    INSERT INTO consumption_history (facility_id, medicine_id, date, units_consumed)
    VALUES (?, ?, ?, ?)
  `);

  const insertPo = db.prepare(`
    INSERT INTO pending_orders (id, facility_id, medicine_id, quantity, expected_arrival_date, supplier_name, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  let batchSeq = 100;
  let poSeq = 1;

  for (let fi = 0; fi < SEED_FACILITIES.length; fi++) {
    const fac = SEED_FACILITIES[fi];
    for (let mi = 0; mi < SEED_MEDICINES.length; mi++) {
      const med = SEED_MEDICINES[mi];
      const manufacturer = SEED_MANUFACTURERS[(mi + fi) % SEED_MANUFACTURERS.length];

      // Determine exact facility-medicine demand and stock archetype
      const scaleFactor = Math.max(0.28, fac.bedCapacity / 800);
      let dailyMean = med.baseDemand * scaleFactor;
      let trendSlope = 0.002 * ((fi + mi) % 5 - 1);
      let totalStock = Math.round(dailyMean * (14 + ((fi * 7 + mi * 3) % 18)));
      let splitExpiring = false;
      let expiryDaysPrimary = 160 + ((fi * 17 + mi * 23) % 210);
      let expiryDaysExpiring = 25;

      // Exact Judge Mode baseline challenge numbers for Medicine X (MED-X) at FAC-A, FAC-B, FAC-C
      if (med.id === 'MED-X' && fac.id === 'FAC-A') {
        dailyMean = 4.4;
        trendSlope = 0.028;
        totalStock = 5;
        expiryDaysPrimary = 140;
      } else if (med.id === 'MED-X' && fac.id === 'FAC-B') {
        dailyMean = 1.25;
        trendSlope = -0.003;
        totalStock = 100;
        splitExpiring = true;
        expiryDaysExpiring = 24;
        expiryDaysPrimary = 220;
      } else if (med.id === 'MED-X' && fac.id === 'FAC-C') {
        dailyMean = 1.85;
        trendSlope = 0.004;
        totalStock = 20;
        expiryDaysPrimary = 135;
      } else if (fac.id === 'FAC-M' && med.id === 'MED-03') {
        // Explicit Zero-Stock PHC rural critical scenario (0 ampoules Epinephrine on hand)
        dailyMean = 1.8;
        trendSlope = 0.022;
        totalStock = 0;
      } else if (fac.id === 'FAC-M' && med.id === 'MED-X') {
        // Rural PHC acute antibiotic deficit
        dailyMean = 1.4;
        trendSlope = 0.019;
        totalStock = 2;
      } else if (fac.id === 'FAC-N' && med.id === 'MED-06') {
        dailyMean = 1.6;
        trendSlope = 0.018;
        totalStock = 3;
      } else {
        const selector = (fi * 13 + mi * 7) % 19;
        if (selector === 0 || selector === 1) {
          totalStock = Math.max(2, Math.round(dailyMean * (1.4 + selector * 0.6)));
          trendSlope = 0.018;
        } else if (selector === 2 || selector === 3) {
          totalStock = Math.max(4, Math.round(dailyMean * 4.2));
          trendSlope = 0.012;
        } else if (selector === 4 || selector === 5) {
          totalStock = Math.round(dailyMean * 36);
          splitExpiring = true;
          expiryDaysExpiring = 22 + ((fi + mi) % 14);
        } else if (fac.tier === 'Regional Depot' && mi % 2 === 0) {
          totalStock = Math.round(dailyMean * 32);
        }
      }

      for (let d = -89; d <= 0; d++) {
        const dayDate = addDaysIso(SIM_CURRENT_DATE, d);
        const progress = (d + 89) / 89;
        const weekdayEffect = (d + 90) % 7 === 0 || (d + 90) % 7 === 6 ? 0.88 : 1.05;
        const seasonalWave = 1 + 0.08 * Math.sin((d + fi * 4) / 7);
        const noise = 0.84 + rand() * 0.32;
        const val = Math.max(
          0.2,
          Number((dailyMean * (1 + trendSlope * progress * 8) * weekdayEffect * seasonalWave * noise).toFixed(2))
        );
        insertConsumption.run(fac.id, med.id, dayDate, val);
      }

      if (totalStock === 0) {
        // Skip creating usable stock batch for true Zero-Stock rural test case
        continue;
      }

      const defaultVerification = (tsDate: string): BatchVerificationEvent[] => [
        {
          timestamp: `${tsDate} 10:30 IST`,
          verifier: `${fac.code} Receiving Pharmacist`,
          action: 'Verified QA',
          note: `Batch label, ${med.strength} ${med.dosageForm}, and seal integrity verified on receipt.`,
        },
      ];

      if (splitExpiring && totalStock >= 20) {
        const expiringQty = med.id === 'MED-X' && fac.id === 'FAC-B' ? 45 : Math.round(totalStock * 0.42);
        const freshQty = totalStock - expiringQty;
        batchSeq++;
        const mfgA = addDaysIso(SIM_CURRENT_DATE, -340);
        const logA: BatchTransferLogEntry[] = [
          {
            timestamp: `${mfgA} 10:30 IST`,
            fromFacilityCode: manufacturer,
            toFacilityCode: fac.code,
            quantity: expiringQty,
            proposalId: 'PRIMARY-RECEIPT',
            status: 'Receipt',
          },
        ];
        insertBatch.run(
          `BAT-${batchSeq}`,
          fac.id,
          med.id,
          med.id === 'MED-X' && fac.id === 'FAC-B' ? 'CEX-2025-EXP45' : `${med.code.slice(5, 8)}-${batchSeq}A`,
          manufacturer,
          med.strength,
          med.dosageForm,
          med.unit,
          mfgA,
          addDaysIso(SIM_CURRENT_DATE, expiryDaysExpiring),
          expiringQty,
          med.storageRequirement,
          1,
          0,
          'Verified QA',
          JSON.stringify(buildNormalTempHistory(med.storageRequirement, batchSeq)),
          JSON.stringify(logA),
          JSON.stringify(defaultVerification(mfgA))
        );
        batchSeq++;
        const mfgB = addDaysIso(SIM_CURRENT_DATE, -45);
        const logB: BatchTransferLogEntry[] = [
          {
            timestamp: `${mfgB} 11:15 IST`,
            fromFacilityCode: manufacturer,
            toFacilityCode: fac.code,
            quantity: freshQty,
            proposalId: 'PRIMARY-RECEIPT',
            status: 'Receipt',
          },
        ];
        insertBatch.run(
          `BAT-${batchSeq}`,
          fac.id,
          med.id,
          med.id === 'MED-X' && fac.id === 'FAC-B' ? 'CEX-2026-NEW55' : `${med.code.slice(5, 8)}-${batchSeq}B`,
          manufacturer,
          med.strength,
          med.dosageForm,
          med.unit,
          mfgB,
          addDaysIso(SIM_CURRENT_DATE, expiryDaysPrimary),
          freshQty,
          med.storageRequirement,
          1,
          0,
          'Verified QA',
          JSON.stringify(buildNormalTempHistory(med.storageRequirement, batchSeq)),
          JSON.stringify(logB),
          JSON.stringify(defaultVerification(mfgB))
        );
      } else {
        batchSeq++;
        const mfg = addDaysIso(SIM_CURRENT_DATE, -95);
        const log: BatchTransferLogEntry[] = [
          {
            timestamp: `${mfg} 09:45 IST`,
            fromFacilityCode: manufacturer,
            toFacilityCode: fac.code,
            quantity: totalStock,
            proposalId: 'PRIMARY-RECEIPT',
            status: 'Receipt',
          },
        ];
        insertBatch.run(
          `BAT-${batchSeq}`,
          fac.id,
          med.id,
          `${med.code.slice(5, 8)}-${batchSeq}`,
          manufacturer,
          med.strength,
          med.dosageForm,
          med.unit,
          mfg,
          addDaysIso(SIM_CURRENT_DATE, expiryDaysPrimary),
          totalStock,
          med.storageRequirement,
          1,
          0,
          'Verified QA',
          JSON.stringify(buildNormalTempHistory(med.storageRequirement, batchSeq)),
          JSON.stringify(log),
          JSON.stringify(defaultVerification(mfg))
        );
      }

      if (
        (fi + mi) % 9 === 0 &&
        !(med.id === 'MED-X' && fac.id === 'FAC-A') &&
        !(fac.id === 'FAC-M' && med.id === 'MED-03')
      ) {
        const poQty = Math.round(dailyMean * 14);
        insertPo.run(
          `PO-2026-${String(poSeq++).padStart(4, '0')}`,
          fac.id,
          med.id,
          poQty,
          addDaysIso(SIM_CURRENT_DATE, 3 + ((fi + mi) % 5)),
          mi % 2 === 0 ? 'Cipla MedSupply India' : 'Sun Pharma Institutional',
          'Dispatched'
        );
      }
    }
  }

  // Safety-gate quarantine & QA verification edge-case batches
  insertBatch.run(
    'BAT-UNSAFE-EXPIRED',
    'FAC-H',
    'MED-03',
    'EPI-2024-EXP00',
    'Alkem Laboratories',
    '1 mg/mL',
    'IV/IM Sterile Ampoule',
    'ampoules',
    addDaysIso(SIM_CURRENT_DATE, -750),
    addDaysIso(SIM_CURRENT_DATE, -12),
    24,
    'Ambient (15-25°C)',
    1,
    0,
    'Expired',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 901)),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -750)} 09:00 IST`,
        fromFacilityCode: 'Alkem Laboratories',
        toFacilityCode: 'JAI-SMS',
        quantity: 24,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Quarantined',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 08:00 IST`,
        verifier: 'Auto Expiry Sentinel',
        action: 'Quarantined',
        note: 'Batch expired 12 days ago; blocked from clinical redistribution.',
      },
    ])
  );

  insertBatch.run(
    'BAT-UNSAFE-RECALL',
    'FAC-D',
    'MED-04',
    'HEP-2026-REC99',
    'Biocon Biologics Ltd',
    '5000 IU/mL',
    'Multi-Dose Inj Vial',
    'vials',
    addDaysIso(SIM_CURRENT_DATE, -120),
    addDaysIso(SIM_CURRENT_DATE, 190),
    30,
    'Ambient (15-25°C)',
    1,
    1,
    'Quality Hold',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 902)),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -120)} 14:20 IST`,
        fromFacilityCode: 'Biocon Biologics Ltd',
        toFacilityCode: 'PAT-AIIMS',
        quantity: 30,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Quarantined',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -2)} 15:10 IST`,
        verifier: 'CDSCO Rapid Recall Feed',
        action: 'Quarantined',
        note: 'Manufacturer lot recall notice issued; transfer permanently forbidden.',
      },
    ])
  );

  insertBatch.run(
    'BAT-UNSAFE-COLDCHAIN',
    'FAC-K',
    'MED-02',
    'INS-2026-UNV18',
    'Biocon Biologics Ltd',
    '100 IU/mL',
    'Pre-filled Pen (SC)',
    'pens',
    addDaysIso(SIM_CURRENT_DATE, -90),
    addDaysIso(SIM_CURRENT_DATE, 110),
    22,
    'Cold Chain (2-8°C)',
    0,
    0,
    'Unknown Telemetry',
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -1)} 12:00 IST`,
        tempC: 4.8,
        status: 'OK',
        sensorNote: 'Initial receipt logger verified',
      },
      {
        timestamp: `${SIM_CURRENT_DATE} 04:00 IST`,
        tempC: null,
        status: 'Missing',
        sensorNote: 'Telemetry gap: refrigeration IoT gateway offline (>4h missing data)',
      },
    ] satisfies TemperatureReading[]),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -90)} 11:00 IST`,
        fromFacilityCode: 'Biocon Biologics Ltd',
        toFacilityCode: 'CHE-APL',
        quantity: 22,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Quarantined',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 04:05 IST`,
        verifier: 'Cold Chain Telemetry Monitor',
        action: 'Telemetry Gap Flagged',
        note: '4h sensor telemetry gap detected; automatic UNKNOWN status blocks approval.',
      },
    ])
  );

  insertBatch.run(
    'BAT-UNSAFE-EXCURSION',
    'FAC-I',
    'MED-02',
    'INS-2026-EXC12',
    'Biocon Biologics Ltd',
    '100 IU/mL',
    'Pre-filled Pen (SC)',
    'pens',
    addDaysIso(SIM_CURRENT_DATE, -60),
    addDaysIso(SIM_CURRENT_DATE, 145),
    28,
    'Cold Chain (2-8°C)',
    0,
    0,
    'Quality Hold',
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -1)} 14:00 IST`,
        tempC: 4.6,
        status: 'OK',
        sensorNote: 'Within 2-8°C range',
      },
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -1)} 20:00 IST`,
        tempC: 12.6,
        status: 'Excursion',
        sensorNote: 'CRITICAL EXCURSION: +4.6°C above 8.0°C configured cold-chain ceiling during chiller fault',
      },
      {
        timestamp: `${SIM_CURRENT_DATE} 06:00 IST`,
        tempC: 11.4,
        status: 'Excursion',
        sensorNote: 'Continued excursion (>8.0°C); automatic Quality Hold engaged',
      },
    ] satisfies TemperatureReading[]),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -60)} 10:00 IST`,
        fromFacilityCode: 'Biocon Biologics Ltd',
        toFacilityCode: 'HYD-NIMS',
        quantity: 28,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Quarantined',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 06:05 IST`,
        verifier: 'HYD-NIMS Cold Chain QA',
        action: 'Quarantined',
        note: 'Repeated 12.6°C excursion outside 2–8°C threshold; placed on Quality Hold.',
      },
    ])
  );

  insertBatch.run(
    'BAT-UNSAFE-TRANSIT-EXP',
    'FAC-I',
    'MED-10',
    'VAN-2025-EXP01',
    'Sun Pharmaceutical Industries',
    '500 mg',
    'IV Infusion Vial',
    'vials',
    addDaysIso(SIM_CURRENT_DATE, -360),
    addDaysIso(SIM_CURRENT_DATE, 1),
    18,
    'Ambient (15-25°C)',
    1,
    0,
    'Verified QA',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 905)),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -360)} 08:30 IST`,
        fromFacilityCode: 'Sun Pharmaceutical Industries',
        toFacilityCode: 'HYD-NIMS',
        quantity: 18,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Receipt',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -360)} 08:45 IST`,
        verifier: 'HYD-NIMS Receiving QA',
        action: 'Verified QA',
        note: 'Valid at receipt; expires in 1 day (too short for inter-city transit).',
      },
    ])
  );

  insertBatch.run(
    'BAT-UNSAFE-DAMAGED',
    'FAC-C',
    'MED-X',
    'CEF-2026-DMG09',
    'Cipla Ltd',
    '1 g',
    'IV Lyophilized Vial',
    'vials',
    addDaysIso(SIM_CURRENT_DATE, -80),
    addDaysIso(SIM_CURRENT_DATE, 180),
    14,
    'Ambient (15-25°C)',
    0,
    0,
    'Damaged',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 906)),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -80)} 11:10 IST`,
        fromFacilityCode: 'Cipla Ltd',
        toFacilityCode: 'BLR-FAC-C',
        quantity: 14,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Quarantined',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 07:30 IST`,
        verifier: 'BLR-FAC-C Pharmacy QA',
        action: 'Quarantined',
        note: 'Damaged outer carton & cracked vial neck seal detected during cycle count; blocked from clinical use.',
      },
    ])
  );

  insertBatch.run(
    'BAT-UNSAFE-PACK',
    'FAC-E',
    'MED-05',
    'MER-2026-INC05',
    'Zydus Lifesciences',
    '500 mg',
    'Oral Tablet',
    'strips',
    addDaysIso(SIM_CURRENT_DATE, -40),
    addDaysIso(SIM_CURRENT_DATE, 210),
    16,
    'Ambient (15-25°C)',
    1,
    0,
    'Verified QA',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 907)),
    JSON.stringify([
      {
        timestamp: `${addDaysIso(SIM_CURRENT_DATE, -40)} 12:00 IST`,
        fromFacilityCode: 'Zydus Lifesciences',
        toFacilityCode: 'VEL-CMC',
        quantity: 16,
        proposalId: 'PRIMARY-RECEIPT',
        status: 'Quarantined',
      },
    ]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 07:45 IST`,
        verifier: 'Dose-Form Constraint Sentinel',
        action: 'Quarantined',
        note: 'Misclassified pack/strength (500 mg Oral Tablet strips) cannot fulfill 1 g IV Infusion Vial deficit.',
      },
    ])
  );

  // Synthetic Inventory Truth Engine Edge Cases (Strictly Excluded from Usable Stock)
  insertBatch.run(
    'BAT-TRUTH-NEG',
    'FAC-H',
    'MED-09',
    'AUG-2026-NEG01',
    'Alkem Laboratories',
    '1.2 g',
    'IV Sterile Vial',
    'vials',
    addDaysIso(SIM_CURRENT_DATE, -30),
    addDaysIso(SIM_CURRENT_DATE, 240),
    -12,
    'Ambient (15-25°C)',
    0,
    0,
    'Quality Hold',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 911)),
    JSON.stringify([]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 07:15 IST`,
        verifier: 'AI Inventory Truth Sentinel',
        action: 'Quarantined',
        note: 'Impossible negative quantity (-12 vials) flagged by Truth Engine; excluded from available supply.',
      },
    ])
  );

  insertBatch.run(
    'BAT-TRUTH-DUP',
    'FAC-D',
    'MED-07',
    'MOR-2026-DUP07',
    "Dr. Reddy's Laboratories",
    '10 mg/mL',
    'IV Ampoule (Narcotic)',
    'ampoules',
    addDaysIso(SIM_CURRENT_DATE, -50),
    addDaysIso(SIM_CURRENT_DATE, 260),
    18,
    'Ambient (15-25°C)',
    0,
    0,
    'Quality Hold',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 912)),
    JSON.stringify([]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 07:20 IST`,
        verifier: 'AI Inventory Truth Sentinel',
        action: 'Quarantined',
        note: 'Duplicate batch lot ingest detected during ERP sync; held pending physical bin verification.',
      },
    ])
  );

  insertBatch.run(
    'BAT-TRUTH-DUP-2',
    'FAC-D',
    'MED-07',
    'MOR-2026-DUP07',
    "Dr. Reddy's Laboratories",
    '10 mg/mL',
    'IV Ampoule (Narcotic)',
    'ampoules',
    addDaysIso(SIM_CURRENT_DATE, -50),
    addDaysIso(SIM_CURRENT_DATE, 260),
    18,
    'Ambient (15-25°C)',
    0,
    0,
    'Quality Hold',
    JSON.stringify(buildNormalTempHistory('Ambient (15-25°C)', 913)),
    JSON.stringify([]),
    JSON.stringify([
      {
        timestamp: `${SIM_CURRENT_DATE} 07:21 IST`,
        verifier: 'AI Inventory Truth Sentinel',
        action: 'Quarantined',
        note: 'Second duplicate entry for lot MOR-2026-DUP07 blocked automatically.',
      },
    ])
  );

  db.prepare(`
    INSERT INTO inventory_truth_audits (
      id, facility_id, medicine_id, batch_id, digital_qty, physical_qty, variance_qty,
      issue_type, status, verified_by, notes, audited_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'TRUTH-CYC-001',
    'FAC-J',
    'MED-04',
    'ALL-MED04-FACJ',
    120,
    68,
    -52,
    'DISCREPANCY',
    'OPEN',
    'PUN-KEM Cycle Count Auditor',
    'Physical shelf count verified 68 vials vs 120 digital ERP units (-52 variance). Truth Engine caps available Heparin stock to physical truth until reconciled.',
    `${SIM_CURRENT_DATE}T07:50:00Z`
  );

  db.prepare(`
    INSERT INTO outbreak_state (id, active_outbreak, severity_multiplier, affected_states_json, affected_medicines_json, triggered_at)
    VALUES (1, 'none', 1.0, '[]', '[]', NULL)
  `).run();

  db.prepare(`
    INSERT INTO equity_priority_config (
      id, urgency_weight_pct, stockout_time_weight_pct, demand_weight_pct,
      remoteness_weight_pct, accessibility_weight_pct, population_weight_pct,
      rural_bonus_multiplier, last_reviewed_by, last_reviewed_at
    ) VALUES (1, 25, 25, 15, 15, 10, 10, 1.35, 'National Supply Equity Committee', ?)
  `).run(SIM_CURRENT_DATE + 'T08:00:00Z');

  db.prepare(`
    INSERT INTO simulation_state (id, active_scenario, scenario_title, scenario_description, triggered_at, live_demo_mode, live_demo_step, demand_multiplier, lead_time_delta_days, affected_facility_ids)
    VALUES (1, 'baseline', 'National Network Baseline', 'Normal 14-facility operational state with real-time predictive demand monitoring across 20 essential medicines (including PHC/CHC rural nodes).', NULL, 0, 0, 1.0, 0, '[]')
  `).run();

  // Seed initial append-only Genesis / Baseline hash-chained record #1 into evidence_vault
  const baselineCreatedAt = SIM_CURRENT_DATE + 'T08:00:00Z';
  const baselineBase: Omit<EvidenceVaultRecord, 'seqIndex' | 'prevHash' | 'recordHash'> = {
    id: 'EV-GENESIS-BASELINE-001',
    createdAt: baselineCreatedAt,
    proposalId: 'NET-BASELINE-SEED',
    eventType: 'NETWORK_BASELINE',
    routeLabel: 'NATIONAL-MESH (14 NODES)',
    medicineName: '20 NLEM Essential Medicines',
    unit: 'mixed',
    decisionStatus: 'Verified Baseline',
    originalInventorySnapshot: {
      donorFacilityCode: 'MUM-FAC-B',
      donorStockBefore: 100,
      donorSafetyStock: 10,
      receiverFacilityCode: 'DEL-FAC-A',
      receiverStockBefore: 5,
      batchNumber: 'CEX-2025-EXP45',
      batchQtyBefore: 45,
    },
    forecastInputs: {
      receiverDailyDemand: 4.4,
      demandStdDev: 0.72,
      leadTimeDays: 7,
      demandMultiplier: 1.0,
      method: "Holt's Double Exponential Smoothing + Normal CDF",
    },
    calculationResults: {
      zScoreBefore: 1.9,
      probBeforePct: 97.1,
      zScoreAfter: 1.9,
      probAfterPct: 97.1,
      riskReductionPct: 0,
      safetyMarginAfterUnits: 90,
    },
    selectedRecommendation: 'Network initialized with 14 hospitals/PHCs/CHCs, batch QR passports, and tamper-evident append-only audit ledger.',
    rejectedAlternatives: ['Quarantined unsafe batches (BAT-UNSAFE-EXPIRED, BAT-UNSAFE-RECALL, BAT-UNSAFE-EXCURSION, BAT-UNSAFE-COLDCHAIN, BAT-UNSAFE-DAMAGED, BAT-UNSAFE-PACK) excluded at genesis.'],
    humanApproval: {
      reviewer: 'Aushadhi Netra System Genesis',
      decision: 'Initialized',
      reviewedAt: baselineCreatedAt,
      proofGatePassed: true,
    },
    transferExecution: {
      executed: false,
      quantityMoved: 0,
    },
    finalInventoryState: {
      donorStockAfter: 100,
      receiverStockAfter: 5,
    },
    reproducibilityDigest: 'genesis-20261207',
  };

  const canonical = JSON.stringify({
    seqIndex: 1,
    prevHash: GENESIS_HASH,
    createdAt: baselineCreatedAt,
    proposalId: baselineBase.proposalId,
    eventType: baselineBase.eventType,
    decisionStatus: baselineBase.decisionStatus,
    reproducibilityDigest: baselineBase.reproducibilityDigest,
  });
  const recordHash = crypto.createHash('sha256').update(canonical).digest('hex');
  const fullGenesisRecord: EvidenceVaultRecord = {
    ...baselineBase,
    seqIndex: 1,
    prevHash: GENESIS_HASH,
    recordHash,
  };

  db.prepare(`
    INSERT INTO evidence_vault (id, seq_index, prev_hash, record_hash, proposal_id, event_type, record_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    fullGenesisRecord.id,
    1,
    GENESIS_HASH,
    recordHash,
    fullGenesisRecord.proposalId,
    fullGenesisRecord.eventType,
    JSON.stringify(fullGenesisRecord),
    baselineCreatedAt
  );

  db.prepare(`
    INSERT INTO audit_logs (action, actor, details, created_at)
    VALUES (?, ?, ?, ?)
  `).run(
    'SYSTEM_INITIALIZED',
    'Aushadhi Netra Engine',
    'Simulated national network seeded with 14 facilities (including Gadchiroli PHC & Bastar CHC), 20 essential medicines, batch QR passports, cold-chain sensors, equity config, and hash-chained audit ledger.',
    baselineCreatedAt
  );
}


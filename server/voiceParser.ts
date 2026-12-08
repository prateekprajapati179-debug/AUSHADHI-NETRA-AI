import crypto from 'crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  Facility,
  Medicine,
  PhcVoiceTransactionRecord,
  VoiceCommandParseResult,
} from '../shared/types.js';
import { SIM_CURRENT_DATE, addDaysIso } from './seed.js';

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const WORD_NUMBERS: Record<string, number> = {
  ek: 1, one: 1,
  do: 2, two: 2,
  teen: 3, three: 3,
  char: 4, four: 4,
  paanch: 5, panch: 5, five: 5,
  chhe: 6, six: 6,
  saat: 7, seven: 7,
  aath: 8, eight: 8,
  nau: 9, nine: 9,
  das: 10, ten: 10,
  pandrah: 15, pandra: 15, fifteen: 15,
  bees: 20, bis: 20, twenty: 20,
  pachchees: 25, twentyfive: 25,
  tees: 30, thirty: 30,
  chalees: 40, forty: 40,
  pachas: 50, fifty: 50,
  sau: 100, hundred: 100,
};

const MEDICINE_ALIASES: Record<string, string[]> = {
  'MED-X': ['ceftriaxone', 'medicine x', 'med-x', 'सेफ्ट्रियाक्सोन', 'injection x'],
  'MED-02': ['insulin', 'insugen', 'इंसुलिन'],
  'MED-03': ['epinephrine', 'adrenaline', 'एपिनेफ्रिन', 'एड्रेनालिन'],
  'MED-04': ['heparin', 'हेपरिन'],
  'MED-05': ['meropenem', 'मेरोपेनम'],
  'MED-06': ['oxytocin', 'ऑक्सीटोसिन'],
  'MED-07': ['morphine', 'मॉर्फिन'],
  'MED-08': ['remdesivir', 'रेमडेसिविर'],
  'MED-09': ['amoxicillin', 'clavulanate', 'augmentin', 'एमोक्सिसिलिन'],
  'MED-10': ['vancomycin', 'वैंकोमाइसिन'],
  'MED-11': ['enoxaparin', 'clexane', 'एनोक्सापारिन'],
  'MED-12': ['albumin', 'एल्ब्यूमिन'],
  'MED-13': ['alteplase', 'thrombolytic', 'अल्टेप्लेस'],
  'MED-14': ['paracetamol', 'acetaminophen', 'pcm', 'पैरासिटामोल', 'बुखार'],
  'MED-15': ['salbutamol', 'asthalin', 'nebuliser', 'साल्बुटामोल'],
  'MED-16': ['dexamethasone', 'डेक्सामेथासोन'],
  'MED-17': ['azithromycin', 'एज़िथ्रोमाइसिन'],
  'MED-18': ['atropine', 'एट्रोपिन'],
  'MED-19': ['metformin', 'मेटफॉर्मिन'],
  'MED-20': ['ors', 'rehydration', 'ओआरएस'],
};

const FACILITY_ALIASES: Record<string, string[]> = {
  'FAC-A': ['delhi', 'fac-a', 'facility a', 'दिल्ली', 'एम्स'],
  'FAC-B': ['mumbai', 'fac-b', 'facility b', 'मुंबई'],
  'FAC-C': ['bengaluru', 'bangalore', 'fac-c', 'facility c', 'बेंगलुरु'],
  'FAC-D': ['patna', 'fac-d', 'पटना'],
  'FAC-E': ['vellore', 'cmc', 'fac-e', 'वेल्लोर'],
  'FAC-F': ['chandigarh', 'pgi', 'fac-f', 'चंडीगढ़'],
  'FAC-G': ['kolkata', 'fac-g', 'कोलकाता'],
  'FAC-H': ['jaipur', 'sms', 'fac-h', 'जयपुर'],
  'FAC-I': ['hyderabad', 'nims', 'fac-i', 'हैदराबाद'],
  'FAC-J': ['lucknow', 'sgpgi', 'fac-j', 'लखनऊ'],
  'FAC-K': ['chennai', 'fac-k', 'चेन्नई'],
  'FAC-L': ['guwahati', 'assam', 'fac-l', 'गुवाहाटी'],
  'FAC-M': ['gadchiroli', 'phc', 'fac-m', 'गढ़चिरौली', 'पीएचसी', 'hospital'],
  'FAC-N': ['bastar', 'chc', 'fac-n', 'बस्तर', 'सीएचसी'],
};

function normalizeTranscriptNumbers(text: string): string {
  return text.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
}

function detectLanguage(raw: string): VoiceCommandParseResult['detectedLanguage'] {
  if (/[\u0900-\u097F]/.test(raw)) return 'Hindi (Devanagari)';
  if (/\b(mein|ke|ki|hai|hain|hui|hua|huye|batao|karo|mil|gaya|khatam|aaya|bhejo|kitni|kitna)\b/i.test(raw)) {
    return 'Hinglish';
  }
  return 'English';
}

export function parsePhcVoiceCommand(
  rawTranscript: string,
  facilities: Facility[],
  medicines: Medicine[],
  defaultFacilityId = 'FAC-M',
  clientTxId?: string
): VoiceCommandParseResult {
  const cleaned = normalizeTranscriptNumbers(rawTranscript).trim();
  const lower = cleaned.toLowerCase();
  const detectedLanguage = detectLanguage(cleaned);

  // Detect action intent
  let action: VoiceCommandParseResult['action'] = 'UNKNOWN';
  if (/(receive|received|aaya|aayi|aaye|mila|mili|mile|mil gaya|hui hain|prapt|प्राप्त|मिला|मिली|मिले|आया|आए|आई)/i.test(lower)) {
    action = 'RECEIVE';
  } else if (/(issue|issued|dispense|given|used|kharch|diya|diye|nikala|nikale|वितरित|दिया|दिए|दी|निकाला|निकाले|खर्च)/i.test(lower)) {
    action = 'ISSUE';
  } else if (/(quarantine|kharab|damaged|hold|expired|recall|खराब|ख़राब|रोक)/i.test(lower)) {
    action = 'QUARANTINE';
  } else if (/(check|stock|khatam|kitna|kitni|status|batao|balance|remaining|जांच|स्टॉक|खत्म|बचा|बचे|कितना|कितनी)/i.test(lower)) {
    action = 'STOCK_CHECK';
  }

  // Detect medicine
  let matchedMed: Medicine | null = null;
  for (const med of medicines) {
    if (lower.includes(med.id.toLowerCase()) || lower.includes(med.name.toLowerCase())) {
      matchedMed = med;
      break;
    }
    const aliases = MEDICINE_ALIASES[med.id] ?? [];
    if (aliases.some((al) => lower.includes(al))) {
      matchedMed = med;
      break;
    }
  }

  // Detect facility (fallback to selected rural PHC if generic "hospital" mentioned)
  let matchedFac: Facility | null = null;
  for (const fac of facilities) {
    if (
      lower.includes(fac.id.toLowerCase()) ||
      lower.includes(fac.code.toLowerCase()) ||
      lower.includes(fac.city.toLowerCase())
    ) {
      matchedFac = fac;
      break;
    }
    const aliases = FACILITY_ALIASES[fac.id] ?? [];
    if (aliases.some((al) => al !== 'hospital' && lower.includes(al))) {
      matchedFac = fac;
      break;
    }
  }
  if (!matchedFac) {
    matchedFac = facilities.find((f) => f.id === defaultFacilityId) ?? facilities[0] ?? null;
  }

  // Extract quantity (reject negative numbers explicitly, then parse digits or Hindi/English words)
  let quantity: number | null = null;
  let hasNegativeQuantity = false;
  if (/(?:^|\s)(-\d{1,5})\b/.test(cleaned)) {
    hasNegativeQuantity = true;
  } else {
    const numMatch = cleaned.match(/\b(\d{1,5})\b/);
    if (numMatch) {
      quantity = Number(numMatch[1]);
    } else {
      for (const [w, val] of Object.entries(WORD_NUMBERS)) {
        if (new RegExp(`\\b${w}\\b`, 'i').test(lower)) {
          quantity = val;
          break;
        }
      }
    }
  }

  const warnings: string[] = [];
  if (hasNegativeQuantity) {
    warnings.push('Negative quantities are invalid; specify a positive unit count.');
  }
  if (action === 'UNKNOWN') {
    warnings.push('Could not identify inventory action (Receive / Issue / Stock Check / Quarantine).');
  }
  if (!matchedMed) {
    warnings.push('Could not match an exact essential medicine in SQLite formulary.');
  }
  if ((action === 'RECEIVE' || action === 'ISSUE') && (quantity === null || quantity <= 0)) {
    warnings.push('Valid positive quantity required before confirming stock mutation.');
  }

  const confidence =
    (action !== 'UNKNOWN' ? 35 : 0) +
    (matchedMed ? 40 : 0) +
    (matchedFac ? 10 : 0) +
    (quantity !== null || action === 'STOCK_CHECK' || action === 'QUARANTINE' ? 15 : 0);

  const txId =
    clientTxId?.trim() ||
    `PHC-VTX-${crypto.createHash('sha1').update(`${cleaned}|${matchedFac?.id ?? ''}`).digest('hex').slice(0, 10).toUpperCase()}`;

  const confirmationSummary =
    matchedMed && matchedFac
      ? action === 'RECEIVE'
        ? `CONFIRM: Credit +${quantity ?? 0} ${matchedMed.unit} of ${matchedMed.name} into ${matchedFac.code} (${matchedFac.name}) ledger.`
        : action === 'ISSUE'
          ? `CONFIRM: Deduct -${quantity ?? 0} ${matchedMed.unit} of ${matchedMed.name} (FEFO batch) from ${matchedFac.code}.`
          : action === 'QUARANTINE'
            ? `CONFIRM: Place latest batch of ${matchedMed.name} at ${matchedFac.code} on Quality Hold.`
            : `Stock lookup for ${matchedMed.name} at ${matchedFac.code} (no stock mutation).`
      : 'Incomplete command — edit transcript or fill medicine/quantity before confirming.';

  return {
    clientTxId: txId,
    rawTranscript: cleaned,
    detectedLanguage,
    action,
    facilityId: matchedFac?.id ?? null,
    facilityName: matchedFac?.name ?? null,
    medicineId: matchedMed?.id ?? null,
    medicineName: matchedMed?.name ?? null,
    quantity,
    unit: matchedMed?.unit ?? null,
    confidencePct: Math.min(99, confidence),
    requiresConfirmation: action === 'RECEIVE' || action === 'ISSUE' || action === 'QUARANTINE',
    warnings,
    confirmationSummary,
  };
}

export function commitVoiceTransaction(
  db: DatabaseSync,
  input: {
    clientTxId: string;
    facilityId: string;
    medicineId: string;
    action: 'RECEIVE' | 'ISSUE' | 'STOCK_CHECK' | 'QUARANTINE';
    quantity: number;
    rawTranscript: string;
    language: string;
    actor: string;
  }
): { ok: boolean; duplicateBlocked?: boolean; message: string; tx?: PhcVoiceTransactionRecord } {
  const { clientTxId, facilityId, medicineId, action, quantity, rawTranscript, language, actor } = input;
  if (!clientTxId || !facilityId || !medicineId) {
    return { ok: false, message: 'Missing clientTxId, facilityId, or medicineId.' };
  }

  // Idempotency protection against offline queue duplicate replays
  const existing = db
    .prepare(`SELECT * FROM phc_voice_transactions WHERE client_tx_id = ?`)
    .get(clientTxId) as any;
  if (existing) {
    return {
      ok: true,
      duplicateBlocked: true,
      message: `Idempotent Sync Guard: Transaction ${clientTxId} was already synced at ${existing.synced_at}. Duplicate avoided.`,
      tx: {
        clientTxId: existing.client_tx_id,
        facilityId: existing.facility_id,
        medicineId: existing.medicine_id,
        action: existing.action,
        quantity: existing.quantity,
        unit: existing.unit,
        rawTranscript: existing.raw_transcript,
        language: existing.language,
        actor: existing.actor,
        syncedAt: existing.synced_at,
      },
    };
  }

  const med: any = db.prepare(`SELECT * FROM medicines WHERE id = ?`).get(medicineId);
  const fac: any = db.prepare(`SELECT * FROM facilities WHERE id = ?`).get(facilityId);
  if (!med || !fac) {
    return { ok: false, message: 'Facility or medicine not found in SQLite database.' };
  }

  const cleanQty = Math.max(0, Math.round(quantity));
  const nowIso = new Date().toISOString();

  if (action === 'RECEIVE') {
    if (cleanQty <= 0) return { ok: false, message: 'Positive quantity required for RECEIVE.' };
    const existingBatch: any = db
      .prepare(
        `SELECT * FROM inventory_batches
         WHERE facility_id = ? AND medicine_id = ? AND quality_status = 'Verified QA' AND storage_verified = 1 AND is_recalled = 0
         ORDER BY expiry_date DESC LIMIT 1`
      )
      .get(facilityId, medicineId);

    if (existingBatch) {
      db.prepare(`UPDATE inventory_batches SET quantity = quantity + ? WHERE id = ?`).run(
        cleanQty,
        existingBatch.id
      );
    } else {
      const newBatchId = `BAT-PHC-${Date.now().toString().slice(-6)}`;
      const batchNo = `PHC-${med.code.slice(5, 8)}-${Date.now().toString().slice(-4)}`;
      db.prepare(`
        INSERT INTO inventory_batches (
          id, facility_id, medicine_id, batch_number, manufacturer,
          strength, dosage_form, pack_unit, manufactured_date, expiry_date,
          quantity, storage_condition, storage_verified, is_recalled, quality_status,
          temperature_history_json, transfer_history_json, verification_history_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, 'Verified QA', '[]', '[]', '[]')
      `).run(
        newBatchId,
        facilityId,
        medicineId,
        batchNo,
        'PHC Local Receipt (Voice Verified)',
        med.strength,
        med.dosage_form,
        med.unit,
        addDaysIso(SIM_CURRENT_DATE, -20),
        addDaysIso(SIM_CURRENT_DATE, 180),
        cleanQty,
        med.storage_requirement
      );
    }
  } else if (action === 'ISSUE') {
    if (cleanQty <= 0) return { ok: false, message: 'Positive quantity required for ISSUE.' };
    const batches = db
      .prepare(
        `SELECT * FROM inventory_batches
         WHERE facility_id = ? AND medicine_id = ? AND quantity > 0 AND quality_status = 'Verified QA' AND storage_verified = 1 AND is_recalled = 0
         ORDER BY expiry_date ASC`
      )
      .all(facilityId, medicineId) as any[];
    const totalAvail = batches.reduce((s, b) => s + Number(b.quantity), 0);
    if (totalAvail < cleanQty) {
      return {
        ok: false,
        message: `Insufficient verified stock at ${fac.code}: requested ${cleanQty} ${med.unit}, only ${totalAvail} available.`,
      };
    }
    let rem = cleanQty;
    for (const b of batches) {
      if (rem <= 0) break;
      const take = Math.min(Number(b.quantity), rem);
      db.prepare(`UPDATE inventory_batches SET quantity = quantity - ? WHERE id = ?`).run(take, b.id);
      rem -= take;
    }
  } else if (action === 'QUARANTINE') {
    const target: any = db
      .prepare(
        `SELECT id, batch_number FROM inventory_batches WHERE facility_id = ? AND medicine_id = ? AND quantity > 0 ORDER BY expiry_date ASC LIMIT 1`
      )
      .get(facilityId, medicineId);
    if (!target) {
      return { ok: false, message: `No active batch of ${med.name} at ${fac.code} to quarantine.` };
    }
    db.prepare(`UPDATE inventory_batches SET quality_status = 'Quality Hold', storage_verified = 0 WHERE id = ?`).run(
      target.id
    );
  }

  db.prepare(`
    INSERT INTO phc_voice_transactions (
      client_tx_id, facility_id, medicine_id, action, quantity, unit, raw_transcript, language, actor, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(clientTxId, facilityId, medicineId, action, cleanQty, med.unit, rawTranscript, language, actor, nowIso);

  db.prepare(`INSERT INTO audit_logs (action, actor, details, created_at) VALUES (?, ?, ?, ?)`).run(
    `PHC_VOICE_${action}`,
    actor,
    `Synced PHC voice log [${clientTxId}] (${language}): ${action} ${cleanQty} ${med.unit} of ${med.name} at ${fac.code}. Transcript: "${rawTranscript}"`,
    nowIso
  );

  return {
    ok: true,
    message: `PHC transaction committed (${action} ${cleanQty} ${med.unit} of ${med.name} at ${fac.code}).`,
    tx: {
      clientTxId,
      facilityId,
      medicineId,
      action,
      quantity: cleanQty,
      unit: med.unit,
      rawTranscript,
      language,
      actor,
      syncedAt: nowIso,
    },
  };
}

export function listVoiceTransactions(db: DatabaseSync): PhcVoiceTransactionRecord[] {
  return (db
    .prepare(`SELECT * FROM phc_voice_transactions ORDER BY synced_at DESC LIMIT 30`)
    .all() as any[]).map((r) => ({
    clientTxId: r.client_tx_id,
    facilityId: r.facility_id,
    medicineId: r.medicine_id,
    action: r.action,
    quantity: r.quantity,
    unit: r.unit,
    rawTranscript: r.raw_transcript,
    language: r.language,
    actor: r.actor,
    syncedAt: r.synced_at,
  }));
}

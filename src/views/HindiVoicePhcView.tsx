import { useEffect, useState } from 'react';
import { CheckCircle2, CloudOff, Mic, RefreshCw, Send, Wifi, WifiOff } from 'lucide-react';
import type {
  NetworkOverview,
  PhcVoiceTransactionRecord,
  VoiceCommandParseResult,
} from '../../shared/types';
import { commitVoicePhcApi, fetchVoiceHistoryApi, parseVoicePhcApi } from '../api';

interface HindiVoicePhcViewProps {
  overview: NetworkOverview;
  onOverviewUpdated: (overview: NetworkOverview) => void;
  onAuthRequired: (reason: string) => void;
  busy: boolean;
}

interface OfflineQueuedVoiceTx {
  clientTxId: string;
  facilityId: string;
  medicineId: string;
  action: 'RECEIVE' | 'ISSUE' | 'STOCK_CHECK' | 'QUARANTINE';
  quantity: number;
  rawTranscript: string;
  language: string;
  summary: string;
  queuedAt: string;
}

const SAMPLE_VOICE_COMMANDS = [
  'Hospital mein Paracetamol ki 20 strips receive hui hain',
  'Gadchiroli PHC mein Ceftriaxone ke 10 vials issue hue',
  'अस्पताल में इंसुलिन के 15 पेन आए हैं',
  'Receive 30 strips Paracetamol at FAC-M',
  'Stock check Oxygen Cylinders FAC-A',
];

export function HindiVoicePhcView({
  overview,
  onOverviewUpdated,
  onAuthRequired,
  busy,
}: HindiVoicePhcViewProps) {
  const [transcript, setTranscript] = useState(SAMPLE_VOICE_COMMANDS[0]);
  const [defaultFacilityId, setDefaultFacilityId] = useState('FAC-M');
  const [speechLang, setSpeechLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [listening, setListening] = useState(false);
  const [speechSupported] = useState<boolean>(
    typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
  );
  const [parsed, setParsed] = useState<VoiceCommandParseResult | null>(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedVoiceTx[]>([]);
  const [history, setHistory] = useState<PhcVoiceTransactionRecord[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const loadHistory = async () => {
    setHistoryError(null);
    try {
      const res = await fetchVoiceHistoryApi();
      setHistory(res.transactions);
    } catch (err: any) {
      setHistoryError(err?.message || 'Unable to load synced PHC voice transaction ledger.');
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleStartSpeech = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusMsg(
        'Browser microphone speech capture unavailable here — edit or select any Hindi/Hinglish/English phrase below.'
      );
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = speechLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (event: any) => {
        const text = event.results?.[0]?.[0]?.transcript || '';
        if (text) {
          setTranscript(text);
          void handleParse(text);
        }
        setListening(false);
      };
      rec.onerror = () => {
        setListening(false);
        setStatusMsg('Microphone permission declined or unavailable — please type or tap a sample command.');
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleParse = async (textOverride?: string) => {
    const input = textOverride ?? transcript;
    if (!input.trim()) {
      setStatusMsg('Enter or select a Hindi, Hinglish, or English phrase before parsing.');
      return;
    }
    setStatusMsg(null);
    setParsing(true);
    try {
      const clientTxId = `PHC-TX-${Date.now().toString(36).toUpperCase()}`;
      const res = await parseVoicePhcApi({
        transcript: input,
        defaultFacilityId,
        clientTxId,
      });
      setParsed(res.parsed);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Unable to parse voice command.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmAndCommit = async () => {
    if (!parsed || !parsed.facilityId || !parsed.medicineId || parsed.action === 'UNKNOWN') return;
    if ((parsed.action === 'RECEIVE' || parsed.action === 'ISSUE') && (!parsed.quantity || parsed.quantity <= 0)) {
      setStatusMsg('Valid positive quantity required before committing or queueing a stock change.');
      return;
    }
    const txPayload = {
      clientTxId: parsed.clientTxId,
      facilityId: parsed.facilityId,
      medicineId: parsed.medicineId,
      action: parsed.action,
      quantity: parsed.quantity ?? 0,
      rawTranscript: parsed.rawTranscript,
      language: parsed.detectedLanguage,
    };

    if (offlineMode) {
      setOfflineQueue((prev) => {
        if (prev.some((x) => x.clientTxId === txPayload.clientTxId)) return prev;
        return [
          ...prev,
          {
            ...txPayload,
            summary: parsed.confirmationSummary,
            queuedAt: new Date().toLocaleTimeString(),
          },
        ];
      });
      setStatusMsg(
        `Queued offline [${txPayload.clientTxId}]. Switch Online to auto-sync idempotently to SQLite.`
      );
      setParsed(null);
      return;
    }

    setSyncing(true);
    try {
      const res = await commitVoicePhcApi(txPayload);
      onOverviewUpdated(res.overview);
      setStatusMsg(res.message);
      setParsed(null);
      await loadHistory();
    } catch (err: any) {
      if (err?.status === 401 || err?.status === 403) {
        onAuthRequired('Sign in as QA_OFFICER or ADMIN to commit PHC voice stock updates.');
      }
      setStatusMsg(err?.message || 'Failed to commit voice transaction.');
    } finally {
      setSyncing(false);
    }
  };

  const syncOfflineQueue = async (queueToSync: OfflineQueuedVoiceTx[]) => {
    if (queueToSync.length === 0) return;
    setSyncing(true);
    const remaining: OfflineQueuedVoiceTx[] = [];
    let syncedCount = 0;
    for (const item of queueToSync) {
      try {
        const res = await commitVoicePhcApi({
          clientTxId: item.clientTxId,
          facilityId: item.facilityId,
          medicineId: item.medicineId,
          action: item.action,
          quantity: item.quantity,
          rawTranscript: item.rawTranscript,
          language: item.language,
        });
        onOverviewUpdated(res.overview);
        syncedCount++;
      } catch (err: any) {
        remaining.push(item);
        if (err?.status === 401 || err?.status === 403) {
          onAuthRequired('Sign in as QA_OFFICER or ADMIN to sync queued offline PHC transactions.');
          break;
        }
      }
    }
    setOfflineQueue(remaining);
    setSyncing(false);
    if (syncedCount > 0) {
      setStatusMsg(`Auto-synced ${syncedCount} queued offline PHC transaction(s) with idempotency protection.`);
      await loadHistory();
    }
  };

  const toggleConnectivity = () => {
    const nextOffline = !offlineMode;
    setOfflineMode(nextOffline);
    if (!nextOffline && offlineQueue.length > 0) {
      void syncOfflineQueue(offlineQueue);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <p className="text-xs font-medium text-cyan-400">
            Module G · Bilingual Devanagari / Hinglish / English · Offline Queue &amp; Idempotent Sync
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
            Hindi Voice &amp; Offline PHC Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Rural PHC/CHC staff can speak or type stock updates in Hindi, Hinglish, or English, verify the mandatory confirmation card, and sync safely even over intermittent connectivity.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleConnectivity}
          className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
            offlineMode
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
              : 'border-teal-500/45 bg-teal-500/15 text-teal-300'
          }`}
        >
          {offlineMode ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
          {offlineMode
            ? `Simulated Offline Mode (${offlineQueue.length} Queued)`
            : 'PHC Connectivity: Online'}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Voice / Text Capture & Mandatory Confirmation */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-slate-100">
                1. Capture or Edit Bilingual PHC Command
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={defaultFacilityId}
                  onChange={(e) => setDefaultFacilityId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#060D1A] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {overview.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      Default: {f.code} ({f.tier})
                    </option>
                  ))}
                </select>
                <select
                  value={speechLang}
                  onChange={(e) => setSpeechLang(e.target.value as 'hi-IN' | 'en-IN')}
                  className="rounded-lg border border-slate-700 bg-[#060D1A] px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value="hi-IN">Speech: hi-IN (Hindi)</option>
                  <option value="en-IN">Speech: en-IN (English)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_VOICE_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => {
                    setTranscript(cmd);
                    void handleParse(cmd);
                  }}
                  className="rounded-md border border-slate-700 bg-[#071020] px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 text-left"
                >
                  {cmd}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <textarea
                rows={3}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Speak or type Hindi / Hinglish / English inventory command..."
                className="w-full rounded-lg border border-slate-700 bg-[#060D1A] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleStartSpeech}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                    listening
                      ? 'border-red-500/60 bg-red-500/15 text-red-300'
                      : 'border-slate-700 bg-[#071020] text-slate-200 hover:border-cyan-500/50'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  {listening
                    ? 'Listening...'
                    : speechSupported
                      ? `Speak (${speechLang})`
                      : 'Microphone Unavailable (Edit Text)'}
                </button>
                <button
                  type="button"
                  disabled={parsing || syncing}
                  onClick={() => void handleParse()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  {parsing ? 'Parsing...' : 'Parse Structured Intent'}
                </button>
              </div>
            </div>
          </div>

          {/* Mandatory Confirmation Preview Card */}
          {parsed && (
            <div className="rounded-xl border border-cyan-500/45 bg-[#09182D]/95 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <span className="font-semibold text-cyan-300">
                  2. Mandatory Operator Confirmation Preview (No Silent Stock Mutation)
                </span>
                <span className="font-mono text-[11px] text-slate-300">
                  {parsed.detectedLanguage} · {parsed.confidencePct}% parse confidence
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <div className="text-slate-400">Action</div>
                  <div className="mt-0.5 font-mono font-bold text-cyan-300">{parsed.action}</div>
                </div>
                <div>
                  <div className="text-slate-400">Facility</div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {parsed.facilityName ?? 'Unmatched'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Medicine</div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {parsed.medicineName ?? 'Unmatched'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Quantity</div>
                  <div className="mt-0.5 font-mono font-bold text-teal-300 tabular-nums">
                    {parsed.quantity ?? 0} {parsed.unit ?? ''}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-2.5 text-slate-200">
                {parsed.confirmationSummary}
              </div>

              {parsed.warnings.length > 0 && (
                <div className="text-amber-300 text-[11px]">
                  {parsed.warnings.join(' ')}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="font-mono text-[11px] text-slate-500">
                  Idempotency Key: {parsed.clientTxId}
                </span>
                <button
                  type="button"
                  disabled={
                    busy ||
                    syncing ||
                    !parsed.facilityId ||
                    !parsed.medicineId ||
                    parsed.action === 'UNKNOWN' ||
                    ((parsed.action === 'RECEIVE' || parsed.action === 'ISSUE') &&
                      (!parsed.quantity || parsed.quantity <= 0))
                  }
                  onClick={() => void handleConfirmAndCommit()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-40 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {offlineMode ? 'Queue Offline Transaction' : 'Confirm & Commit to SQLite'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Offline Queue & Synced Transaction Ledger */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <CloudOff className="h-4 w-4" />
                Offline Local Queue ({offlineQueue.length})
              </div>
              {offlineQueue.length > 0 && !offlineMode && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void syncOfflineQueue(offlineQueue)}
                  className="inline-flex items-center gap-1 rounded bg-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950"
                >
                  <RefreshCw className="h-3 w-3" />
                  Sync Now
                </button>
              )}
            </div>
            {offlineQueue.length === 0 ? (
              <p className="text-xs text-slate-400">
                No offline commands queued. Toggle &ldquo;Simulated Offline Mode&rdquo; to test queueing &amp; idempotent replay protection.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {offlineQueue.map((q) => (
                  <div
                    key={q.clientTxId}
                    className="rounded-lg border border-amber-500/35 bg-[#071020] p-2.5"
                  >
                    <div className="flex justify-between font-mono text-[11px] text-amber-300">
                      <span>{q.clientTxId}</span>
                      <span>Queued {q.queuedAt}</span>
                    </div>
                    <div className="mt-1 text-slate-200">{q.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-100">
                Synced PHC Voice Ledger ({history.length})
              </div>
              {historyError && (
                <button
                  type="button"
                  onClick={() => void loadHistory()}
                  className="rounded border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-200 hover:bg-red-500/20"
                >
                  Retry
                </button>
              )}
            </div>
            {historyError && (
              <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-300">
                {historyError}
              </div>
            )}
            {history.length === 0 ? (
              <p className="text-xs text-slate-400">No voice transactions synced yet.</p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
                {history.map((h) => (
                  <div
                    key={h.clientTxId}
                    className="rounded-lg border border-slate-800 bg-[#071020] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-teal-300">
                        {h.action} · {h.quantity} {h.unit}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">{h.clientTxId}</span>
                    </div>
                    <div className="text-slate-300">&ldquo;{h.rawTranscript}&rdquo;</div>
                    <div className="text-[11px] text-slate-400">
                      {h.facilityId} · {h.language} · {h.actor}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

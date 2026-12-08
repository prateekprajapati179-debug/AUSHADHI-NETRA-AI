import { useMemo, useState } from 'react';
import { Check, Copy, QrCode } from 'lucide-react';

interface BatchQrCodeProps {
  qrPayload: string;
  qrDisclaimer: string;
  batchNumber: string;
}

/**
 * Generates a deterministic 21x21 Version-1 style inline SVG QR pattern
 * from the batch qrPayload for visual batch verification in demo mode.
 */
function buildDeterministicMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (top: number, left: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const rr = top + r;
        const cc = left + c;
        reserved[rr][cc] = true;
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rr][cc] = isBorder || isCenter;
      }
    }
    // 1-cell quiet separator around finder pattern
    for (let r = top - 1; r <= top + 7; r++) {
      for (let c = left - 1; c <= left + 7; c++) {
        if (r >= 0 && r < size && c >= 0 && c < size && !reserved[r][c]) {
          reserved[r][c] = true;
          grid[r][c] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing strips
  for (let i = 8; i <= 12; i++) {
    reserved[6][i] = true;
    grid[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic PRNG seeded by FNV-1a over payload
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  let state = hash || 0x9e3779b9;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      grid[r][c] = (state >>> 0) % 2 === 1;
    }
  }

  return grid;
}

export function BatchQrCode({ qrPayload, qrDisclaimer, batchNumber }: BatchQrCodeProps) {
  const [copied, setCopied] = useState(false);
  const matrix = useMemo(() => buildDeterministicMatrix(qrPayload), [qrPayload]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-[#060D1A] p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
      <div
        className="shrink-0 rounded-md bg-white p-2 border border-slate-300"
        aria-label={`Simulated QR verification code for batch ${batchNumber}`}
      >
        <svg
          width="88"
          height="88"
          viewBox="0 0 21 21"
          shapeRendering="crispEdges"
          role="img"
        >
          <rect width="21" height="21" fill="#ffffff" />
          {matrix.map((row, r) =>
            row.map((on, c) =>
              on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#060D1A" /> : null
            )
          )}
        </svg>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
            <QrCode className="h-3.5 w-3.5 shrink-0" />
            Simulated Digital Batch QR (Demo Only)
          </span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3 w-3 text-teal-400" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied Payload' : 'Copy QR Payload'}
          </button>
        </div>

        <div className="rounded border border-slate-800/80 bg-[#071020] px-2.5 py-1.5 font-mono text-[11px] text-slate-300 break-all">
          {qrPayload}
        </div>
        <div className="text-[11px] text-slate-400">{qrDisclaimer}</div>
      </div>
    </div>
  );
}

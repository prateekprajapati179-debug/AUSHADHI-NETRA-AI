import { useMemo, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import type {
  Facility,
  RescueMissionPlan,
  StockoutPrediction,
  TransportRoute,
} from '../../shared/types';

interface RescueNetworkGraphProps {
  facilities: Facility[];
  predictions: StockoutPrediction[];
  routes: TransportRoute[];
  activePlan: RescueMissionPlan;
}

export function RescueNetworkGraph({
  facilities,
  predictions,
  routes,
  activePlan,
}: RescueNetworkGraphProps) {
  const [availabilityMode, setAvailabilityMode] = useState<'post' | 'pre'>('post');
  const [animateRoutes, setAnimateRoutes] = useState<boolean>(true);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('FAC-A');

  const projectPoint = (lat: number, lng: number) => {
    const minLat = 10.5;
    const maxLat = 31.5;
    const minLng = 71.0;
    const maxLng = 91.5;
    const x = 55 + ((lng - minLng) / (maxLng - minLng)) * 610;
    const y = 345 - ((lat - minLat) / (maxLat - minLat)) * 295;
    return { x, y };
  };

  const facMap = useMemo(() => new Map(facilities.map((f) => [f.id, f])), [facilities]);

  const nodeTelemetry = useMemo(() => {
    return facilities.map((fac) => {
      const fPreds = predictions.filter((p) => p.facilityId === fac.id);
      const baseStock = fPreds.reduce((a, b) => a + b.currentStock, 0);
      const preCrit = fPreds.filter((p) => p.riskCategory === 'Critical').length;
      const incoming = activePlan.transfers
        .filter((t) => t.destinationFacilityId === fac.id)
        .reduce((a, b) => a + b.quantity, 0);
      const outgoing = activePlan.transfers
        .filter((t) => t.sourceFacilityId === fac.id)
        .reduce((a, b) => a + b.quantity, 0);
      const rescuedMeds = new Set(
        activePlan.transfers
          .filter((t) => t.destinationFacilityId === fac.id)
          .map((t) => t.medicineId)
      );
      const postCrit = fPreds.filter(
        (p) => p.riskCategory === 'Critical' && !rescuedMeds.has(p.medicineId)
      ).length;

      return {
        fac,
        baseStock,
        postStock: baseStock + incoming - outgoing,
        incoming,
        outgoing,
        preCrit,
        postCrit,
      };
    });
  }, [facilities, predictions, activePlan]);

  const selectedNode =
    nodeTelemetry.find((n) => n.fac.id === selectedFacilityId) ?? nodeTelemetry[0];

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#081224] overflow-hidden">
      {/* Graph Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#070F1E] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-300">
          <span className="font-semibold text-slate-100">
            Interactive Inter-Hospital Rescue Simulation
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="text-cyan-300">{activePlan.label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#060D1A] p-0.5">
            <button
              type="button"
              onClick={() => setAvailabilityMode('pre')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                availabilityMode === 'pre'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pre-Rescue State
            </button>
            <button
              type="button"
              onClick={() => setAvailabilityMode('post')}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                availabilityMode === 'post'
                  ? 'bg-teal-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Post-Rescue Availability
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAnimateRoutes((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
          >
            {animateRoutes ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {animateRoutes ? 'Pause Flow' : 'Animate Flow'}
          </button>
        </div>
      </div>

      {/* SVG Network Canvas */}
      <div className="bg-[#060D1A] p-3">
        <svg viewBox="0 0 720 385" className="h-[370px] w-full">
          <defs>
            <marker
              id="rescue-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 7 3.5, 0 7" fill="#22D3EE" />
            </marker>
          </defs>

          {/* Background Coordinate Grid */}
          <g stroke="#0F213B" strokeWidth="1" opacity="0.6">
            <line x1="60" y1="80" x2="660" y2="80" />
            <line x1="60" y1="160" x2="660" y2="160" />
            <line x1="60" y1="240" x2="660" y2="240" />
            <line x1="60" y1="320" x2="660" y2="320" />
            <line x1="160" y1="40" x2="160" y2="355" />
            <line x1="310" y1="40" x2="310" y2="355" />
            <line x1="460" y1="40" x2="460" y2="355" />
            <line x1="610" y1="40" x2="610" y2="355" />
          </g>

          {/* Disrupted Corridors */}
          {routes
            .filter((r) => r.isDisrupted)
            .slice(0, 10)
            .map((r) => {
              const from = facMap.get(r.fromFacilityId);
              const to = facMap.get(r.toFacilityId);
              if (!from || !to) return null;
              const p1 = projectPoint(from.lat, from.lng);
              const p2 = projectPoint(to.lat, to.lng);
              return (
                <line
                  key={r.id}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#EF4444"
                  strokeWidth="1.25"
                  strokeDasharray="3 6"
                  opacity="0.45"
                />
              );
            })}

          {/* Proposed Animated Rescue Transfer Routes */}
          {activePlan.transfers.map((tr, idx) => {
            const from = facMap.get(tr.sourceFacilityId);
            const to = facMap.get(tr.destinationFacilityId);
            if (!from || !to) return null;
            const p1 = projectPoint(from.lat, from.lng);
            const p2 = projectPoint(to.lat, to.lng);
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            const curveOffset = idx % 2 === 0 ? -24 : 24;
            const cx = mx + curveOffset * 0.4;
            const cy = my + curveOffset;
            const pathD = `M ${p1.x} ${p1.y} Q ${cx} ${cy} ${p2.x} ${p2.y}`;
            const isExpiry = tr.expiryWasteRescuedUnits > 0;
            const strokeColor = isExpiry ? '#14B8A6' : '#22D3EE';

            return (
              <g key={tr.hopId}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.2"
                  strokeDasharray="6 4"
                  opacity="0.82"
                  markerEnd="url(#rescue-arrow)"
                />
                {animateRoutes && (
                  <circle r="3.6" fill="#F8FAFC" opacity="0.92">
                    <animateMotion dur={`${2.4 + (idx % 3) * 0.5}s`} repeatCount="indefinite" path={pathD} />
                  </circle>
                )}
                <text
                  x={cx}
                  y={cy - 4}
                  textAnchor="middle"
                  fill="#E2E8F0"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  +{tr.quantity} ({tr.transitHours}h)
                </text>
              </g>
            );
          })}

          {/* Hospital Nodes */}
          {nodeTelemetry.map((node) => {
            const { x, y } = projectPoint(node.fac.lat, node.fac.lng);
            const critCount = availabilityMode === 'pre' ? node.preCrit : node.postCrit;
            const displayedStock = availabilityMode === 'pre' ? node.baseStock : node.postStock;
            const isSelected = selectedFacilityId === node.fac.id;

            let fill = '#0F766E';
            let ring = '#14B8A6';
            if (critCount > 0) {
              fill = '#991B1B';
              ring = '#EF4444';
            } else if (node.outgoing > 0) {
              fill = '#155E75';
              ring = '#22D3EE';
            }

            return (
              <g
                key={node.fac.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.fac.name} (${node.fac.city})`}
                onClick={() => setSelectedFacilityId(node.fac.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedFacilityId(node.fac.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 15 : 11}
                  fill={fill}
                  stroke={isSelected ? '#FFFFFF' : ring}
                  strokeWidth={isSelected ? 2.5 : 1.75}
                />
                <text
                  x={x}
                  y={y + 3}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {node.fac.code.replace('FAC-', '')}
                </text>
                <text
                  x={x}
                  y={y + 23}
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {node.fac.city}
                </text>
                <text
                  x={x}
                  y={y + 34}
                  textAnchor="middle"
                  fill={
                    availabilityMode === 'post' && node.incoming > 0
                      ? '#2DD4BF'
                      : availabilityMode === 'post' && node.outgoing > 0
                        ? '#38BDF8'
                        : '#94A3B8'
                  }
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  {displayedStock}u
                  {availabilityMode === 'post' && node.incoming > 0 ? ` (+${node.incoming})` : ''}
                  {availabilityMode === 'post' && node.outgoing > 0 ? ` (-${node.outgoing})` : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Hospital Availability Strip + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 bg-[#070F1E] px-4 py-3 text-xs">
        {selectedNode && (
          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span className="font-mono font-semibold text-cyan-300">{selectedNode.fac.code}</span>
            <span className="font-semibold text-slate-100">
              {selectedNode.fac.name} ({selectedNode.fac.city})
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono tabular-nums">
              Availability: {selectedNode.baseStock} <ArrowRight className="inline h-3 w-3 text-cyan-400" />{' '}
              <strong className="text-teal-300">{selectedNode.postStock} units</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              Critical Items: {selectedNode.preCrit} &rarr; {selectedNode.postCrit}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
          <span>Red Node: Critical Deficit</span>
          <span>Cyan Flow: Surplus Transfer</span>
          <span>Teal Flow: FEFO Expiry Rescue</span>
        </div>
      </div>
    </div>
  );
}

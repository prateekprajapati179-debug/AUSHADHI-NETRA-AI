import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type { Facility, StockoutPrediction, TransferProposal, TransportRoute } from '../../shared/types';

interface IndiaNetworkMapProps {
  facilities: Facility[];
  predictions: StockoutPrediction[];
  proposals: TransferProposal[];
  routes: TransportRoute[];
  selectedFacilityId?: string | null;
  onSelectFacility?: (facilityId: string) => void;
  heightClass?: string;
  focusDemoOnly?: boolean;
}

export function IndiaNetworkMap({
  facilities,
  predictions,
  proposals,
  routes,
  selectedFacilityId,
  onSelectFacility,
  heightClass = 'h-[380px]',
  focusDemoOnly = false,
}: IndiaNetworkMapProps) {
  const [viewMode, setViewMode] = useState<'map' | 'graph'>('map');
  const [tileError, setTileError] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const visibleFacilities = focusDemoOnly
    ? facilities.filter((f) => ['FAC-A', 'FAC-B', 'FAC-C'].includes(f.id))
    : facilities;

  useEffect(() => {
    if (viewMode !== 'map' || !containerRef.current) return;
    if (mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [22.3, 79.2],
      zoom: 5,
      zoomControl: true,
      attributionControl: true,
    });

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors · Simulated Hospital Nodes',
      maxZoom: 18,
      className: 'osm-dark-tiles',
    });

    tileLayer.on('tileerror', () => {
      setTileError(true);
    });

    tileLayer.addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'map') return;
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const visibleIds = new Set(visibleFacilities.map((f) => f.id));
    const facMap = new Map(facilities.map((f) => [f.id, f]));

    // Disrupted routes
    routes
      .filter((r) => r.isDisrupted && visibleIds.has(r.fromFacilityId) && visibleIds.has(r.toFacilityId))
      .slice(0, 12)
      .forEach((route) => {
        const from = facMap.get(route.fromFacilityId);
        const to = facMap.get(route.toFacilityId);
        if (!from || !to) return;
        const line = L.polyline(
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          {
            color: '#EF4444',
            weight: 1.5,
            opacity: 0.55,
            dashArray: '4 6',
          }
        ).addTo(layerGroup);
        line.bindPopup(
          `<div style="font-size:12px;">
            <strong style="color:#EF4444;">Corridor Disrupted</strong><br/>
            ${from.code} &rarr; ${to.code}<br/>
            Distance: ${route.distanceKm} km · Est. ${route.transitHours} hrs<br/>
            ${route.disruptionReason ?? 'Unavailable'}
          </div>`
        );
      });

    // Active / proposed transfer corridors
    proposals
      .filter((p) => visibleIds.has(p.sourceFacilityId) && visibleIds.has(p.destinationFacilityId))
      .slice(0, 18)
      .forEach((prop) => {
        const from = facMap.get(prop.sourceFacilityId);
        const to = facMap.get(prop.destinationFacilityId);
        if (!from || !to) return;

        const isApproved = prop.status === 'Approved';
        const line = L.polyline(
          [
            [from.lat, from.lng],
            [to.lat, to.lng],
          ],
          {
            color: isApproved ? '#14B8A6' : '#22D3EE',
            weight: isApproved ? 3 : 2,
            opacity: isApproved ? 0.92 : 0.78,
            dashArray: isApproved ? undefined : '6 6',
          }
        ).addTo(layerGroup);

        line.bindPopup(
          `<div style="font-size:12px;line-height:1.45;">
            <strong style="color:#22D3EE;">${prop.id} (${prop.status})</strong><br/>
            <span>${prop.sourceFacilityCode} &rarr; ${prop.destinationFacilityCode}</span><br/>
            <span>${prop.medicineName}: <strong>${prop.transferQuantity} ${prop.unit}</strong></span><br/>
            <span>Distance: ${prop.distanceKm} km · Transit: ${prop.estimatedArrivalLabel}</span>
          </div>`
        );
      });

    // Facility markers
    visibleFacilities.forEach((fac) => {
      const facPreds = predictions.filter((p) => p.facilityId === fac.id);
      const critCount = facPreds.filter((p) => p.riskCategory === 'Critical').length;
      const highCount = facPreds.filter((p) => p.riskCategory === 'High').length;
      const surplusUnits = facPreds
        .filter((p) => p.currentStock > p.safetyStock)
        .reduce((a, b) => a + (b.currentStock - b.safetyStock), 0);

      let markerColor = '#14B8A6';
      let statusText = 'Surplus Hub / Stable';
      if (critCount > 0) {
        markerColor = '#EF4444';
        statusText = `${critCount} Critical Risk`;
      } else if (highCount > 0) {
        markerColor = '#F59E0B';
        statusText = `${highCount} High Risk`;
      }

      const isSelected = selectedFacilityId === fac.id;
      const marker = L.circleMarker([fac.lat, fac.lng], {
        radius: isSelected ? 11 : critCount > 0 ? 9 : 7,
        color: isSelected ? '#FFFFFF' : markerColor,
        weight: isSelected ? 2.5 : 1.5,
        fillColor: markerColor,
        fillOpacity: 0.88,
      }).addTo(layerGroup);

      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45;min-width:195px;">
          <div style="font-weight:700;color:#F8FAFC;margin-bottom:2px;">${fac.name}</div>
          <div style="color:#94A3B8;font-size:11px;margin-bottom:6px;">Simulated Node · ${fac.city}, ${fac.state}</div>
          <div>Status: <strong style="color:${markerColor};">${statusText}</strong></div>
          <div>Beds: ${fac.bedCapacity} (${fac.icuBeds} ICU)</div>
          <div>Transferable Surplus: ${surplusUnits} units</div>
        </div>`
      );

      marker.on('click', () => {
        onSelectFacility?.(fac.id);
      });
    });
  }, [viewMode, facilities, visibleFacilities, predictions, proposals, routes, selectedFacilityId, onSelectFacility]);

  // Helper to project lat/lng onto SVG coordinates for Network Graph fallback
  const projectPoint = (lat: number, lng: number) => {
    const minLat = 10;
    const maxLat = 33;
    const minLng = 70;
    const maxLng = 94;
    const x = 40 + ((lng - minLng) / (maxLng - minLng)) * 520;
    const y = 310 - ((lat - minLat) / (maxLat - minLat)) * 270;
    return { x, y };
  };

  const facMap = new Map(facilities.map((f) => [f.id, f]));

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-800/90 bg-[#081224]">
      {/* Mode Switch Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#070F1E] px-3.5 py-2 text-xs">
        <span className="text-slate-400">
          Simulated Healthcare Infrastructure &amp; Routes {tileError ? '(Tile fallback ready)' : ''}
        </span>
        <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#060D1A] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              viewMode === 'map' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            OpenStreetMap
          </button>
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              viewMode === 'graph' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Network Graph
          </button>
        </div>
      </div>

      {viewMode === 'map' ? (
        <div ref={containerRef} className={`w-full ${heightClass}`} />
      ) : (
        <div className={`w-full ${heightClass} bg-[#060D1A] p-3 flex items-center justify-center`}>
          <svg viewBox="0 0 600 340" className="h-full w-full max-w-[600px]">
            {/* Grid lines */}
            <rect x="0" y="0" width="600" height="340" fill="#060D1A" />
            {proposals.slice(0, 12).map((prop) => {
              const from = facMap.get(prop.sourceFacilityId);
              const to = facMap.get(prop.destinationFacilityId);
              if (!from || !to) return null;
              const p1 = projectPoint(from.lat, from.lng);
              const p2 = projectPoint(to.lat, to.lng);
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              return (
                <g key={prop.id}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={prop.status === 'Approved' ? '#14B8A6' : '#22D3EE'}
                    strokeWidth={prop.status === 'Approved' ? 2.2 : 1.5}
                    strokeDasharray={prop.status === 'Approved' ? undefined : '5 4'}
                    opacity={0.75}
                  />
                  <text
                    x={mx}
                    y={my - 4}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    {prop.distanceKm}km · {prop.estimatedArrivalLabel}
                  </text>
                </g>
              );
            })}

            {visibleFacilities.map((fac) => {
              const { x, y } = projectPoint(fac.lat, fac.lng);
              const preds = predictions.filter((p) => p.facilityId === fac.id);
              const crit = preds.filter((p) => p.riskCategory === 'Critical').length;
              const high = preds.filter((p) => p.riskCategory === 'High').length;
              const color = crit > 0 ? '#EF4444' : high > 0 ? '#F59E0B' : '#14B8A6';
              const isSelected = selectedFacilityId === fac.id;
              return (
                <g
                  key={fac.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${fac.name} (${fac.city})`}
                  onClick={() => onSelectFacility?.(fac.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectFacility?.(fac.id);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 10 : 7}
                    fill={color}
                    stroke={isSelected ? '#FFFFFF' : '#060D1A'}
                    strokeWidth={2}
                  />
                  <text
                    x={x}
                    y={y + 16}
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="9"
                    fontWeight="600"
                  >
                    {fac.city}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#070F1E]/95 px-4 py-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" /> Critical Hospital
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" /> High Risk
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-teal-500" /> Surplus Hub
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-cyan-400" /> Proposed / Active Route
          </span>
        </div>
        <span className="text-slate-500">OpenStreetMap (No Paid API Key) · Simulated Network</span>
      </div>
    </div>
  );
}

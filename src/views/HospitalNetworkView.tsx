import { useState } from 'react';
import { CloudRain, RotateCcw } from 'lucide-react';
import type { NetworkOverview } from '../../shared/types';
import { IndiaNetworkMap } from '../components/IndiaNetworkMap';
import { RiskIndicator } from '../components/RiskIndicator';

interface HospitalNetworkViewProps {
  overview: NetworkOverview;
  onSimulateRouteDisaster?: (
    routeId: string,
    disasterType: 'Flood' | 'Road Block' | 'Cold-Van Fault' | 'Restore'
  ) => Promise<void>;
  busy?: boolean;
}

export function HospitalNetworkView({
  overview,
  onSimulateRouteDisaster,
  busy,
}: HospitalNetworkViewProps) {
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>(
    overview.facilities[0]?.id ?? 'FAC-A'
  );

  const selectedFacility =
    overview.facilities.find((f) => f.id === selectedFacilityId) ?? overview.facilities[0];

  const facilityPredictions = overview.predictions
    .filter((p) => p.facilityId === selectedFacility?.id)
    .sort((a, b) => a.estimatedDaysRemaining - b.estimatedDaysRemaining);

  const facilityRoutes = overview.routes.filter(
    (r) => r.fromFacilityId === selectedFacility?.id || r.toFacilityId === selectedFacility?.id
  );
  const disruptedRoutes = facilityRoutes.filter((r) => r.isDisrupted);

  const incomingProposals = overview.proposals.filter(
    (p) => p.destinationFacilityId === selectedFacility?.id
  );
  const outgoingProposals = overview.proposals.filter(
    (p) => p.sourceFacilityId === selectedFacility?.id
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <p className="text-xs font-medium text-cyan-400">
          National Facility Directory &amp; Corridor Telemetry
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
          Hospital Supply Network ({overview.facilities.length} Connected Facilities)
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Select any hospital node on the OpenStreetMap network or directory to inspect storage integrity, active inventory deficits, and transfer corridors.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <IndiaNetworkMap
            facilities={overview.facilities}
            predictions={overview.predictions}
            proposals={overview.proposals}
            routes={overview.routes}
            selectedFacilityId={selectedFacility?.id}
            onSelectFacility={setSelectedFacilityId}
            heightClass="h-[430px]"
          />
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-4 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-100">Connected Healthcare Facilities</h2>
          <p className="text-xs text-slate-400 mb-3">Click a facility to inspect its supply ledger</p>
          <div className="flex-1 space-y-2 overflow-y-auto max-h-[385px] pr-1">
            {overview.facilities.map((fac) => {
              const preds = overview.predictions.filter((p) => p.facilityId === fac.id);
              const crit = preds.filter((p) => p.riskCategory === 'Critical').length;
              const surplus = preds
                .filter((p) => p.currentStock > p.safetyStock)
                .reduce((a, b) => a + (b.currentStock - b.safetyStock), 0);
              const active = fac.id === selectedFacility?.id;

              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => setSelectedFacilityId(fac.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-800/80 bg-[#071020] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">{fac.name}</span>
                    <span className="font-mono text-[11px] text-slate-400">{fac.code}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>{fac.city}, {fac.state}</span>
                    <span>·</span>
                    <span className={fac.tier === 'PHC' || fac.tier === 'CHC' ? 'font-semibold text-amber-300' : ''}>
                      {fac.tier}
                    </span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{fac.bedCapacity} beds</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">Remoteness {fac.remotenessScore}/10</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className={crit > 0 ? 'font-medium text-red-400' : 'text-teal-400'}>
                      {crit > 0 ? `${crit} Critical Deficits` : 'No Critical Shortages'}
                    </span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      Surplus: {surplus} units
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Facility Deep Dive */}
      {selectedFacility && (
        <div className="rounded-xl border border-slate-800/90 bg-[#0B172B]/85 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs text-cyan-400">
                {selectedFacility.code} · {selectedFacility.tier} · {selectedFacility.city}, {selectedFacility.state}
              </div>
              <h2 className="mt-1 text-lg font-bold text-slate-100">{selectedFacility.name}</h2>
              <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                Catchment: {(selectedFacility.populationServed / 100000).toFixed(2)}L people · Remoteness {selectedFacility.remotenessScore}/10 · Route Access {selectedFacility.routeAccessibilityScore}/10
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
              <div>
                <div className="text-slate-400">Total / ICU Beds</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                  {selectedFacility.bedCapacity} / {selectedFacility.icuBeds}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Cold Chain (2-8°C)</div>
                <div className="mt-0.5 font-semibold text-slate-100">
                  {selectedFacility.coldChainCapable ? 'Validated Active' : 'Ambient Only'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Licensed Capacity</div>
                <div className="mt-0.5 font-mono font-semibold text-cyan-300 tabular-nums">
                  {selectedFacility.storageCapacityUnits.toLocaleString('en-IN')} units
                </div>
              </div>
              <div>
                <div className="text-slate-400">Storage Reliability</div>
                <div className="mt-0.5 font-mono font-semibold text-teal-300 tabular-nums">
                  {Math.round(selectedFacility.storageReliability * 100)}%
                </div>
              </div>
              <div>
                <div className="text-slate-400">Active Routes / Disrupted</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-100 tabular-nums">
                  {facilityRoutes.length - disruptedRoutes.length} / {disruptedRoutes.length}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
              <div className="font-semibold text-cyan-300">
                Incoming Transfer Proposals ({incomingProposals.length})
              </div>
              {incomingProposals.length === 0 ? (
                <p className="mt-1 text-slate-400">No incoming transfers currently assigned to this node.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-slate-300">
                  {incomingProposals.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span>
                        From {p.sourceFacilityCode}: {p.medicineName} ({p.transferQuantity} {p.unit})
                      </span>
                      <span className="font-mono text-teal-300">{p.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#071020] p-3">
              <div className="font-semibold text-teal-300">
                Outgoing Donor Dispatches ({outgoingProposals.length})
              </div>
              {outgoingProposals.length === 0 ? (
                <p className="mt-1 text-slate-400">No outgoing surplus transfers currently assigned from this node.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-slate-300">
                  {outgoingProposals.map((p) => (
                    <li key={p.id} className="flex justify-between gap-2">
                      <span>
                        To {p.destinationFacilityCode}: {p.medicineName} ({p.transferQuantity} {p.unit})
                      </span>
                      <span className="font-mono text-cyan-300">{p.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Medicine</th>
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium text-right">Current Stock</th>
                  <th className="py-2 pr-4 font-medium text-right">Safety Stock</th>
                  <th className="py-2 pr-4 font-medium text-right">Daily Demand</th>
                  <th className="py-2 pr-4 font-medium text-right">Days Left</th>
                  <th className="py-2 font-medium">Risk Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {facilityPredictions.map((pred) => (
                  <tr key={pred.medicineId} className="hover:bg-slate-900/40">
                    <td className="py-2 pr-4 font-medium text-slate-200">{pred.medicineName}</td>
                    <td className="py-2 pr-4 text-slate-400">{pred.category}</td>
                    <td className="py-2 pr-4 text-right font-mono text-slate-100 tabular-nums">
                      {pred.currentStock} {pred.unit}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-slate-400 tabular-nums">
                      {pred.safetyStock}
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-slate-300 tabular-nums">
                      {pred.avgDailyDemand}/d
                    </td>
                    <td className="py-2 pr-4 text-right font-mono text-slate-200 tabular-nums">
                      {pred.estimatedDaysRemaining}d
                    </td>
                    <td className="py-2">
                      <RiskIndicator category={pred.riskCategory} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Connected Transport Corridors: Cold-Chain Risk & Disaster Simulation */}
          <div className="rounded-lg border border-slate-800 bg-[#071020] p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-cyan-300">
                <CloudRain className="h-4 w-4" />
                Corridor Cold-Chain Transportation Risk &amp; Disaster Re-Routing ({facilityRoutes.length} corridors)
              </div>
              <span className="text-[11px] text-slate-400">
                Trigger flood, road block, or cold-van faults to watch constraint optimizer re-route live
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-[11px]">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-1.5 pr-3 font-medium">Corridor</th>
                    <th className="py-1.5 pr-3 font-medium text-right">Distance / ETA</th>
                    <th className="py-1.5 pr-3 font-medium">Cold Chain</th>
                    <th className="py-1.5 pr-3 font-medium text-right">Risk Score</th>
                    <th className="py-1.5 pr-3 font-medium">Status / Disaster</th>
                    {onSimulateRouteDisaster && (
                      <th className="py-1.5 font-medium text-right">Simulate Disruption</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {facilityRoutes.slice(0, 12).map((rt) => (
                    <tr key={rt.id} className={rt.isDisrupted ? 'bg-red-500/8' : ''}>
                      <td className="py-1.5 pr-3 font-mono text-slate-200">
                        {rt.fromFacilityId} &rarr; {rt.toFacilityId}
                      </td>
                      <td className="py-1.5 pr-3 text-right font-mono text-slate-300 tabular-nums">
                        {rt.distanceKm} km · {rt.transitHours}h
                      </td>
                      <td className="py-1.5 pr-3 text-slate-300">
                        {rt.coldChainSupported ? '2-8°C Validated' : 'Ambient Only'}
                      </td>
                      <td
                        className={`py-1.5 pr-3 text-right font-mono font-semibold tabular-nums ${
                          rt.coldChainRiskLevel === 'Critical'
                            ? 'text-red-400'
                            : rt.coldChainRiskLevel === 'Elevated'
                              ? 'text-amber-300'
                              : 'text-teal-300'
                        }`}
                      >
                        {rt.coldChainRiskScore ?? 15}/100 ({rt.coldChainRiskLevel ?? 'Low'})
                      </td>
                      <td className="py-1.5 pr-3">
                        <span className={rt.isDisrupted ? 'text-red-300 font-semibold' : 'text-teal-300'}>
                          {rt.isDisrupted
                            ? `${rt.disasterType ?? 'Disrupted'}: ${rt.disruptionReason ?? 'Closed'}`
                            : 'Operational'}
                        </span>
                      </td>
                      {onSimulateRouteDisaster && (
                        <td className="py-1.5 text-right space-x-1 whitespace-nowrap">
                          {rt.isDisrupted ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onSimulateRouteDisaster(rt.id, 'Restore')}
                              className="inline-flex items-center gap-1 rounded border border-teal-500/45 bg-teal-500/15 px-2 py-0.5 text-[11px] font-semibold text-teal-300"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore Route
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onSimulateRouteDisaster(rt.id, 'Flood')}
                                className="rounded border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-[11px] text-red-300 hover:bg-red-500/20"
                              >
                                Flood
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void onSimulateRouteDisaster(rt.id, 'Cold-Van Fault')}
                                className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300 hover:bg-amber-500/20"
                              >
                                Cold Fault
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React from 'react';
import { Ambulance, Bus, Car, Navigation } from 'lucide-react';
import { getRemainingEtaSeconds } from '../engine/agents';
import { CITY_GRAPH } from '../engine/graph';
import { SimulationState } from '../engine/types';
import { CityMapCanvas } from './CityMapCanvas';

interface LiveSimulationViewProps {
  sim: SimulationState;
  simRef: React.MutableRefObject<SimulationState>;
  selectedNodeId: string | null;
  onSelectNode: (id: string) => void;
  onDispatchFromNode: (nodeId: string) => void;
}

export const LiveSimulationView: React.FC<LiveSimulationViewProps> = ({
  sim,
  simRef,
  selectedNodeId,
  onSelectNode,
  onDispatchFromNode,
}) => {
  const selectedNode = selectedNodeId ? CITY_GRAPH.nodes[selectedNodeId] : null;
  const selectedSignal = selectedNodeId ? sim.signals[selectedNodeId] : null;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-9">
          <CityMapCanvas
            simRef={simRef}
            selectedNodeId={selectedNodeId}
            onSelectNode={onSelectNode}
          />
        </div>

        {/* Right Side Inspector */}
        <div className="space-y-4 xl:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Intersection Inspector
            </h3>
            {selectedNode && selectedSignal ? (
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="font-semibold text-[#4169E1]">
                    {selectedNode.name} ({selectedNode.id})
                  </div>
                  <div className="text-[#64748B]">
                    {selectedNode.isHospital
                      ? 'Hospital Receiving Facility'
                      : selectedNode.isBusStop
                      ? `Bus Stop · ${selectedNode.busStopName}`
                      : 'Signalized City Intersection'}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 font-mono tabular-nums">
                  <div>
                    <span className="text-[#64748B]">N-S: </span>
                    <span
                      className={
                        selectedSignal.nsColor === 'GREEN'
                          ? 'font-semibold text-emerald-600'
                          : selectedSignal.nsColor === 'YELLOW'
                          ? 'font-semibold text-amber-600'
                          : 'font-semibold text-[#EF5350]'
                      }
                    >
                      {selectedSignal.nsColor}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">E-W: </span>
                    <span
                      className={
                        selectedSignal.ewColor === 'GREEN'
                          ? 'font-semibold text-emerald-600'
                          : selectedSignal.ewColor === 'YELLOW'
                          ? 'font-semibold text-amber-600'
                          : 'font-semibold text-[#EF5350]'
                      }
                    >
                      {selectedSignal.ewColor}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Wait NS: </span>
                    <span className="font-semibold text-[#1E293B]">{selectedSignal.queueNS}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Wait EW: </span>
                    <span className="font-semibold text-[#1E293B]">{selectedSignal.queueEW}</span>
                  </div>
                </div>
                <div className="font-mono text-[11px] text-[#64748B]">
                  Q-Learning: {selectedSignal.lastAction}
                </div>
                {!selectedNode.isHospital && (
                  <button
                    type="button"
                    onClick={() => onDispatchFromNode(selectedNode.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#EF5350] px-3 py-2 text-xs font-semibold text-white hover:bg-[#E04340]"
                  >
                    <Ambulance className="h-3.5 w-3.5" />
                    Dispatch Ambulance from {selectedNode.id}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#64748B]">
                Click any intersection on the map to inspect its traffic lights or send an ambulance to a hospital.
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Ambulance Routes (A*)
            </h3>
            {sim.emergencies.length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No ambulance active right now. Add ambulances in Emergency Management or click START LIVE DEMO.
              </p>
            ) : (
              <div className="space-y-3">
                {sim.emergencies.map((emg) => (
                  <div
                    key={emg.id}
                    className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          emg.status === 'YIELDING'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {emg.ambulanceId} · {emg.priority}
                      </span>
                      <span className="font-mono tabular-nums text-[#64748B]">
                        {emg.status === 'YIELDING'
                          ? `Yielding @ ${emg.conflictNodeId}`
                          : 'Green Corridor'}
                      </span>
                    </div>
                    <div className="text-[#1E293B] font-medium">
                      {emg.originName} → {emg.hospitalName}
                    </div>
                    <div className="font-mono text-[11px] text-emerald-700">
                      Path: {emg.route.join(' → ')}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      ETA: {getRemainingEtaSeconds(sim, emg).toFixed(1)}s · {emg.routeDistanceMeters}m
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Vehicles on Road
            </h3>
            <div className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between text-[#1E293B]">
                <span className="flex items-center gap-2 font-sans font-medium">
                  <Car className="h-3.5 w-3.5 text-[#4169E1]" /> Cars
                </span>
                <span>{sim.vehicles.filter((v) => v.type === 'car').length}</span>
              </div>
              <div className="flex items-center justify-between text-[#1E293B]">
                <span className="flex items-center gap-2 font-sans font-medium">
                  <Bus className="h-3.5 w-3.5 text-[#F59E0B]" /> Buses
                </span>
                <span>{sim.vehicles.filter((v) => v.type === 'bus').length}</span>
              </div>
              <div className="flex items-center justify-between text-[#1E293B]">
                <span className="flex items-center gap-2 font-sans font-medium">
                  <Ambulance className="h-3.5 w-3.5 text-[#EF5350]" /> Ambulances
                </span>
                <span>{sim.vehicles.filter((v) => v.type === 'ambulance').length}</span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[#64748B]">
                <span className="flex items-center gap-2 font-sans">
                  <Navigation className="h-3.5 w-3.5 text-[#14B8A6]" /> Moving / Waiting
                </span>
                <span>
                  {sim.vehicles.filter((v) => !v.isStopped).length} /{' '}
                  {sim.vehicles.filter((v) => v.isStopped).length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 16-Intersection Traffic Light Overview */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[#1E293B]">
            Traffic Lights Across 16 Intersections
          </h3>
          <span className="text-xs text-[#64748B]">
            North-South and East-West lights never turn green at the same time
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-4 lg:grid-cols-8">
          {CITY_GRAPH.nodeList.map((n) => {
            const sig = sim.signals[n.id];
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNode(n.id)}
                className={`rounded-lg border p-2.5 text-left transition-all ${
                  selectedNodeId === n.id
                    ? 'border-[#4169E1] bg-blue-50/70 shadow-xs'
                    : sig?.preemptEmergencyId
                    ? 'border-[#EF5350] bg-red-50/60'
                    : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#1E293B]">
                  <span>{n.id}</span>
                  <span className="font-mono text-[10px] text-[#64748B]">
                    Q:{(sig?.queueNS ?? 0) + (sig?.queueEW ?? 0)}
                  </span>
                </div>
                <div className="truncate text-[11px] text-[#64748B]">{n.name}</div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] font-semibold tabular-nums">
                  <span
                    className={
                      sig?.nsColor === 'GREEN'
                        ? 'text-emerald-600'
                        : sig?.nsColor === 'YELLOW'
                        ? 'text-amber-600'
                        : 'text-[#EF5350]'
                    }
                  >
                    NS:{sig?.nsColor.slice(0, 1)}
                  </span>
                  <span
                    className={
                      sig?.ewColor === 'GREEN'
                        ? 'text-emerald-600'
                        : sig?.ewColor === 'YELLOW'
                        ? 'text-amber-600'
                        : 'text-[#EF5350]'
                    }
                  >
                    EW:{sig?.ewColor.slice(0, 1)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

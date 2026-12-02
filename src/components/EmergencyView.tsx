import React, { useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  Bell,
  CheckCircle2,
  MapPin,
  Navigation,
  Plus,
  Route,
} from 'lucide-react';
import { getRemainingEtaSeconds } from '../engine/agents';
import { CITY_GRAPH } from '../engine/graph';
import { EmergencyPriority, SimulationState } from '../engine/types';

interface EmergencyViewProps {
  sim: SimulationState;
  onDispatchEmergency: (
    originNodeId?: string,
    priority?: EmergencyPriority,
    hospitalNodeId?: string
  ) => void;
}

export const EmergencyView: React.FC<EmergencyViewProps> = ({
  sim,
  onDispatchEmergency,
}) => {
  const hospitals = CITY_GRAPH.nodeList.filter((n) => n.isHospital);
  const [selectedHospital, setSelectedHospital] = useState<string>(
    hospitals[0]?.id ?? 'N3'
  );
  const startCandidates = CITY_GRAPH.nodeList.filter(
    (n) => n.id !== selectedHospital
  );
  const [selectedOrigin, setSelectedOrigin] = useState<string>('N12');
  const [selectedPriority, setSelectedPriority] =
    useState<EmergencyPriority>('CRITICAL');

  const activeStartNodes = new Set<string>();
  for (const emg of sim.emergencies) {
    activeStartNodes.add(emg.originNodeId);
    const amb = sim.vehicles.find(
      (v) => v.type === 'ambulance' && v.emergencyId === emg.id
    );
    if (amb && amb.routeIndex === 0 && amb.progress < 0.35) {
      activeStartNodes.add(amb.route[0]);
    }
  }

  const handleHospitalChange = (hospitalId: string) => {
    setSelectedHospital(hospitalId);
    if (selectedOrigin === hospitalId) {
      const fallback = CITY_GRAPH.nodeList.find(
        (n) => n.id !== hospitalId && !activeStartNodes.has(n.id)
      ) ?? CITY_GRAPH.nodeList.find((n) => n.id !== hospitalId);
      if (fallback) setSelectedOrigin(fallback.id);
    }
  };

  const handleAddAmbulance = () => {
    onDispatchEmergency(selectedOrigin, selectedPriority, selectedHospital);
    const nextOccupied = new Set(activeStartNodes);
    nextOccupied.add(selectedOrigin);
    const nextOrigin =
      startCandidates.find(
        (n) => n.id !== selectedOrigin && !nextOccupied.has(n.id)
      ) ?? startCandidates.find((n) => n.id !== selectedOrigin);
    if (nextOrigin) {
      setSelectedOrigin(nextOrigin.id);
    }
  };

  const movingCount = sim.emergencies.filter(
    (e) => e.status === 'EN_ROUTE'
  ).length;
  const yieldingCount = sim.emergencies.filter(
    (e) => e.status === 'YIELDING'
  ).length;
  const latestNotification = sim.priorityNotifications[0];

  const priorityBadgeClass = (p: EmergencyPriority) =>
    p === 'CRITICAL'
      ? 'border-red-200 bg-red-50 text-[#EF5350]'
      : p === 'HIGH'
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-blue-200 bg-blue-50 text-[#4169E1]';

  const priorityLabel = (p: EmergencyPriority) =>
    p === 'CRITICAL' ? 'Critical' : p === 'HIGH' ? 'High' : 'Normal';

  return (
    <div className="space-y-5">
      {/* Intersection Priority / Green Corridor Notification */}
      {latestNotification && (
        <div
          data-testid="emergency-priority-notification"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Bell className="h-3.5 w-3.5" />
            </span>
            <div>
              <div className="font-semibold text-[#1E293B]">
                {latestNotification.title}
              </div>
              <div className="text-[#475569]">{latestNotification.message}</div>
            </div>
          </div>
          <span className="font-mono tabular-nums text-[11px] font-medium text-emerald-700">
            t={latestNotification.simTime.toFixed(1)}s
          </span>
        </div>
      )}

      {/* Multi-Ambulance Add Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#1E293B]">
            Multi-Ambulance Emergency Priority System
          </h2>
          <p className="text-xs text-[#64748B]">
            Add multiple ambulances simultaneously. Every ambulance moves immediately along its independent A* Green Corridor; if two routes conflict at an intersection, signals prioritize severity and earliest arrival ETA safely.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="space-y-1.5">
            <label
              htmlFor="emg-origin"
              className="block text-xs font-medium text-[#64748B]"
            >
              Starting Location
            </label>
            <select
              id="emg-origin"
              value={selectedOrigin}
              onChange={(e) => setSelectedOrigin(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] focus:border-[#4169E1] focus:outline-none"
            >
              {startCandidates.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.id} — {n.name}
                  {activeStartNodes.has(n.id) ? ' (Active start)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="emg-hospital"
              className="block text-xs font-medium text-[#64748B]"
            >
              Destination Hospital
            </label>
            <select
              id="emg-hospital"
              value={selectedHospital}
              onChange={(e) => handleHospitalChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] focus:border-[#4169E1] focus:outline-none"
            >
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.hospitalName ?? h.name} ({h.id})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="emg-priority"
              className="block text-xs font-medium text-[#64748B]"
            >
              Emergency Priority
            </label>
            <select
              id="emg-priority"
              value={selectedPriority}
              onChange={(e) =>
                setSelectedPriority(e.target.value as EmergencyPriority)
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#1E293B] focus:border-[#4169E1] focus:outline-none"
            >
              <option value="CRITICAL">Critical (Highest Priority)</option>
              <option value="HIGH">High Priority</option>
              <option value="NORMAL">Normal Priority</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleAddAmbulance}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#EF5350] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#E04340] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Ambulance
          </button>
        </div>

        {activeStartNodes.has(selectedOrigin) && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800">
            Intersection <span className="font-mono font-semibold">{selectedOrigin}</span> already has an active emergency starting nearby. Keep it selected only if you intentionally want another ambulance at the same location.
          </div>
        )}
      </div>

      {/* Multi-Ambulance Live Dashboard Metrics */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-[#64748B]">
            Total Active Ambulances
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#EF5350]">
            {sim.emergencies.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-[#64748B]">
            Moving Simultaneously
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-emerald-600">
            {movingCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-[#64748B]">
            Yielding at Conflict
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F59E0B]">
            {yieldingCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-[#64748B]">
            Completed Emergencies
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#4169E1]">
            {sim.completedEmergencies.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-[#64748B]">
            Green Corridor Status
          </div>
          <div className="mt-1.5 text-sm font-semibold text-[#1E293B]">
            {sim.greenCorridorNodes.length > 0 ? (
              <span className="text-emerald-700">
                Active · {sim.greenCorridorNodes.length} signals green
              </span>
            ) : (
              <span className="text-[#64748B]">Standby</span>
            )}
          </div>
        </div>
      </div>

      {/* Active Intersection Conflicts */}
      {sim.intersectionConflicts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" />
            Active Intersection Conflict Resolution
          </div>
          <div className="space-y-1 text-xs text-amber-900">
            {sim.intersectionConflicts.map((c) => (
              <div key={c.nodeId}>
                Intersection <span className="font-mono font-semibold">{c.nodeId}</span> ({c.nodeName}):{' '}
                <span className="font-semibold">{c.winnerAmbulanceId}</span> ({priorityLabel(c.winnerPriority)},{' '}
                {c.winnerAxis} axis) granted GREEN · {c.yieldingAmbulanceIds.join(', ')} holding safely at RED until clear.
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ambulance Queue & A* Route Comparison Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[#1E293B]">
            Simultaneous Ambulances & Route Comparison
          </h3>
          <span className="text-xs text-[#64748B]">
            Independent A* routes · Conflict resolution by severity + intersection ETA
          </span>
        </div>

        {sim.emergencies.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#64748B]">
            No active ambulances right now. Choose a starting location, hospital, and priority above, then click Add Ambulance.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-[#64748B]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Ambulance ID</th>
                    <th className="px-4 py-2.5 font-semibold">Starting Location</th>
                    <th className="px-4 py-2.5 font-semibold">Destination Hospital</th>
                    <th className="px-4 py-2.5 font-semibold">Priority</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Distance</th>
                    <th className="px-4 py-2.5 font-semibold text-right">ETA</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sim.emergencies.map((emg) => {
                    const remEta = getRemainingEtaSeconds(sim, emg);
                    return (
                      <tr key={emg.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#1E293B] whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: emg.routeColor }}
                            />
                            {emg.ambulanceId}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[#1E293B] whitespace-nowrap">
                          <span className="font-mono font-semibold text-[#64748B]">
                            {emg.originNodeId}
                          </span>{' '}
                          {emg.originName}
                        </td>
                        <td className="px-4 py-2.5 text-[#1E293B] whitespace-nowrap">
                          <span className="font-mono font-semibold text-[#EF5350]">
                            {emg.hospitalNodeId}
                          </span>{' '}
                          {emg.hospitalName}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(emg.priority)}`}
                          >
                            {priorityLabel(emg.priority)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {emg.routeDistanceMeters}m
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1E293B] whitespace-nowrap">
                          {remEta.toFixed(1)}s
                        </td>
                        <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                          {emg.status === 'YIELDING' ? (
                            <span className="font-semibold text-amber-700">
                              Yielding at {emg.conflictNodeId} (Conflict)
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700">
                              En Route · Green Corridor
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-200">
              {sim.emergencies.map((emg) => {
                const amb = sim.vehicles.find((v) => v.id === emg.ambulanceId);
                const curNode = amb ? amb.route[amb.routeIndex] : emg.originNodeId;
                const remEta = getRemainingEtaSeconds(sim, emg);
                return (
                  <div key={emg.id} className="space-y-3 p-5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="inline-block h-3 w-3 rounded-full"
                          style={{ backgroundColor: emg.routeColor }}
                        />
                        <Ambulance
                          className={`h-4 w-4 ${
                            emg.status === 'YIELDING'
                              ? 'text-[#F59E0B]'
                              : 'text-emerald-600'
                          }`}
                        />
                        <span className="font-semibold text-[#1E293B]">
                          {emg.id} · {emg.ambulanceId}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(emg.priority)}`}
                        >
                          {priorityLabel(emg.priority)}
                        </span>
                        <span
                          className={`font-mono font-semibold ${
                            emg.status === 'YIELDING'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {emg.status === 'YIELDING'
                            ? `Yielding at ${emg.conflictNodeId}`
                            : 'Green Corridor Active'}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[#64748B]">
                        Elapsed: {emg.elapsedSeconds}s · Rem ETA: {remEta}s
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center gap-1 text-[#64748B]">
                          <MapPin className="h-3.5 w-3.5 text-[#EF5350]" /> Route Endpoints
                        </div>
                        <div className="mt-1 font-semibold text-[#1E293B]">
                          {emg.originName} ({emg.originNodeId}) → {emg.hospitalName} ({emg.hospitalNodeId})
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center gap-1 text-[#64748B]">
                          <Navigation className="h-3.5 w-3.5 text-[#4169E1]" /> Current Status
                        </div>
                        <div className="mt-1 font-mono font-semibold text-[#4169E1]">
                          {emg.status === 'YIELDING'
                            ? `Yielding at ${emg.conflictNodeId} · 0 px/s`
                            : `Passing ${curNode} · ${amb ? `${Math.round(amb.speed)} px/s` : 'Moving'}`}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[#64748B]">A* Search Explored</div>
                        <div className="mt-1 font-mono tabular-nums font-semibold text-[#1E293B]">
                          {emg.exploredNodes.length} intersections checked
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[#64748B]">Route Distance</div>
                        <div className="mt-1 font-mono tabular-nums font-semibold text-[#1E293B]">
                          {emg.routeDistanceMeters} meters ({emg.route.length - 1} segments)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] font-medium text-emerald-700">
                      <Route className="h-3.5 w-3.5 shrink-0" />
                      A* Path: {emg.route.join(' → ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Completed Emergency History */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[#1E293B]">
            Completed Emergencies
          </h3>
          <span className="font-mono text-xs tabular-nums text-[#64748B]">
            {sim.completedEmergencies.length} completed
          </span>
        </div>
        {sim.completedEmergencies.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-[#64748B]">
            Completed ambulance trips will appear here once each ambulance reaches its destination hospital.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-[#64748B]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Ambulance</th>
                  <th className="px-4 py-2.5 font-semibold">Priority</th>
                  <th className="px-4 py-2.5 font-semibold">From</th>
                  <th className="px-4 py-2.5 font-semibold">Hospital</th>
                  <th className="px-4 py-2.5 font-semibold">A* Route</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Distance</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Response Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {sim.completedEmergencies.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="flex items-center gap-1.5 px-4 py-2.5 font-semibold text-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {c.ambulanceId}
                    </td>
                    <td className="px-4 py-2.5 font-sans">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(c.priority)}`}
                      >
                        {priorityLabel(c.priority)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-sans font-medium text-[#1E293B]">
                      {c.originName}
                    </td>
                    <td className="px-4 py-2.5 font-sans font-medium text-[#1E293B]">
                      {c.hospitalName}
                    </td>
                    <td className="px-4 py-2.5 text-[#4169E1]">
                      {c.route.join(' → ')}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#1E293B]">
                      {c.routeDistanceMeters}m
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                      {c.elapsedSeconds}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

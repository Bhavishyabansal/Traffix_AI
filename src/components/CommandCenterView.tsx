import React from 'react';
import {
  Ambulance,
  Bell,
  Car,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Network,
  Route,
} from 'lucide-react';
import { getRemainingEtaSeconds } from '../engine/agents';
import { CITY_GRAPH } from '../engine/graph';
import { AgentId, EmergencyPriority, SimulationState } from '../engine/types';
import { CityMapCanvas } from './CityMapCanvas';
import { ExplainabilityPanel } from './ExplainabilityPanel';

interface CommandCenterViewProps {
  sim: SimulationState;
  simRef: React.MutableRefObject<SimulationState>;
  selectedNodeId: string | null;
  onSelectNode: (id: string) => void;
  onDispatchFromNode: (nodeId: string) => void;
}

const AGENT_META: Record<
  AgentId,
  { icon: React.ReactNode; iconBg: string; textColor: string }
> = {
  traffic: {
    icon: <Cpu className="h-4 w-4 text-[#4169E1]" />,
    iconBg: 'bg-blue-50',
    textColor: 'text-[#4169E1]',
  },
  emergency: {
    icon: <Ambulance className="h-4 w-4 text-[#EF5350]" />,
    iconBg: 'bg-red-50',
    textColor: 'text-[#EF5350]',
  },
  coordinator: {
    icon: <Network className="h-4 w-4 text-[#8B5CF6]" />,
    iconBg: 'bg-purple-50',
    textColor: 'text-[#7C3AED]',
  },
};

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  sim,
  simRef,
  selectedNodeId,
  onSelectNode,
  onDispatchFromNode,
}) => {
  const totalVehicles = sim.vehicles.length || 1;
  const stoppedCount = sim.vehicles.filter((v) => v.isStopped).length;
  const carsCount = sim.vehicles.filter((v) => v.type === 'car').length;
  const busesCount = sim.vehicles.filter((v) => v.type === 'bus').length;

  const densityPct = Math.min(100, Math.round((sim.vehicles.length / 40) * 100));
  const densityLevel =
    densityPct >= 70 ? 'High' : densityPct >= 45 ? 'Medium' : 'Low';

  const avgEmgTime =
    sim.completedEmergencies.length > 0
      ? (
          sim.completedEmergencies.reduce((s, e) => s + e.elapsedSeconds, 0) /
          sim.completedEmergencies.length
        ).toFixed(1)
      : sim.emergencies[0]
      ? sim.emergencies[0].elapsedSeconds.toFixed(1)
      : '—';

  const selectedNode = selectedNodeId ? CITY_GRAPH.nodes[selectedNodeId] : null;
  const selectedSignal = selectedNodeId ? sim.signals[selectedNodeId] : null;
  const activeEmergency =
    sim.emergencies.find((e) => e.id === sim.prioritizedEmergencyId) ??
    sim.emergencies[0];
  const movingCount = sim.emergencies.filter((e) => e.status === 'EN_ROUTE').length;
  const yieldingCount = sim.emergencies.filter((e) => e.status === 'YIELDING').length;
  const latestNotification = sim.priorityNotifications[0];

  const priorityBadgeClass = (p: EmergencyPriority) =>
    p === 'CRITICAL'
      ? 'bg-red-50 text-[#EF5350] border-red-200'
      : p === 'HIGH'
      ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-blue-50 text-[#4169E1] border-blue-200';

  return (
    <div className="space-y-5">
      {latestNotification && (
        <div
          data-testid="priority-change-notification"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs shadow-xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Bell className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <span className="font-semibold text-[#1E293B]">
                {latestNotification.title}
              </span>
              <span className="mx-1.5 text-slate-400">·</span>
              <span className="text-[#475569]">{latestNotification.message}</span>
            </div>
          </div>
          <span className="font-mono tabular-nums text-[11px] font-medium text-emerald-700 shrink-0">
            t={latestNotification.simTime.toFixed(1)}s
          </span>
        </div>
      )}
      {/* 5 Easy-to-Understand KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
        <MetricTile
          label="Active Vehicles"
          value={String(sim.vehicles.length)}
          sub={`${carsCount} cars · ${busesCount} buses`}
          icon={<Car className="h-4 w-4 text-[#4169E1]" />}
          accentBg="bg-blue-50"
          accentText="text-[#4169E1]"
        />
        <MetricTile
          label="Traffic Density"
          value={`${densityLevel} (${densityPct}%)`}
          sub={`${stoppedCount} vehicles waiting`}
          icon={<Gauge className="h-4 w-4 text-[#F59E0B]" />}
          accentBg="bg-amber-50"
          accentText="text-[#D97706]"
        />
        <MetricTile
          label="Active Emergencies"
          value={String(sim.emergencies.length)}
          sub={
            activeEmergency
              ? `${activeEmergency.originNodeId} → ${activeEmergency.hospitalNodeId}`
              : 'All clear'
          }
          icon={<Ambulance className="h-4 w-4 text-[#EF5350]" />}
          accentBg="bg-red-50"
          accentText="text-[#EF5350]"
          alert={sim.emergencies.length > 0}
        />
        <MetricTile
          label="Emergency Response Time"
          value={avgEmgTime === '—' ? '—' : `${avgEmgTime}s`}
          sub="A* route to hospital"
          icon={<Clock className="h-4 w-4 text-[#14B8A6]" />}
          accentBg="bg-teal-50"
          accentText="text-[#0D9488]"
        />
        <MetricTile
          label="Completed Emergencies"
          value={String(sim.completedEmergencies.length)}
          sub="Arrived at hospital"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          accentBg="bg-emerald-50"
          accentText="text-emerald-700"
        />
      </div>

      {/* Main Split: Live City Map + 3 AI Agents & Messages */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#1E293B]">
                Live Smart City Map
              </h2>
              <p className="text-xs text-[#64748B]">
                Scenario: {sim.preset} · Time {sim.simTime.toFixed(1)}s · Completed{' '}
                <span className="font-mono tabular-nums font-medium text-[#1E293B]">
                  {sim.totalVehiclesProcessed}
                </span>{' '}
                vehicle trips
              </p>
            </div>
            {activeEmergency && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                <Route className="h-3.5 w-3.5 text-emerald-600" />
                <span className="font-semibold">
                  Green Corridor ({activeEmergency.ambulanceId}):
                </span>
                <span className="font-mono tabular-nums">
                  {activeEmergency.route.join(' → ')} ({activeEmergency.routeDistanceMeters}m)
                </span>
              </div>
            )}
          </div>

          <CityMapCanvas
            simRef={simRef}
            selectedNodeId={selectedNodeId}
            onSelectNode={onSelectNode}
            compact
          />

          {selectedNode && selectedSignal && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-[#1E293B]">
                  {selectedNode.name} ({selectedNode.id})
                </div>
                <div className="font-mono tabular-nums text-[#64748B]">
                  North-South: {selectedSignal.nsColor} · East-West: {selectedSignal.ewColor} · Waiting:{' '}
                  {selectedSignal.queueNS + selectedSignal.queueEW}
                </div>
              </div>
              {!selectedNode.isHospital ? (
                <button
                  type="button"
                  onClick={() => onDispatchFromNode(selectedNode.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF5350] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#E04340] whitespace-nowrap shrink-0"
                >
                  <Ambulance className="h-3.5 w-3.5" />
                  Dispatch Ambulance from {selectedNode.id}
                </button>
              ) : (
                <span className="font-medium text-emerald-700">
                  {selectedNode.hospitalName ?? selectedNode.name} (Destination)
                </span>
              )}
            </div>
          )}

          {/* Multi-Ambulance Priority & Concurrent Green Corridors Card */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1E293B]">
                  Multi-Ambulance Concurrent Green Corridors
                </h3>
                <p className="text-xs text-[#64748B]">
                  All ambulances move simultaneously; signals resolve intersection conflicts automatically
                </p>
              </div>
              <span
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                  sim.emergencies.length > 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-[#64748B]'
                }`}
              >
                Green Corridors: {sim.emergencies.length > 0 ? `${movingCount} Active` : 'Standby'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 border-b border-slate-100 bg-slate-50/50 px-4 py-3 text-xs sm:grid-cols-5">
              <div>
                <div className="text-[#64748B]">Total Active Ambulances</div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#1E293B]">
                  {sim.emergencies.length}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Moving Simultaneously</div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-700">
                  {movingCount}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Yielding at Conflict</div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#F59E0B]">
                  {yieldingCount}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Completed Emergencies</div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#4169E1]">
                  {sim.completedEmergencies.length}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Green Corridor Signals</div>
                <div className="mt-0.5 text-xs font-semibold text-[#1E293B]">
                  {sim.greenCorridorNodes.length > 0
                    ? `${sim.greenCorridorNodes.length} intersections`
                    : 'Idle'}
                </div>
              </div>
            </div>

            {sim.intersectionConflicts.length > 0 && (
              <div className="border-b border-amber-200 bg-amber-50/70 px-4 py-2 text-xs text-amber-900">
                {sim.intersectionConflicts.map((c) => (
                  <div key={c.nodeId}>
                    Conflict at <span className="font-mono font-semibold">{c.nodeId}</span> ({c.nodeName}):{' '}
                    <span className="font-semibold">{c.winnerAmbulanceId}</span> ({c.winnerPriority}) crossing on GREEN ·{' '}
                    {c.yieldingAmbulanceIds.join(', ')} holding briefly at RED
                  </div>
                ))}
              </div>
            )}

            {sim.emergencies.length === 0 ? (
              <div className="px-4 py-4 text-xs text-[#64748B]">
                No active ambulances right now. Use Emergency Management → Add Ambulance to dispatch multiple simultaneous ambulances.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-[#64748B]">
                    <tr>
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">Ambulance ID</th>
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">Start Location</th>
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">Hospital</th>
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">Priority</th>
                      <th className="px-2.5 py-2 font-semibold text-right whitespace-nowrap">Distance</th>
                      <th className="px-2.5 py-2 font-semibold text-right whitespace-nowrap">ETA</th>
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sim.emergencies.map((emg) => {
                      const remEta = getRemainingEtaSeconds(sim, emg);
                      const shortHospital = emg.hospitalName.replace(' Hospital', '');
                      return (
                        <tr key={emg.id} className="hover:bg-slate-50">
                          <td className="px-2.5 py-2.5 font-mono font-semibold text-[#1E293B] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: emg.routeColor }}
                              />
                              {emg.ambulanceId}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-[#1E293B] whitespace-nowrap">
                            <span className="font-mono font-semibold text-[#64748B]">
                              {emg.originNodeId}
                            </span>{' '}
                            {emg.originName}
                          </td>
                          <td className="px-2.5 py-2.5 text-[#1E293B] whitespace-nowrap">
                            <span className="font-mono font-semibold text-[#EF5350]">
                              {emg.hospitalNodeId}
                            </span>{' '}
                            {shortHospital}
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass(emg.priority)}`}
                            >
                              {emg.priority}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                            {emg.routeDistanceMeters}m
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-[#1E293B] whitespace-nowrap">
                            {remEta.toFixed(1)}s
                          </td>
                          <td className="px-2.5 py-2.5 font-medium whitespace-nowrap">
                            {emg.status === 'YIELDING' ? (
                              <span className="font-semibold text-amber-700">
                                Yielding @ {emg.conflictNodeId}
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
            )}
          </div>
        </div>

        {/* Right Column: 3 AI Agents + Communication Feed */}
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                3 Autonomous AI Agents
              </h3>
              <span className="text-xs font-medium text-[#64748B]">Active System</span>
            </div>
            <div className="divide-y divide-slate-100">
              {(['traffic', 'emergency', 'coordinator'] as AgentId[]).map((id) => {
                const ag = sim.agents[id];
                const meta = AGENT_META[id];
                const statusText =
                  ag.status === 'PRIORITY_MODE'
                    ? 'Priority'
                    : ag.status === 'COORDINATING'
                    ? 'Coordinating'
                    : ag.status === 'LEARNING'
                    ? 'Learning'
                    : 'Active';

                return (
                  <div key={id} className="px-4 py-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${meta.iconBg}`}>
                          {meta.icon}
                        </span>
                        <span className="truncate font-semibold text-[#1E293B]">
                          {ag.name}
                        </span>
                      </div>
                      <span className={`font-semibold shrink-0 ${meta.textColor}`}>
                        {statusText}
                      </span>
                    </div>
                    <div className="mt-1.5 pl-9.5 text-[11px] text-[#64748B]">
                      {ag.lastAction}
                    </div>
                    <div className="mt-1 flex items-center justify-between pl-9.5 text-[11px] text-[#64748B]">
                      <span className={`font-medium ${meta.textColor}`}>{ag.technique}</span>
                      <span className="font-mono tabular-nums">
                        {ag.decisionsCount} decisions
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Agent Communication Feed
              </h3>
              <span className="font-mono text-xs tabular-nums text-[#64748B]">
                {sim.messages.length} msgs
              </span>
            </div>
            <div className="max-h-[275px] divide-y divide-slate-100 overflow-y-auto">
              {sim.messages.slice(0, 8).map((m) => (
                <div key={m.id} className="space-y-1 px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold ${
                        m.priority === 'CRITICAL'
                          ? 'text-[#EF5350]'
                          : m.priority === 'ELEVATED'
                          ? 'text-[#D97706]'
                          : 'text-[#4169E1]'
                      }`}
                    >
                      {m.from.charAt(0).toUpperCase() + m.from.slice(1)} →{' '}
                      {m.to.charAt(0).toUpperCase() + m.to.slice(1)}
                    </span>
                    <span className="font-mono tabular-nums text-[#64748B]">
                      t={m.simTime.toFixed(1)}s
                    </span>
                  </div>
                  <div className="font-semibold text-[#1E293B]">{m.subject}</div>
                  <div className="leading-relaxed text-[#64748B]">{m.body}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Explainability Feed */}
      <ExplainabilityPanel decisions={sim.decisions} maxItems={3} />
    </div>
  );
};

interface MetricTileProps {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accentBg: string;
  accentText: string;
  alert?: boolean;
}

const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  sub,
  icon,
  accentBg,
  accentText,
  alert,
}) => (
  <div
    className={`rounded-xl border bg-white p-4 shadow-xs transition-shadow hover:shadow-sm ${
      alert ? 'border-red-300 bg-red-50/30' : 'border-slate-200'
    }`}
  >
    <div className="flex items-start justify-between gap-2">
      <span className="text-xs font-medium leading-snug text-[#64748B]">{label}</span>
      <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${accentBg}`}>
        {icon}
      </span>
    </div>
    <div className={`mt-2 font-mono text-xl font-semibold tabular-nums ${alert ? 'text-[#EF5350]' : 'text-[#1E293B]'}`}>
      {value}
    </div>
    <div className={`mt-1 truncate text-xs ${alert ? accentText : 'text-[#64748B]'}`}>
      {sub}
    </div>
  </div>
);

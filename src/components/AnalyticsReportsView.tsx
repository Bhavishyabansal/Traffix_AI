import React from 'react';
import {
  Ambulance,
  Car,
  CheckCircle2,
  Clock,
  Download,
  Gauge,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AgentId, SimulationState } from '../engine/types';

interface AnalyticsReportsViewProps {
  sim: SimulationState;
}

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = ({
  sim,
}) => {
  const agentDistData = (
    ['traffic', 'emergency', 'coordinator'] as AgentId[]
  ).map((id) => ({
    name: sim.agents[id].name.replace(' Agent', ''),
    decisions: sim.agents[id].decisionsCount,
    messages: sim.agents[id].messagesSent,
  }));

  const densityPct = Math.min(100, Math.round((sim.vehicles.length / 40) * 100));
  const densityLevel =
    densityPct >= 70 ? 'High' : densityPct >= 45 ? 'Medium' : 'Low';

  const avgEmergencyResponse =
    sim.completedEmergencies.length > 0
      ? (
          sim.completedEmergencies.reduce((s, e) => s + e.elapsedSeconds, 0) /
          sim.completedEmergencies.length
        ).toFixed(1)
      : sim.emergencies[0]
      ? sim.emergencies[0].elapsedSeconds.toFixed(1)
      : '—';

  const reportPayload = {
    project: 'TRAFFIX AI — Intelligent Multi-Agent Smart City Simulator',
    scenarioName: sim.preset,
    activeVehicles: sim.vehicles.length,
    trafficDensityPct: densityPct,
    activeEmergencies: sim.emergencies.length,
    emergencyResponseTimeSeconds: avgEmergencyResponse,
    completedEmergencies: sim.completedEmergencies.length,
    completedEmergencyHistory: sim.completedEmergencies,
    analyticsTimeSeries: sim.analytics,
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    downloadFile(
      JSON.stringify(reportPayload, null, 2),
      `traffix-ai-analytics-${Date.now()}.json`,
      'application/json'
    );
  };

  const handleExportCSV = () => {
    const headers = [
      'simTime',
      'activeVehicles',
      'trafficDensityPct',
      'emergencyResponseAvg',
      'completedEmergencies',
    ];
    const rows = sim.analytics.map((pt) =>
      headers.map((h) => String(pt[h as keyof typeof pt])).join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    downloadFile(csv, `traffix-ai-analytics-${Date.now()}.csv`, 'text/csv');
  };

  const tooltipStyle = {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    color: '#1E293B',
    fontSize: 12,
    borderRadius: 8,
  };

  return (
    <div className="space-y-5">
      {/* Header + Export */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-[#1E293B]">
            City Performance Analytics
          </h2>
          <p className="text-xs text-[#64748B]">
            Live metrics recorded directly from the running traffic and emergency simulation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-[#1E293B] hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#64748B]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#3558C6] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* The 5 Understandable Metrics */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Active Vehicles"
          value={String(sim.vehicles.length)}
          icon={<Car className="h-4 w-4 text-[#4169E1]" />}
          iconBg="bg-blue-50"
        />
        <SummaryCard
          label="Traffic Density"
          value={`${densityLevel} (${densityPct}%)`}
          icon={<Gauge className="h-4 w-4 text-[#F59E0B]" />}
          iconBg="bg-amber-50"
        />
        <SummaryCard
          label="Active Emergencies"
          value={String(sim.emergencies.length)}
          icon={<Ambulance className="h-4 w-4 text-[#EF5350]" />}
          iconBg="bg-red-50"
          valueColor="text-[#EF5350]"
        />
        <SummaryCard
          label="Emergency Response Time"
          value={avgEmergencyResponse === '—' ? '—' : `${avgEmergencyResponse}s`}
          icon={<Clock className="h-4 w-4 text-[#14B8A6]" />}
          iconBg="bg-teal-50"
        />
        <SummaryCard
          label="Completed Emergencies"
          value={String(sim.completedEmergencies.length)}
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          iconBg="bg-emerald-50"
          valueColor="text-emerald-700"
        />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartPanel
          title="Active Vehicles & Traffic Density"
          subtitle="Vehicle count and percentage road density over simulation time"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sim.analytics}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" stroke="#64748B" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 10, fill: '#64748B' }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="activeVehicles"
                name="Active Vehicles"
                stroke="#4169E1"
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="trafficDensityPct"
                name="Traffic Density %"
                stroke="#F59E0B"
                strokeWidth={2.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>

        <ChartPanel
          title="Emergency Response Time & Completed Trips"
          subtitle="Measured seconds to reach hospital and total resolved emergencies"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sim.analytics}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" stroke="#64748B" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis stroke="#64748B" tick={{ fontSize: 10, fill: '#64748B' }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="emergencyResponseAvg"
                name="Response Time (s)"
                stroke="#EF5350"
                strokeWidth={2.5}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="completedEmergencies"
                name="Completed Emergencies"
                stroke="#14B8A6"
                strokeWidth={2.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>

        <div className="lg:col-span-2">
          <ChartPanel
            title="3-Agent Decisions & Messages"
            subtitle="Activity across Traffic Management, Emergency Response, and Central Coordination Agents"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={agentDistData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" stroke="#64748B" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis stroke="#64748B" tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="decisions" name="Decisions" fill="#4169E1" radius={[5, 5, 0, 0]} />
                <Bar dataKey="messages" name="Messages" fill="#8B5CF6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartPanel>
        </div>
      </div>
    </div>
  );
};

const SummaryCard: React.FC<{
  label: string;
  value: string;
  icon: React.ReactNode;
  iconBg: string;
  valueColor?: string;
}> = ({ label, value, icon, iconBg, valueColor }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-[#64748B]">{label}</span>
      <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
        {icon}
      </span>
    </div>
    <div className={`mt-2 font-mono text-xl font-semibold tabular-nums ${valueColor ?? 'text-[#1E293B]'}`}>
      {value}
    </div>
  </div>
);

const ChartPanel: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
    <div className="mb-3">
      <h3 className="text-sm font-semibold text-[#1E293B]">{title}</h3>
      <p className="text-xs text-[#64748B]">{subtitle}</p>
    </div>
    <div className="h-[230px] w-full">{children}</div>
  </div>
);

import React, { useState } from 'react';
import { Ambulance, ArrowRight, Cpu, Network } from 'lucide-react';
import { AgentId, SimulationState } from '../engine/types';
import { ExplainabilityPanel } from './ExplainabilityPanel';

interface AgentsViewProps {
  sim: SimulationState;
}

const AGENT_ORDER: AgentId[] = ['traffic', 'emergency', 'coordinator'];

const AGENT_STYLES: Record<
  AgentId,
  {
    icon: React.ReactNode;
    iconBg: string;
    accentText: string;
    selectedBorder: string;
    statusText: string;
  }
> = {
  traffic: {
    icon: <Cpu className="h-5 w-5 text-[#4169E1]" />,
    iconBg: 'bg-blue-50',
    accentText: 'text-[#4169E1]',
    selectedBorder: 'border-[#4169E1] ring-2 ring-[#4169E1]/15',
    statusText: 'text-[#4169E1]',
  },
  emergency: {
    icon: <Ambulance className="h-5 w-5 text-[#EF5350]" />,
    iconBg: 'bg-red-50',
    accentText: 'text-[#EF5350]',
    selectedBorder: 'border-[#EF5350] ring-2 ring-[#EF5350]/15',
    statusText: 'text-[#EF5350]',
  },
  coordinator: {
    icon: <Network className="h-5 w-5 text-[#8B5CF6]" />,
    iconBg: 'bg-purple-50',
    accentText: 'text-[#7C3AED]',
    selectedBorder: 'border-[#8B5CF6] ring-2 ring-[#8B5CF6]/15',
    statusText: 'text-[#7C3AED]',
  },
};

export const AgentsView: React.FC<AgentsViewProps> = ({ sim }) => {
  const [filterAgent, setFilterAgent] = useState<AgentId | 'all'>('all');

  const filteredMessages =
    filterAgent === 'all'
      ? sim.messages
      : sim.messages.filter(
          (m) => m.from === filterAgent || m.to === filterAgent
        );

  const filteredDecisions =
    filterAgent === 'all'
      ? sim.decisions
      : sim.decisions.filter((d) => d.agentId === filterAgent);

  return (
    <div className="space-y-5">
      {/* Simple 3-Step Cooperation Overview */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1E293B]">
            How the 3 AI Agents Work Together
          </h2>
          <span className="text-xs text-[#64748B]">
            Click any agent card below to filter its messages and decisions
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
          <div className="flex items-center gap-3 rounded-lg bg-red-50/70 p-3 text-[#1E293B]">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EF5350] font-semibold text-white">
              1
            </span>
            <span>
              <strong>Emergency Response Agent</strong> finds the fastest A* path to the hospital.
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-purple-50/70 p-3 text-[#1E293B]">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#8B5CF6] font-semibold text-white">
              2
            </span>
            <span>
              <strong>Central Coordination Agent</strong> tells Traffic Agent which intersections to clear.
            </span>
          </div>
          <div className="flex items-center gap-3 rounded-lg bg-blue-50/70 p-3 text-[#1E293B]">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#4169E1] font-semibold text-white">
              3
            </span>
            <span>
              <strong>Traffic Management Agent</strong> switches lights to GREEN for the ambulance and optimizes normal traffic with Q-Learning.
            </span>
          </div>
        </div>
      </div>

      {/* 3 Autonomous Agent Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {AGENT_ORDER.map((id) => {
          const ag = sim.agents[id];
          const style = AGENT_STYLES[id];
          const isSelected = filterAgent === id;
          const humanStatus =
            ag.status === 'PRIORITY_MODE'
              ? 'Priority Mode'
              : ag.status === 'COORDINATING'
              ? 'Coordinating'
              : ag.status === 'LEARNING'
              ? 'Learning'
              : 'Active';

          return (
            <div
              key={id}
              className={`flex flex-col justify-between rounded-xl border bg-white p-5 shadow-xs transition-all ${
                isSelected ? style.selectedBorder : 'border-slate-200 hover:shadow-sm'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.iconBg}`}
                    >
                      {style.icon}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-[#1E293B]">
                        {ag.name}
                      </h3>
                      <p className={`mt-0.5 text-xs font-medium ${style.accentText}`}>
                        {ag.technique}
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-semibold shrink-0 ${style.statusText}`}>
                    {humanStatus}
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#64748B]">{ag.role}</p>

                <div className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                  <div>
                    <span className="font-medium text-[#64748B]">Observing: </span>
                    <span className="text-[#1E293B]">{ag.lastObservation}</span>
                  </div>
                  <div>
                    <span className="font-medium text-[#64748B]">Latest Action: </span>
                    <span className="text-[#1E293B]">{ag.lastAction}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-mono tabular-nums text-[#64748B]">
                  {ag.decisionsCount} decisions · {ag.messagesSent} msgs
                </span>
                <button
                  type="button"
                  onClick={() => setFilterAgent(isSelected ? 'all' : id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-[#4169E1] bg-[#4169E1] text-white'
                      : 'border-slate-200 bg-slate-50 text-[#1E293B] hover:bg-slate-100'
                  }`}
                >
                  {isSelected ? 'Show All' : 'Filter Logs'}
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar + Message Bus & Explainability Split */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <span className="text-xs font-medium text-[#64748B]">
          Viewing Logs for:{' '}
          <strong className="text-[#1E293B]">
            {filterAgent === 'all' ? 'All 3 Agents' : sim.agents[filterAgent].name}
          </strong>
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFilterAgent('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              filterAgent === 'all'
                ? 'bg-[#4169E1] text-white'
                : 'bg-slate-100 text-[#64748B] hover:text-[#1E293B]'
            }`}
          >
            All 3 Agents
          </button>
          {AGENT_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterAgent(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                filterAgent === id
                  ? 'bg-[#4169E1] text-white'
                  : 'bg-slate-100 text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Agent Communication Log
            </h3>
            <span className="font-mono text-xs tabular-nums text-[#64748B]">
              {filteredMessages.length} msgs
            </span>
          </div>
          <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {filteredMessages.map((m) => (
              <div key={m.id} className="space-y-1 px-5 py-3 text-xs">
                <div className="flex items-center justify-between">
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
                <div className="text-[#64748B]">{m.body}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7">
          <ExplainabilityPanel decisions={filteredDecisions} maxItems={5} />
        </div>
      </div>
    </div>
  );
};

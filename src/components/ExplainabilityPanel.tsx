import React from 'react';
import { AgentId, ExplainableDecision } from '../engine/types';

interface ExplainabilityPanelProps {
  decisions: ExplainableDecision[];
  maxItems?: number;
}

const AGENT_COLOR_MAP: Record<AgentId, string> = {
  traffic: 'text-[#4169E1]',
  emergency: 'text-[#EF5350]',
  coordinator: 'text-[#7C3AED]',
};

export const ExplainabilityPanel: React.FC<ExplainabilityPanelProps> = ({
  decisions,
  maxItems = 3,
}) => {
  const list = decisions.slice(0, maxItems);

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-[#1E293B]">
            How the AI Agents Decide
          </h3>
          <p className="text-xs text-[#64748B]">
            Step-by-step explanation of recent agent observations, algorithms, and actions
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#64748B]">
          {decisions.length} logged
        </span>
      </div>

      {list.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-[#64748B]">
          Click START LIVE DEMO or let the simulation run to inspect agent decisions.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {list.map((dec) => (
            <div key={dec.id} className="space-y-2 px-5 py-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`font-semibold ${AGENT_COLOR_MAP[dec.agentId]}`}>
                  {dec.agentName}
                </span>
                <span className="font-mono tabular-nums text-[#64748B]">
                  t={dec.simTime.toFixed(1)}s · {dec.algorithm}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <span className="font-medium text-[#64748B]">Observation: </span>
                  <span className="text-[#1E293B]">{dec.observation}</span>
                </div>
                <div>
                  <span className="font-medium text-[#64748B]">Goal: </span>
                  <span className="text-[#1E293B]">{dec.problem}</span>
                </div>
                <div>
                  <span className="font-medium text-[#64748B]">Action Taken: </span>
                  <span className="font-semibold text-emerald-700">{dec.decision}</span>
                </div>
                <div>
                  <span className="font-medium text-[#64748B]">Result: </span>
                  <span className="text-[#1E293B]">{dec.outcome}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

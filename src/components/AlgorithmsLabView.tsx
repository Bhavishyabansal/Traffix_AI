import React, { useMemo, useState } from 'react';
import { Play, RotateCcw, SkipForward } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SYSTEM_RULES } from '../engine/agents';
import {
  Q_ACTIONS,
  runAStar,
  runBFS,
  runDFS,
  runStandaloneQLearningEpisodes,
  SearchResult,
  solveTrafficMDP,
} from '../engine/algorithms';
import { CITY_GRAPH } from '../engine/graph';
import { SimulationState } from '../engine/types';

interface AlgorithmsLabViewProps {
  sim: SimulationState;
}

type LabTab = 'A*' | 'BFS' | 'DFS' | 'Q-Learning' | 'MDP' | 'Rules';

const LAB_TABS: LabTab[] = [
  'A*',
  'BFS',
  'DFS',
  'Q-Learning',
  'MDP',
  'Rules',
];

export const AlgorithmsLabView: React.FC<AlgorithmsLabViewProps> = ({ sim }) => {
  const [activeTab, setActiveTab] = useState<LabTab>('A*');

  const [startNode, setStartNode] = useState<string>('N12');
  const [goalNode, setGoalNode] = useState<string>('N3');
  const [penalizeMidtown, setPenalizeMidtown] = useState<boolean>(true);
  const [stepCursor, setStepCursor] = useState<number>(999);

  const [alpha, setAlpha] = useState<number>(0.25);
  const [gammaRL, setGammaRL] = useState<number>(0.9);
  const [rlRunSeed, setRlRunSeed] = useState<number>(1);

  const [gammaMDP, setGammaMDP] = useState<number>(0.85);

  const edgeWeights = useMemo<Record<string, number> | undefined>(() => {
    if (!penalizeMidtown) return undefined;
    return {
      'N5->N6': 1600,
      'N6->N5': 1600,
      'N5->N9': 1500,
      'N9->N5': 1500,
    };
  }, [penalizeMidtown]);

  const searchResult: SearchResult = useMemo(() => {
    if (activeTab === 'BFS') {
      return runBFS(CITY_GRAPH, startNode, goalNode, edgeWeights);
    }
    if (activeTab === 'DFS') {
      return runDFS(CITY_GRAPH, startNode, goalNode, edgeWeights);
    }
    return runAStar(CITY_GRAPH, startNode, goalNode, edgeWeights);
  }, [activeTab, startNode, goalNode, edgeWeights]);

  const clampedStep = Math.min(stepCursor, Math.max(0, searchResult.steps.length - 1));
  const currentStepSnap = searchResult.steps[clampedStep];
  const isComplete = clampedStep >= searchResult.steps.length - 1;

  const rlResults = useMemo(() => {
    void rlRunSeed;
    return runStandaloneQLearningEpisodes(25, alpha, gammaRL);
  }, [alpha, gammaRL, rlRunSeed]);

  const mdpResults = useMemo(() => solveTrafficMDP(gammaMDP), [gammaMDP]);

  const algoMeta: Record<
    LabTab,
    {
      explanation: string;
      usage: string;
      input: string;
      output: string;
    }
  > = {
    'A*': {
      explanation:
        'Informed shortest-path search using f(n) = g(n) + h(n), combining actual road distance g(n) with straight-line distance h(n) to the hospital.',
      usage: 'Used by Emergency Response Agent to find the fastest route for the ambulance.',
      input: `From ${startNode} to ${goalNode} on the 16-node city map`,
      output: `Route cost ${searchResult.totalCost}m · Checked ${searchResult.closedSet.length} nodes`,
    },
    BFS: {
      explanation:
        'Explores neighbors level-by-level using a queue; guarantees the fewest road hops on an unweighted map.',
      usage: 'Used to generate everyday shortest-hop routes for passenger cars.',
      input: `From ${startNode} to ${goalNode} on the 16-node city map`,
      output: `Path of ${searchResult.path.length} intersections (${searchResult.visitedCount} visited)`,
    },
    DFS: {
      explanation:
        'Explores one branch as deep as possible using a stack before backtracking; useful to compare against BFS and A*.',
      usage: 'Included for side-by-side search algorithm comparison during presentation.',
      input: `From ${startNode} to ${goalNode} on the 16-node city map`,
      output: `Path of ${searchResult.path.length} intersections (${searchResult.visitedCount} visited)`,
    },
    'Q-Learning': {
      explanation:
        'Reinforcement Learning algorithm where the agent learns which signal action (Keep, Switch, Extend) maximizes traffic flow reward over time.',
      usage: 'Used live by Traffic Management Agent to adapt traffic lights.',
      input: `Learning rate α=${alpha}, discount γ=${gammaRL}`,
      output: `Trained Q-table across 25 episodes (${sim.qLearning.totalUpdates} live updates)`,
    },
    MDP: {
      explanation:
        'Markov Decision Process models traffic states, actions, probabilities, and rewards, solved with Value Iteration to find optimal policy π*(s).',
      usage: 'Theoretical foundation behind the Traffic Management Agent signal policy.',
      input: `5 traffic states, 3 actions, discount γ=${gammaMDP}`,
      output: `Converged in ${mdpResults.iterations} iterations`,
    },
    Rules: {
      explanation:
        'Clear IF-THEN coordination rules guaranteeing emergency priority and safe traffic signal switching.',
      usage: 'Used by Central Coordination Agent and Traffic Management Agent.',
      input: 'Emergency alerts, ambulance location, and signal queues',
      output: 'Immediate green-wave priority along the ambulance route',
    },
  };

  const info = algoMeta[activeTab];

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {LAB_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => {
                setActiveTab(tab);
                setStepCursor(999);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab
                  ? 'bg-[#8B5CF6] text-white shadow-xs'
                  : 'bg-slate-100 text-[#64748B] hover:bg-slate-200/70 hover:text-[#1E293B]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <span className="text-xs font-semibold text-emerald-700">
          Interactive Algorithm Visualizer
        </span>
      </div>

      {/* Plain-English Algorithm Summary */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs md:grid-cols-4">
        <div>
          <div className="font-medium text-[#64748B]">How It Works</div>
          <div className="mt-1 text-[#1E293B] leading-relaxed">{info.explanation}</div>
        </div>
        <div>
          <div className="font-medium text-[#64748B]">Where TRAFFIX AI Uses It</div>
          <div className="mt-1 font-medium text-[#4169E1] leading-relaxed">{info.usage}</div>
        </div>
        <div>
          <div className="font-medium text-[#64748B]">Input</div>
          <div className="mt-1 font-mono text-[#1E293B]">{info.input}</div>
        </div>
        <div>
          <div className="font-medium text-[#64748B]">Result</div>
          <div className="mt-1 font-mono font-semibold text-[#0D9488]">{info.output}</div>
        </div>
      </div>

      {/* Graph Search Visualizer (A*, BFS, DFS) */}
      {(activeTab === 'BFS' || activeTab === 'DFS' || activeTab === 'A*') && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8 space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 font-medium text-[#1E293B]">
                  Start
                  <select
                    value={startNode}
                    onChange={(e) => {
                      setStartNode(e.target.value);
                      setStepCursor(999);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B]"
                  >
                    {CITY_GRAPH.nodeList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.id} ({n.name})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-medium text-[#1E293B]">
                  Goal
                  <select
                    value={goalNode}
                    onChange={(e) => {
                      setGoalNode(e.target.value);
                      setStepCursor(999);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B]"
                  >
                    {CITY_GRAPH.nodeList.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.id} ({n.name})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex cursor-pointer items-center gap-1.5 font-medium text-[#64748B]">
                  <input
                    type="checkbox"
                    checked={penalizeMidtown}
                    onChange={(e) => setPenalizeMidtown(e.target.checked)}
                    className="rounded border-slate-300 text-[#4169E1]"
                  />
                  Heavy Midtown Traffic (N5–N6, N5–N9)
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStepCursor(0)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Step 1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStepCursor((c) =>
                      Math.min(searchResult.steps.length - 1, c + 1)
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-slate-100"
                >
                  <SkipForward className="h-3 w-3" />
                  Next Step
                </button>
                <button
                  type="button"
                  onClick={() => setStepCursor(999)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#4169E1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3558C6]"
                >
                  <Play className="h-3 w-3" />
                  Show Full Path
                </button>
              </div>
            </div>

            <svg
              viewBox="0 0 960 600"
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC]"
            >
              {CITY_GRAPH.edges.map((edge) => {
                const a = CITY_GRAPH.nodes[edge.from];
                const b = CITY_GRAPH.nodes[edge.to];
                const onPath =
                  isComplete &&
                  searchResult.path.some(
                    (n, i) =>
                      n === edge.from && searchResult.path[i + 1] === edge.to
                  );
                const penalized = Boolean(edgeWeights?.[edge.id]);
                return (
                  <line
                    key={edge.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={
                      onPath
                        ? '#4169E1'
                        : penalized
                        ? '#F59E0B'
                        : '#CBD5E1'
                    }
                    strokeWidth={onPath ? 5.5 : penalized ? 3 : 2}
                    strokeDasharray={penalized && !onPath ? '6 4' : undefined}
                  />
                );
              })}

              {CITY_GRAPH.nodeList.map((n) => {
                const isStart = n.id === startNode;
                const isGoal = n.id === goalNode;
                const isCurrent = currentStepSnap?.current === n.id;
                const inFrontier = currentStepSnap?.frontier.includes(n.id);
                const isVisited = currentStepSnap?.visited.includes(n.id);
                const inPath = isComplete && searchResult.path.includes(n.id);

                const fill = isStart
                  ? '#14B8A6'
                  : isGoal
                  ? '#EF5350'
                  : inPath
                  ? '#4169E1'
                  : isCurrent
                  ? '#F59E0B'
                  : inFrontier
                  ? '#8B5CF6'
                  : isVisited
                  ? '#E2E8F0'
                  : '#FFFFFF';

                const stroke = inPath
                  ? '#1D4ED8'
                  : isStart
                  ? '#0F766E'
                  : isGoal
                  ? '#DC2626'
                  : inFrontier
                  ? '#6D28D9'
                  : isVisited
                  ? '#94A3B8'
                  : '#CBD5E1';

                const textColor =
                  isStart || isGoal || inPath || isCurrent || inFrontier
                    ? '#FFFFFF'
                    : '#1E293B';

                return (
                  <g key={n.id}>
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={20}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={2}
                    />
                    <text
                      x={n.x}
                      y={n.y + 4}
                      textAnchor="middle"
                      fill={textColor}
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                    >
                      {n.id}
                    </text>
                    <text
                      x={n.x}
                      y={n.y + 34}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {n.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="xl:col-span-4 space-y-4">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                {activeTab} Step-by-Step Results
              </h3>
              <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="font-sans text-[#64748B]">Step</div>
                  <div className="mt-0.5 text-base font-semibold text-[#1E293B]">
                    {clampedStep + 1} / {searchResult.steps.length}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-blue-50/50 p-3">
                  <div className="font-sans text-[#64748B]">Explored</div>
                  <div className="mt-0.5 text-base font-semibold text-[#4169E1]">
                    {searchResult.visitedCount} nodes
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-teal-50/50 p-3">
                  <div className="font-sans text-[#64748B]">Total Cost</div>
                  <div className="mt-0.5 text-base font-semibold text-[#0D9488]">
                    {searchResult.totalCost}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-purple-50/50 p-3">
                  <div className="font-sans text-[#64748B]">Road Segments</div>
                  <div className="mt-0.5 text-base font-semibold text-[#7C3AED]">
                    {Math.max(0, searchResult.path.length - 1)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-3 font-mono">
                <div>
                  <span className="text-[#64748B]">Current: </span>
                  <span className="font-semibold text-[#D97706]">{currentStepSnap?.current ?? '—'}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Frontier: </span>
                  <span className="text-[#7C3AED]">
                    [{currentStepSnap?.frontier.join(', ') ?? ''}]
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B]">Visited: </span>
                  <span className="text-[#1E293B]">
                    [{currentStepSnap?.visited.join(', ') ?? ''}]
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B]">Selected Path: </span>
                  <span className="font-semibold text-[#4169E1]">
                    {searchResult.path.join(' → ')}
                  </span>
                </div>
              </div>
            </div>

            {activeTab === 'A*' && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
                <h4 className="font-semibold text-[#1E293B]">
                  A* Scores: f(n) = g(n) + h(n)
                </h4>
                <div className="max-h-[240px] overflow-y-auto">
                  <table className="w-full text-left font-mono tabular-nums">
                    <thead className="border-b border-slate-200 text-[#64748B]">
                      <tr>
                        <th className="py-1.5">Node</th>
                        <th className="py-1.5 text-right">g(n)</th>
                        <th className="py-1.5 text-right">h(n)</th>
                        <th className="py-1.5 text-right">f(n)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {Object.entries(searchResult.nodeMetrics).map(([id, m]) => (
                        <tr key={id}>
                          <td className="py-1 font-semibold text-[#4169E1]">{id}</td>
                          <td className="py-1 text-right text-[#1E293B]">{m.g}</td>
                          <td className="py-1 text-right text-[#64748B]">{m.h}</td>
                          <td className="py-1 text-right font-semibold text-[#0D9488]">{m.f}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'Q-Learning' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 font-medium text-[#1E293B]">
                Learning Rate α: <span className="font-mono font-semibold text-[#4169E1]">{alpha}</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.8}
                  step={0.05}
                  value={alpha}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                />
              </label>
              <label className="flex items-center gap-2 font-medium text-[#1E293B]">
                Discount γ: <span className="font-mono font-semibold text-[#8B5CF6]">{gammaRL}</span>
                <input
                  type="range"
                  min={0.5}
                  max={0.99}
                  step={0.05}
                  value={gammaRL}
                  onChange={(e) => setGammaRL(Number(e.target.value))}
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setRlRunSeed((s) => s + 1)}
              className="rounded-lg bg-[#4169E1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3558C6]"
            >
              Retrain 25 Episodes
            </button>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-[#1E293B]">
                Reward Over Training Episodes
              </h3>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rlResults.episodes}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="episode" stroke="#64748B" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis stroke="#64748B" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        color: '#1E293B',
                        fontSize: 12,
                        borderRadius: 8,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="totalReward"
                      name="Episode Reward"
                      stroke="#14B8A6"
                      strokeWidth={2.5}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-[#1E293B]">
                Learned Signal Q-Table
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="border-b border-slate-200 text-[#64748B]">
                    <tr>
                      <th className="py-2">Traffic State</th>
                      {Q_ACTIONS.slice(0, 3).map((a) => (
                        <th key={a} className="py-2 text-right">
                          {a}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(rlResults.qTable).map(([stateKey, row]) => (
                      <tr key={stateKey}>
                        <td className="py-2 font-semibold text-[#4169E1]">{stateKey}</td>
                        {Q_ACTIONS.slice(0, 3).map((a) => (
                          <td key={a} className="py-2 text-right text-[#1E293B]">
                            {row[a].toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'MDP' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 text-xs shadow-xs">
            <div>
              <span className="font-semibold text-[#1E293B]">
                Traffic Signal Markov Decision Process (Value Iteration)
              </span>
              <span className="ml-2 text-[#64748B]">
                Converged in {mdpResults.iterations} sweeps
              </span>
            </div>
            <label className="flex items-center gap-2 font-medium text-[#1E293B]">
              Discount γ: <span className="font-mono font-semibold text-[#8B5CF6]">{gammaMDP}</span>
              <input
                type="range"
                min={0.5}
                max={0.95}
                step={0.05}
                value={gammaMDP}
                onChange={(e) => setGammaMDP(Number(e.target.value))}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-[#1E293B]">
                Optimal Signal Policy π*(s)
              </h3>
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="border-b border-slate-200 text-[#64748B]">
                  <tr>
                    <th className="py-2">State</th>
                    <th className="py-2 text-right">Value V*(s)</th>
                    <th className="py-2 text-right">Best Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mdpResults.states.map((s) => (
                    <tr key={s}>
                      <td className="py-2 font-medium text-[#1E293B]">{s}</td>
                      <td className="py-2 text-right font-semibold text-[#4169E1]">
                        {mdpResults.values[s].toFixed(2)}
                      </td>
                      <td className="py-2 text-right font-semibold text-[#0D9488]">
                        {mdpResults.policy[s]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-semibold text-[#1E293B]">
                State Transition Probabilities & Rewards
              </h3>
              <div className="max-h-[260px] overflow-y-auto">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="border-b border-slate-200 text-[#64748B]">
                    <tr>
                      <th className="py-1.5">State s</th>
                      <th className="py-1.5">Action a</th>
                      <th className="py-1.5">Next s&apos;</th>
                      <th className="py-1.5 text-right">Prob</th>
                      <th className="py-1.5 text-right">Reward</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mdpResults.transitions.slice(0, 18).map((t, i) => (
                      <tr key={i}>
                        <td className="py-1.5 text-[#1E293B]">{t.from}</td>
                        <td className="py-1.5 font-medium text-[#4169E1]">{t.action}</td>
                        <td className="py-1.5 text-[#64748B]">{t.to}</td>
                        <td className="py-1.5 text-right text-[#1E293B]">{t.probability}</td>
                        <td
                          className={`py-1.5 text-right font-semibold ${
                            t.reward >= 0 ? 'text-emerald-600' : 'text-[#D97706]'
                          }`}
                        >
                          {t.reward >= 0 ? `+${t.reward}` : t.reward}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'Rules' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-[#1E293B]">
            Multi-Agent Coordination Rules
          </h3>
          <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
            {SYSTEM_RULES.map((rule) => {
              const emergencyActive = sim.emergencies.length > 0;
              const active =
                emergencyActive &&
                (rule.id === 'EMG-01' || rule.id === 'CRD-01' || rule.id === 'TRF-01');

              return (
                <div
                  key={rule.id}
                  className={`space-y-1.5 rounded-lg border p-4 ${
                    active
                      ? 'border-teal-300 bg-teal-50/50'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-semibold text-[#4169E1]">
                      {rule.id} · {rule.agent}
                    </span>
                    <span className={`font-semibold ${active ? 'text-[#0D9488]' : 'text-[#64748B]'}`}>
                      {active ? 'ACTIVE NOW' : rule.priority}
                    </span>
                  </div>
                  <div className="font-medium text-[#1E293B]">{rule.condition}</div>
                  <div className="text-[#64748B]">{rule.action}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

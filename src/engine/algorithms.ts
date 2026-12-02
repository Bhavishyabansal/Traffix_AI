import {
  CityGraph,
  QAction,
  QLearningState,
  QStepRecord,
  TrafficDensityLevel,
} from './types';

export interface SearchStepSnapshot {
  step: number;
  current: string;
  frontier: string[];
  visited: string[];
  gScores?: Record<string, number>;
  fScores?: Record<string, number>;
}

export interface SearchResult {
  algorithm: 'BFS' | 'DFS' | 'A*';
  found: boolean;
  path: string[];
  exploredOrder: string[];
  visitedCount: number;
  totalCost: number;
  openSetRemaining: string[];
  closedSet: string[];
  steps: SearchStepSnapshot[];
  nodeMetrics: Record<string, { g: number; h: number; f: number; parent: string | null }>;
}

function reconstructPath(
  cameFrom: Record<string, string | null>,
  goalId: string
): string[] {
  const path: string[] = [];
  let curr: string | null = goalId;
  while (curr !== null) {
    path.unshift(curr);
    curr = cameFrom[curr] ?? null;
  }
  return path;
}

function computePathCost(
  graph: CityGraph,
  path: string[],
  edgeWeights?: Record<string, number>
): number {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const edge = graph.adjacency[path[i]]?.find((e) => e.to === path[i + 1]);
    if (edge) {
      total += edgeWeights?.[edge.id] ?? edge.baseWeight;
    }
  }
  return Math.round(total);
}

/**
 * Breadth-First Search (BFS) - explores level by level using a FIFO queue.
 */
export function runBFS(
  graph: CityGraph,
  startId: string,
  goalId: string,
  edgeWeights?: Record<string, number>
): SearchResult {
  const queue: string[] = [startId];
  const visited = new Set<string>([startId]);
  const cameFrom: Record<string, string | null> = { [startId]: null };
  const exploredOrder: string[] = [];
  const steps: SearchStepSnapshot[] = [];
  let stepCounter = 0;

  while (queue.length > 0) {
    const current = queue.shift()!;
    exploredOrder.push(current);

    steps.push({
      step: ++stepCounter,
      current,
      frontier: [...queue],
      visited: [...exploredOrder],
    });

    if (current === goalId) {
      const path = reconstructPath(cameFrom, goalId);
      return {
        algorithm: 'BFS',
        found: true,
        path,
        exploredOrder,
        visitedCount: exploredOrder.length,
        totalCost: computePathCost(graph, path, edgeWeights),
        openSetRemaining: [...queue],
        closedSet: [...exploredOrder],
        steps,
        nodeMetrics: {},
      };
    }

    const neighbors = graph.adjacency[current] ?? [];
    for (const edge of neighbors) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        cameFrom[edge.to] = current;
        queue.push(edge.to);
      }
    }
  }

  return {
    algorithm: 'BFS',
    found: false,
    path: [],
    exploredOrder,
    visitedCount: exploredOrder.length,
    totalCost: 0,
    openSetRemaining: [],
    closedSet: [...exploredOrder],
    steps,
    nodeMetrics: {},
  };
}

/**
 * Depth-First Search (DFS) - explores along branches using a LIFO stack.
 */
export function runDFS(
  graph: CityGraph,
  startId: string,
  goalId: string,
  edgeWeights?: Record<string, number>
): SearchResult {
  const stack: string[] = [startId];
  const visited = new Set<string>();
  const cameFrom: Record<string, string | null> = { [startId]: null };
  const exploredOrder: string[] = [];
  const steps: SearchStepSnapshot[] = [];
  let stepCounter = 0;

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (visited.has(current)) continue;
    visited.add(current);
    exploredOrder.push(current);

    steps.push({
      step: ++stepCounter,
      current,
      frontier: [...stack],
      visited: [...exploredOrder],
    });

    if (current === goalId) {
      const path = reconstructPath(cameFrom, goalId);
      return {
        algorithm: 'DFS',
        found: true,
        path,
        exploredOrder,
        visitedCount: exploredOrder.length,
        totalCost: computePathCost(graph, path, edgeWeights),
        openSetRemaining: [...stack],
        closedSet: [...exploredOrder],
        steps,
        nodeMetrics: {},
      };
    }

    const neighbors = [...(graph.adjacency[current] ?? [])].reverse();
    for (const edge of neighbors) {
      if (!visited.has(edge.to)) {
        if (cameFrom[edge.to] === undefined) {
          cameFrom[edge.to] = current;
        }
        stack.push(edge.to);
      }
    }
  }

  return {
    algorithm: 'DFS',
    found: false,
    path: [],
    exploredOrder,
    visitedCount: exploredOrder.length,
    totalCost: 0,
    openSetRemaining: [],
    closedSet: [...exploredOrder],
    steps,
    nodeMetrics: {},
  };
}

/**
 * Admissible Euclidean distance heuristic scaled to meters (1px = 2.5m).
 */
export function aStarHeuristicMeters(
  graph: CityGraph,
  nodeId: string,
  goalId: string
): number {
  const a = graph.nodes[nodeId];
  const b = graph.nodes[goalId];
  if (!a || !b) return 0;
  return Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 2.5);
}

/**
 * A* Informed Search Algorithm with Open Set, Closed Set, g(n), h(n), and f(n) = g(n) + h(n).
 */
export function runAStar(
  graph: CityGraph,
  startId: string,
  goalId: string,
  edgeWeights?: Record<string, number>
): SearchResult {
  const openSet = new Set<string>([startId]);
  const closedSet = new Set<string>();
  const cameFrom: Record<string, string | null> = { [startId]: null };

  const gScore: Record<string, number> = {};
  const fScore: Record<string, number> = {};
  const nodeMetrics: Record<
    string,
    { g: number; h: number; f: number; parent: string | null }
  > = {};

  for (const n of graph.nodeList) {
    gScore[n.id] = Infinity;
    fScore[n.id] = Infinity;
  }

  const hStart = aStarHeuristicMeters(graph, startId, goalId);
  gScore[startId] = 0;
  fScore[startId] = hStart;
  nodeMetrics[startId] = { g: 0, h: hStart, f: hStart, parent: null };

  const exploredOrder: string[] = [];
  const steps: SearchStepSnapshot[] = [];
  let stepCounter = 0;

  while (openSet.size > 0) {
    let current = '';
    let bestF = Infinity;
    for (const candidate of openSet) {
      if (fScore[candidate] < bestF) {
        bestF = fScore[candidate];
        current = candidate;
      }
    }

    if (!current) break;

    openSet.delete(current);
    closedSet.add(current);
    exploredOrder.push(current);

    steps.push({
      step: ++stepCounter,
      current,
      frontier: [...openSet],
      visited: [...closedSet],
      gScores: { ...gScore },
      fScores: { ...fScore },
    });

    if (current === goalId) {
      const path = reconstructPath(cameFrom, goalId);
      return {
        algorithm: 'A*',
        found: true,
        path,
        exploredOrder,
        visitedCount: exploredOrder.length,
        totalCost: Math.round(gScore[goalId]),
        openSetRemaining: [...openSet],
        closedSet: [...closedSet],
        steps,
        nodeMetrics,
      };
    }

    const neighbors = graph.adjacency[current] ?? [];
    for (const edge of neighbors) {
      if (closedSet.has(edge.to)) continue;
      const weight = edgeWeights?.[edge.id] ?? edge.baseWeight;
      const tentativeG = gScore[current] + weight;

      if (tentativeG < gScore[edge.to]) {
        cameFrom[edge.to] = current;
        gScore[edge.to] = tentativeG;
        const h = aStarHeuristicMeters(graph, edge.to, goalId);
        fScore[edge.to] = tentativeG + h;
        nodeMetrics[edge.to] = {
          g: Math.round(tentativeG),
          h,
          f: Math.round(tentativeG + h),
          parent: current,
        };
        openSet.add(edge.to);
      }
    }
  }

  return {
    algorithm: 'A*',
    found: false,
    path: [],
    exploredOrder,
    visitedCount: exploredOrder.length,
    totalCost: 0,
    openSetRemaining: [...openSet],
    closedSet: [...closedSet],
    steps,
    nodeMetrics,
  };
}

// ============================================================================
// TABULAR Q-LEARNING FOR TRAFFIC SIGNAL OPTIMIZATION
// ============================================================================

export const Q_ACTIONS: QAction[] = [
  'KEEP_PHASE',
  'SWITCH_PHASE',
  'EXTEND_GREEN',
  'PRIORITIZE_EMERGENCY',
];

export type WaitCategory = 'Short' | 'Medium' | 'Long';

export function encodeTrafficState(params: {
  density: TrafficDensityLevel;
  phase: 'NS' | 'EW';
  emergency: boolean;
  waitCategory: WaitCategory;
}): string {
  return `${params.density}|${params.phase}|${params.emergency ? 'EMG' : 'STD'}|${params.waitCategory}`;
}

export function createDefaultQRow(): Record<QAction, number> {
  return {
    KEEP_PHASE: 0.2,
    SWITCH_PHASE: 0.15,
    EXTEND_GREEN: 0.18,
    PRIORITIZE_EMERGENCY: 0.05,
  };
}

export function createInitialQLearningState(): QLearningState {
  const qTable: Record<string, Record<QAction, number>> = {};
  const densities: TrafficDensityLevel[] = ['Low', 'Medium', 'High'];
  const phases: ('NS' | 'EW')[] = ['NS', 'EW'];
  const emgs = [false, true];
  const waits: WaitCategory[] = ['Short', 'Medium', 'Long'];

  for (const d of densities) {
    for (const p of phases) {
      for (const e of emgs) {
        for (const w of waits) {
          const key = encodeTrafficState({ density: d, phase: p, emergency: e, waitCategory: w });
          // Slight domain-informed initialization that adapts dynamically via Q-updates
          qTable[key] = {
            KEEP_PHASE: d === 'Low' && w === 'Short' ? 1.2 : 0.3,
            SWITCH_PHASE: w === 'Long' ? 1.4 : 0.4,
            EXTEND_GREEN: d === 'High' && !e ? 1.3 : 0.5,
            PRIORITIZE_EMERGENCY: e ? 3.5 : -1.0,
          };
        }
      }
    }
  }

  return {
    qTable,
    epsilon: 0.15,
    alpha: 0.25,
    gamma: 0.88,
    totalUpdates: 0,
    cumulativeReward: 0,
    recentRewardAvg: 0,
    lastStateKey: encodeTrafficState({
      density: 'Low',
      phase: 'NS',
      emergency: false,
      waitCategory: 'Short',
    }),
    lastAction: 'KEEP_PHASE',
    lastReward: 0,
    history: [{ episode: 0, avgReward: 0, cumulativeReward: 0 }],
    recentUpdates: [],
  };
}

export function selectQAction(
  qState: QLearningState,
  stateKey: string,
  emergencyPresent: boolean,
  rng: () => number = Math.random
): QAction {
  // Safety & emergency priority constraint
  if (emergencyPresent) {
    return 'PRIORITIZE_EMERGENCY';
  }

  const row = qState.qTable[stateKey] ?? createDefaultQRow();
  const validActions: QAction[] = ['KEEP_PHASE', 'SWITCH_PHASE', 'EXTEND_GREEN'];

  if (rng() < qState.epsilon) {
    return validActions[Math.floor(rng() * validActions.length)];
  }

  let bestAction: QAction = validActions[0];
  let bestVal = -Infinity;
  for (const act of validActions) {
    if (row[act] > bestVal) {
      bestVal = row[act];
      bestAction = act;
    }
  }
  return bestAction;
}

export function updateQTable(
  qState: QLearningState,
  stateKey: string,
  action: QAction,
  reward: number,
  nextStateKey: string
): QLearningState {
  const qTable = { ...qState.qTable };
  const currentRow = { ...(qTable[stateKey] ?? createDefaultQRow()) };
  const nextRow = qTable[nextStateKey] ?? createDefaultQRow();

  const maxNextQ = Math.max(...Q_ACTIONS.map((a) => nextRow[a]));
  const oldQ = currentRow[action];
  const newQ = Number(
    (oldQ + qState.alpha * (reward + qState.gamma * maxNextQ - oldQ)).toFixed(3)
  );
  currentRow[action] = newQ;
  qTable[stateKey] = currentRow;

  const totalUpdates = qState.totalUpdates + 1;
  const cumulativeReward = Number((qState.cumulativeReward + reward).toFixed(2));
  const recentRewardAvg = Number(
    ((qState.recentRewardAvg * Math.min(totalUpdates - 1, 19) + reward) /
      Math.min(totalUpdates, 20)).toFixed(2)
  );

  const stepRecord: QStepRecord = {
    step: totalUpdates,
    stateKey,
    action,
    reward: Number(reward.toFixed(2)),
    qValueBefore: Number(oldQ.toFixed(3)),
    qValueAfter: newQ,
    epsilon: Number(qState.epsilon.toFixed(3)),
  };

  const nextEpsilon = Math.max(0.05, qState.epsilon * 0.995);

  const history =
    totalUpdates % 5 === 0
      ? [
          ...qState.history.slice(-39),
          {
            episode: totalUpdates,
            avgReward: recentRewardAvg,
            cumulativeReward,
          },
        ]
      : qState.history;

  return {
    ...qState,
    qTable,
    epsilon: nextEpsilon,
    totalUpdates,
    cumulativeReward,
    recentRewardAvg,
    lastStateKey: stateKey,
    lastAction: action,
    lastReward: Number(reward.toFixed(2)),
    history,
    recentUpdates: [stepRecord, ...qState.recentUpdates].slice(0, 14),
  };
}

/**
 * Standalone Q-Learning training episode generator for the AI Algorithms Lab.
 */
export function runStandaloneQLearningEpisodes(
  episodes = 25,
  alpha = 0.25,
  gamma = 0.9
): {
  episodes: { episode: number; totalReward: number; avgQ: number }[];
  qTable: Record<string, Record<QAction, number>>;
} {
  let state = createInitialQLearningState();
  state.alpha = alpha;
  state.gamma = gamma;
  state.epsilon = 0.3;

  const results: { episode: number; totalReward: number; avgQ: number }[] = [];
  const states: { d: TrafficDensityLevel; p: 'NS' | 'EW'; w: WaitCategory }[] = [
    { d: 'Low', p: 'NS', w: 'Short' },
    { d: 'Medium', p: 'NS', w: 'Medium' },
    { d: 'High', p: 'NS', w: 'Long' },
    { d: 'High', p: 'EW', w: 'Long' },
    { d: 'Medium', p: 'EW', w: 'Short' },
  ];

  for (let ep = 1; ep <= episodes; ep++) {
    let epReward = 0;
    let queueNS = 4 + (ep % 5);
    let queueEW = 2 + ((ep * 2) % 6);
    let phase: 'NS' | 'EW' = 'NS';

    for (let t = 0; t < 8; t++) {
      const totalQ = queueNS + queueEW;
      const density: TrafficDensityLevel =
        totalQ > 11 ? 'High' : totalQ > 6 ? 'Medium' : 'Low';
      const waitingQueue = phase === 'NS' ? queueEW : queueNS;
      const waitCategory: WaitCategory =
        waitingQueue > 5 ? 'Long' : waitingQueue > 2 ? 'Medium' : 'Short';

      const sKey = encodeTrafficState({ density, phase, emergency: false, waitCategory });
      const action = selectQAction(state, sKey, false);

      // Environment transition
      let reward = 0;
      if (action === 'SWITCH_PHASE') {
        if (waitingQueue >= (phase === 'NS' ? queueNS : queueEW)) {
          reward = 4.2;
        } else {
          reward = -2.1;
        }
        phase = phase === 'NS' ? 'EW' : 'NS';
      } else if (action === 'EXTEND_GREEN') {
        const activeQ = phase === 'NS' ? queueNS : queueEW;
        if (activeQ >= waitingQueue && activeQ > 2) {
          reward = 3.8;
        } else {
          reward = -1.6;
        }
      } else {
        reward = totalQ < 6 ? 2.0 : -0.8;
      }

      if (phase === 'NS') {
        queueNS = Math.max(0, queueNS - 3);
        queueEW = Math.min(10, queueEW + 1);
      } else {
        queueEW = Math.max(0, queueEW - 3);
        queueNS = Math.min(10, queueNS + 1);
      }

      const nextTotal = queueNS + queueEW;
      const nextDensity: TrafficDensityLevel =
        nextTotal > 11 ? 'High' : nextTotal > 6 ? 'Medium' : 'Low';
      const nextWaiting = phase === 'NS' ? queueEW : queueNS;
      const nextWait: WaitCategory =
        nextWaiting > 5 ? 'Long' : nextWaiting > 2 ? 'Medium' : 'Short';
      const nextKey = encodeTrafficState({
        density: nextDensity,
        phase,
        emergency: false,
        waitCategory: nextWait,
      });

      state = updateQTable(state, sKey, action, reward, nextKey);
      epReward += reward;
    }

    const allVals = Object.values(state.qTable).flatMap((r) => Object.values(r));
    const avgQ = allVals.reduce((acc, v) => acc + v, 0) / allVals.length;
    results.push({
      episode: ep,
      totalReward: Number(epReward.toFixed(2)),
      avgQ: Number(avgQ.toFixed(3)),
    });
  }

  // Filter to non-emergency states for clean display
  const summaryTable: Record<string, Record<QAction, number>> = {};
  for (const s of states) {
    const k = encodeTrafficState({ density: s.d, phase: s.p, emergency: false, waitCategory: s.w });
    summaryTable[k] = state.qTable[k];
  }

  return { episodes: results, qTable: summaryTable };
}

// ============================================================================
// MARKOV DECISION PROCESS (MDP) FOR TRAFFIC SIGNAL CONTROL
// ============================================================================

export type MDPStateName = 'Low_Flow' | 'Balanced_Queue' | 'Heavy_NS' | 'Heavy_EW' | 'Gridlock_Risk';
export type MDPActionName = 'Keep_Phase' | 'Switch_Phase' | 'Extend_Green';

export interface MDPResult {
  gamma: number;
  states: MDPStateName[];
  actions: MDPActionName[];
  values: Record<MDPStateName, number>;
  policy: Record<MDPStateName, MDPActionName>;
  transitions: {
    from: MDPStateName;
    action: MDPActionName;
    to: MDPStateName;
    probability: number;
    reward: number;
  }[];
  iterations: number;
}

export function solveTrafficMDP(gamma = 0.85): MDPResult {
  const states: MDPStateName[] = [
    'Low_Flow',
    'Balanced_Queue',
    'Heavy_NS',
    'Heavy_EW',
    'Gridlock_Risk',
  ];
  const actions: MDPActionName[] = ['Keep_Phase', 'Switch_Phase', 'Extend_Green'];

  const transitions: MDPResult['transitions'] = [
    // From Low_Flow
    { from: 'Low_Flow', action: 'Keep_Phase', to: 'Low_Flow', probability: 0.75, reward: 5 },
    { from: 'Low_Flow', action: 'Keep_Phase', to: 'Balanced_Queue', probability: 0.25, reward: 2 },
    { from: 'Low_Flow', action: 'Switch_Phase', to: 'Balanced_Queue', probability: 0.6, reward: 0 },
    { from: 'Low_Flow', action: 'Switch_Phase', to: 'Low_Flow', probability: 0.4, reward: 2 },
    { from: 'Low_Flow', action: 'Extend_Green', to: 'Low_Flow', probability: 0.8, reward: 4 },
    { from: 'Low_Flow', action: 'Extend_Green', to: 'Balanced_Queue', probability: 0.2, reward: 1 },

    // From Balanced_Queue
    { from: 'Balanced_Queue', action: 'Keep_Phase', to: 'Balanced_Queue', probability: 0.5, reward: 2 },
    { from: 'Balanced_Queue', action: 'Keep_Phase', to: 'Heavy_EW', probability: 0.35, reward: -2 },
    { from: 'Balanced_Queue', action: 'Keep_Phase', to: 'Low_Flow', probability: 0.15, reward: 4 },
    { from: 'Balanced_Queue', action: 'Switch_Phase', to: 'Low_Flow', probability: 0.45, reward: 5 },
    { from: 'Balanced_Queue', action: 'Switch_Phase', to: 'Balanced_Queue', probability: 0.55, reward: 2 },
    { from: 'Balanced_Queue', action: 'Extend_Green', to: 'Heavy_EW', probability: 0.6, reward: -3 },
    { from: 'Balanced_Queue', action: 'Extend_Green', to: 'Balanced_Queue', probability: 0.4, reward: 1 },

    // From Heavy_NS
    { from: 'Heavy_NS', action: 'Keep_Phase', to: 'Heavy_NS', probability: 0.6, reward: -2 },
    { from: 'Heavy_NS', action: 'Keep_Phase', to: 'Gridlock_Risk', probability: 0.4, reward: -6 },
    { from: 'Heavy_NS', action: 'Switch_Phase', to: 'Balanced_Queue', probability: 0.7, reward: 6 },
    { from: 'Heavy_NS', action: 'Switch_Phase', to: 'Heavy_NS', probability: 0.3, reward: 0 },
    { from: 'Heavy_NS', action: 'Extend_Green', to: 'Balanced_Queue', probability: 0.5, reward: 3 },
    { from: 'Heavy_NS', action: 'Extend_Green', to: 'Gridlock_Risk', probability: 0.5, reward: -4 },

    // From Heavy_EW
    { from: 'Heavy_EW', action: 'Keep_Phase', to: 'Heavy_EW', probability: 0.55, reward: -2 },
    { from: 'Heavy_EW', action: 'Keep_Phase', to: 'Gridlock_Risk', probability: 0.45, reward: -6 },
    { from: 'Heavy_EW', action: 'Switch_Phase', to: 'Balanced_Queue', probability: 0.75, reward: 7 },
    { from: 'Heavy_EW', action: 'Switch_Phase', to: 'Low_Flow', probability: 0.25, reward: 8 },
    { from: 'Heavy_EW', action: 'Extend_Green', to: 'Balanced_Queue', probability: 0.4, reward: 2 },
    { from: 'Heavy_EW', action: 'Extend_Green', to: 'Gridlock_Risk', probability: 0.6, reward: -5 },

    // From Gridlock_Risk
    { from: 'Gridlock_Risk', action: 'Keep_Phase', to: 'Gridlock_Risk', probability: 0.85, reward: -9 },
    { from: 'Gridlock_Risk', action: 'Keep_Phase', to: 'Heavy_NS', probability: 0.15, reward: -3 },
    { from: 'Gridlock_Risk', action: 'Switch_Phase', to: 'Heavy_NS', probability: 0.55, reward: 3 },
    { from: 'Gridlock_Risk', action: 'Switch_Phase', to: 'Balanced_Queue', probability: 0.45, reward: 6 },
    { from: 'Gridlock_Risk', action: 'Extend_Green', to: 'Gridlock_Risk', probability: 0.7, reward: -7 },
    { from: 'Gridlock_Risk', action: 'Extend_Green', to: 'Heavy_EW', probability: 0.3, reward: -2 },
  ];

  const values: Record<MDPStateName, number> = {
    Low_Flow: 0,
    Balanced_Queue: 0,
    Heavy_NS: 0,
    Heavy_EW: 0,
    Gridlock_Risk: 0,
  };
  const policy: Record<MDPStateName, MDPActionName> = {
    Low_Flow: 'Keep_Phase',
    Balanced_Queue: 'Switch_Phase',
    Heavy_NS: 'Switch_Phase',
    Heavy_EW: 'Switch_Phase',
    Gridlock_Risk: 'Switch_Phase',
  };

  let iterations = 0;
  for (let iter = 0; iter < 40; iter++) {
    iterations++;
    let maxDelta = 0;
    const nextValues = { ...values };

    for (const s of states) {
      let bestVal = -Infinity;
      let bestAct: MDPActionName = actions[0];

      for (const a of actions) {
        const relevant = transitions.filter((t) => t.from === s && t.action === a);
        const qVal = relevant.reduce(
          (sum, t) => sum + t.probability * (t.reward + gamma * values[t.to]),
          0
        );
        if (qVal > bestVal) {
          bestVal = qVal;
          bestAct = a;
        }
      }

      nextValues[s] = Number(bestVal.toFixed(2));
      policy[s] = bestAct;
      maxDelta = Math.max(maxDelta, Math.abs(nextValues[s] - values[s]));
    }

    Object.assign(values, nextValues);
    if (maxDelta < 0.01) break;
  }

  return {
    gamma,
    states,
    actions,
    values,
    policy,
    transitions,
    iterations,
  };
}

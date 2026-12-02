import {
  applySignalColorsFromPhase,
  createInitialAgents,
  dispatchEmergency,
  evaluateEmergencyPriority,
  pushAgentMessage,
  pushExplainableDecision,
  stepTrafficManagementAgent,
} from './agents';
import { createInitialQLearningState, runBFS } from './algorithms';
import {
  BUS_ROUTES,
  CITY_GRAPH,
  getEdgeLengthPx,
  getLanePosition,
} from './graph';
import {
  AnalyticsPoint,
  Direction,
  ScenarioPreset,
  SimulationState,
  TrafficDensityLevel,
  TrafficSignalState,
  Vehicle,
} from './types';

const CAR_COLORS = ['#4169E1', '#14B8A6', '#8B5CF6', '#2563EB', '#0284C7'];

export const DEMO_STEPS = [
  {
    id: 'traffic',
    title: '1. Normal Traffic Moving',
    description: 'Cars and buses move across city roads while Traffic Management Agent optimizes signals with Q-Learning.',
    agentFocus: 'traffic' as const,
    durationSeconds: 2.5,
  },
  {
    id: 'emergency',
    title: '2. Emergency Generated & A* Route Calculated',
    description: 'Emergency Response Agent computes the fastest A* route from Southgate Sq (N12) to Metro General Hospital (N3).',
    agentFocus: 'emergency' as const,
    durationSeconds: 2.5,
  },
  {
    id: 'coordination',
    title: '3. Agents Communicate & Prioritize Signals',
    description: 'Central Coordination Agent instructs Traffic Management Agent to clear green lights along the ambulance path.',
    agentFocus: 'coordinator' as const,
    durationSeconds: 2.5,
  },
  {
    id: 'transit',
    title: '4. Ambulance Follows Highlighted Route',
    description: 'The ambulance travels along the highlighted A* corridor through prioritized intersections to the hospital.',
    agentFocus: 'emergency' as const,
    durationSeconds: 18,
  },
  {
    id: 'report',
    title: '5. Hospital Arrival & Demo Complete',
    description: 'Emergency resolved! Response time is recorded in Analytics and normal traffic control resumes.',
    agentFocus: 'coordinator' as const,
    durationSeconds: 1,
  },
];

function createInitialSignals(): Record<string, TrafficSignalState> {
  const signals: Record<string, TrafficSignalState> = {};
  CITY_GRAPH.nodeList.forEach((node, idx) => {
    const phase = idx % 2 === 0 ? 'NS_GREEN' : 'EW_GREEN';
    const sig: TrafficSignalState = {
      nodeId: node.id,
      phase,
      nsColor: 'GREEN',
      ewColor: 'RED',
      timer: (idx * 1.1) % 5,
      minGreen: 3.5,
      preemptedFor: null,
      preemptEmergencyId: null,
      lastAction: 'KEEP_PHASE',
      lastReward: 0,
      queueNS: 0,
      queueEW: 0,
      avgWaitAtNode: 0,
    };
    applySignalColorsFromPhase(sig);
    signals[node.id] = sig;
  });
  return signals;
}

function generateCarRoute(seed: number): string[] {
  const nodes = CITY_GRAPH.nodeList;
  const start = nodes[seed % nodes.length].id;
  const end = nodes[(seed * 7 + 5) % nodes.length].id;
  if (start === end) {
    const next = nodes[(seed + 3) % nodes.length].id;
    return runBFS(CITY_GRAPH, start, next).path;
  }
  const res = runBFS(CITY_GRAPH, start, end);
  return res.path.length >= 2 ? res.path : ['N0', 'N1', 'N5', 'N6'];
}

function createCar(idNum: number, seed: number): Vehicle {
  const route = generateCarRoute(seed);
  const from = CITY_GRAPH.nodes[route[0]];
  const to = CITY_GRAPH.nodes[route[1]];
  const edge = CITY_GRAPH.adjacency[from.id].find((e) => e.to === to.id)!;
  const progress = ((seed % 5) + 1) * 0.14;
  const pos = getLanePosition(from, to, progress);

  return {
    id: `CAR-${idNum}`,
    type: 'car',
    label: `C-${idNum}`,
    route,
    routeIndex: 0,
    progress,
    speed: 48 + (seed % 14),
    maxSpeed: 54 + (seed % 12),
    x: pos.x,
    y: pos.y,
    angle: pos.angle,
    direction: edge.direction,
    waitTime: 0,
    isStopped: false,
    color: CAR_COLORS[seed % CAR_COLORS.length],
  };
}

function createBus(idNum: number, routeDefIndex: number, startIdx: number): Vehicle {
  const routeDef = BUS_ROUTES[routeDefIndex % BUS_ROUTES.length];
  const idx = startIdx % (routeDef.nodes.length - 1);
  const from = CITY_GRAPH.nodes[routeDef.nodes[idx]];
  const to = CITY_GRAPH.nodes[routeDef.nodes[idx + 1]];
  const edge = CITY_GRAPH.adjacency[from.id].find((e) => e.to === to.id)!;
  const progress = 0.25;
  const pos = getLanePosition(from, to, progress);

  return {
    id: `BUS-${idNum}`,
    type: 'bus',
    label: routeDef.id === 'BUS_A' ? `Bus A-${idNum}` : `Bus B-${idNum}`,
    route: [...routeDef.nodes],
    routeIndex: idx,
    progress,
    speed: 42,
    maxSpeed: 44,
    x: pos.x,
    y: pos.y,
    angle: pos.angle,
    direction: edge.direction,
    waitTime: 0,
    isStopped: false,
    routeName: routeDef.name,
    color: routeDef.color,
  };
}

function targetCarsForDensity(density: TrafficDensityLevel): number {
  if (density === 'High') return 32;
  if (density === 'Medium') return 22;
  return 16;
}

export function createInitialSimulation(
  preset: ScenarioPreset = 'Normal City'
): SimulationState {
  const state: SimulationState = {
    running: true,
    speedMultiplier: 1,
    simTime: 0,
    tickCount: 0,
    preset,
    densitySetting: 'Low',
    targetCarCount: 16,
    signals: createInitialSignals(),
    vehicles: [],
    emergencies: [],
    completedEmergencies: [],
    prioritizedEmergencyId: null,
    greenCorridorNodes: [],
    intersectionConflicts: [],
    priorityNotifications: [],
    incidents: [],
    qLearning: createInitialQLearningState(),
    agents: createInitialAgents(),
    messages: [],
    decisions: [],
    analytics: [],
    totalVehiclesProcessed: 0,
    nextEntityId: 100,
    demo: {
      active: false,
      paused: false,
      stepIndex: 0,
      stepElapsed: 0,
      completed: false,
      steps: DEMO_STEPS,
    },
  };

  applyScenarioPreset(state, preset);
  return state;
}

export function applyScenarioPreset(
  state: SimulationState,
  preset: ScenarioPreset
): void {
  state.preset = preset;
  state.emergencies = [];
  state.prioritizedEmergencyId = null;
  state.greenCorridorNodes = [];
  state.intersectionConflicts = [];
  state.priorityNotifications = [];
  state.incidents = [];
  state.vehicles = [];

  for (const sig of Object.values(state.signals)) {
    sig.preemptedFor = null;
    sig.preemptEmergencyId = null;
  }

  let density: TrafficDensityLevel = 'Low';
  let busCount = 2;

  if (preset === 'Heavy Traffic') {
    density = 'High';
    busCount = 3;
  } else if (preset === 'Ambulance Emergency') {
    density = 'Medium';
  } else if (preset === 'AI Learning Mode') {
    density = 'High';
    state.qLearning.epsilon = 0.28;
  }

  state.densitySetting = density;
  state.targetCarCount = targetCarsForDensity(density);

  for (let i = 0; i < state.targetCarCount; i++) {
    state.vehicles.push(createCar(state.nextEntityId++, i * 3 + 1));
  }

  for (let b = 0; b < busCount; b++) {
    state.vehicles.push(createBus(state.nextEntityId++, b, b * 2));
  }

  if (preset === 'Ambulance Emergency') {
    dispatchEmergency(state, 'N12', 'CRITICAL', 'N3');
  }

  pushAgentMessage(state, {
    from: 'coordinator',
    to: 'all',
    priority: 'ROUTINE',
    subject: `City Ready: ${preset}`,
    body: `Initialized ${state.vehicles.length} vehicles across 16 intersections (${density} density).`,
  });
  recordAnalyticsSample(state);
}

export function setTrafficDensity(
  state: SimulationState,
  density: TrafficDensityLevel
): void {
  state.densitySetting = density;
  state.targetCarCount = targetCarsForDensity(density);

  const currentCars = state.vehicles.filter((v) => v.type === 'car');
  if (currentCars.length < state.targetCarCount) {
    const needed = state.targetCarCount - currentCars.length;
    for (let i = 0; i < needed; i++) {
      state.vehicles.push(
        createCar(state.nextEntityId++, state.tickCount + i * 5 + 2)
      );
    }
  } else if (currentCars.length > state.targetCarCount) {
    let toRemove = currentCars.length - state.targetCarCount;
    state.vehicles = state.vehicles.filter((v) => {
      if (v.type === 'car' && toRemove > 0) {
        toRemove--;
        return false;
      }
      return true;
    });
  }
}

export function generateTrafficBurst(state: SimulationState): void {
  state.targetCarCount = Math.min(42, state.targetCarCount + 6);
  state.densitySetting = state.targetCarCount >= 28 ? 'High' : 'Medium';
  for (let i = 0; i < 6; i++) {
    state.vehicles.push(createCar(state.nextEntityId++, state.tickCount + i * 7));
  }
  pushAgentMessage(state, {
    from: 'traffic',
    to: 'coordinator',
    priority: 'ELEVATED',
    subject: 'More Traffic Added',
    body: `+6 cars joined the roads. Active vehicles: ${state.vehicles.length}.`,
  });
}

export function triggerRandomIncident(state: SimulationState): void {
  const candidateEdges = CITY_GRAPH.edges.filter(
    (e) => e.from === 'N5' || e.from === 'N6' || e.from === 'N9' || e.from === 'N10'
  );
  const edge = candidateEdges[state.nextEntityId % candidateEdges.length];
  const fromName = CITY_GRAPH.nodes[edge.from].name;
  const toName = CITY_GRAPH.nodes[edge.to].name;

  state.incidents.push({
    id: `INC-${state.nextEntityId++}`,
    edgeId: edge.id,
    fromNodeId: edge.from,
    toNodeId: edge.to,
    description: `Road congestion between ${fromName} and ${toName}`,
    congestionMultiplier: 2.6,
    remainingSeconds: 20,
  });

  pushAgentMessage(state, {
    from: 'coordinator',
    to: 'all',
    priority: 'ELEVATED',
    subject: `Slowdown on ${edge.from} → ${edge.to}`,
    body: `Road congestion between ${fromName} and ${toName}. A* will route ambulances around it.`,
  });
}

function getSignalColorForDirection(
  sig: TrafficSignalState,
  dir: Direction
): 'GREEN' | 'YELLOW' | 'RED' {
  return dir === 'N' || dir === 'S' ? sig.nsColor : sig.ewColor;
}

function stepVehicles(state: SimulationState, dt: number): void {
  const completedEmergencyIds: string[] = [];

  const edgeGroups: Record<string, Vehicle[]> = {};
  for (const v of state.vehicles) {
    const fromId = v.route[v.routeIndex];
    const toId = v.route[v.routeIndex + 1];
    if (!fromId || !toId) continue;
    const key = `${fromId}->${toId}`;
    if (!edgeGroups[key]) edgeGroups[key] = [];
    edgeGroups[key].push(v);
  }
  for (const list of Object.values(edgeGroups)) {
    list.sort((a, b) => b.progress - a.progress);
  }

  for (const v of state.vehicles) {
    const fromId = v.route[v.routeIndex];
    const toId = v.route[v.routeIndex + 1];
    if (!fromId || !toId) continue;

    const fromNode = CITY_GRAPH.nodes[fromId];
    const toNode = CITY_GRAPH.nodes[toId];
    const edgeKey = `${fromId}->${toId}`;
    const edgeLenPx = getEdgeLengthPx(fromNode, toNode);
    const sig = state.signals[toId];
    const signalColor = getSignalColorForDirection(sig, v.direction);

    const peers = edgeGroups[edgeKey] ?? [];
    const myRank = peers.indexOf(v);
    let blockedByAhead = false;
    if (myRank > 0) {
      const ahead = peers[myRank - 1];
      const gapPx = (ahead.progress - v.progress) * edgeLenPx;
      if (gapPx < 36) {
        blockedByAhead = true;
      }
    }

    const activeIncident = state.incidents.find(
      (inc) => inc.edgeId === edgeKey || (inc.fromNodeId === toId && inc.toNodeId === fromId)
    );

    let blockedBySignal = false;
    if (v.type !== 'ambulance') {
      if (
        (signalColor === 'RED' || signalColor === 'YELLOW') &&
        v.progress >= 0.78 &&
        v.progress <= 0.87
      ) {
        blockedBySignal = true;
      }
    } else {
      // Every ambulance moves concurrently along its own Green Corridor;
      // stop at stop line ONLY if the intersection light is not GREEN (e.g. yielding at a conflict or brief yellow clearance).
      if (signalColor !== 'GREEN' && v.progress >= 0.76 && v.progress <= 0.88) {
        blockedBySignal = true;
      }
    }

    const edgeDensityFactor = Math.max(0.55, 1 - (peers.length - 1) * 0.12);
    const incidentFactor = activeIncident && v.type !== 'ambulance' ? 0.45 : 1.0;
    const corridorClearanceBoost =
      v.type !== 'ambulance' && sig.preemptEmergencyId && signalColor === 'GREEN'
        ? 1.25
        : 1.0;

    if (blockedBySignal || blockedByAhead) {
      v.isStopped = true;
      v.speed = 0;
      v.waitTime += dt;
      v.stopReason = blockedBySignal ? 'signal' : 'spacing';
    } else {
      v.isStopped = false;
      v.stopReason = undefined;
      const targetSpeed =
        v.maxSpeed * edgeDensityFactor * incidentFactor * corridorClearanceBoost;
      v.speed = targetSpeed;
      const deltaProgress = (targetSpeed * dt) / edgeLenPx;
      v.progress += deltaProgress;
    }

    if (v.progress >= 1.0) {
      v.routeIndex += 1;
      v.progress = 0.02;

      if (v.routeIndex >= v.route.length - 1) {
        if (v.type === 'ambulance') {
          if (v.emergencyId) {
            completedEmergencyIds.push(v.emergencyId);
          }
          v.stopReason = 'arrived';
          continue;
        } else if (v.type === 'bus') {
          v.routeIndex = 0;
        } else {
          state.totalVehiclesProcessed += 1;
          const currentEnd = v.route[v.route.length - 1];
          const nextDest =
            CITY_GRAPH.nodeList[(state.nextEntityId++ * 5 + state.tickCount) % CITY_GRAPH.nodeList.length].id;
          const newPath = runBFS(
            CITY_GRAPH,
            currentEnd,
            nextDest === currentEnd ? 'N5' : nextDest
          ).path;
          v.route = newPath.length >= 2 ? newPath : ['N5', 'N6', 'N10'];
          v.routeIndex = 0;
        }
      }

      const nextFrom = CITY_GRAPH.nodes[v.route[v.routeIndex]];
      const nextTo = CITY_GRAPH.nodes[v.route[v.routeIndex + 1]];
      if (nextFrom && nextTo) {
        const nextEdge = CITY_GRAPH.adjacency[nextFrom.id].find(
          (e) => e.to === nextTo.id
        );
        if (nextEdge) v.direction = nextEdge.direction;
      }
    }

    const curFrom = CITY_GRAPH.nodes[v.route[v.routeIndex]];
    const curTo = CITY_GRAPH.nodes[v.route[v.routeIndex + 1]];
    if (curFrom && curTo) {
      const pos = getLanePosition(
        curFrom,
        curTo,
        Math.min(1, Math.max(0, v.progress)),
        v.type === 'ambulance' ? -2 : 0
      );
      v.x = pos.x;
      v.y = pos.y;
      v.angle = pos.angle;
    }
  }

  for (const emg of state.emergencies) {
    emg.elapsedSeconds = Number((state.simTime - emg.startedAtSimTime).toFixed(1));
  }

  if (completedEmergencyIds.length > 0) {
    const remainingEmergencies = [];
    for (const emg of state.emergencies) {
      if (completedEmergencyIds.includes(emg.id)) {
        emg.status = 'COMPLETED';
        emg.completedAtSimTime = Number(state.simTime.toFixed(1));
        emg.elapsedSeconds = Number(
          (emg.completedAtSimTime - emg.startedAtSimTime).toFixed(1)
        );
        state.completedEmergencies = [emg, ...state.completedEmergencies];
        state.totalVehiclesProcessed += 1;

        pushAgentMessage(state, {
          from: 'emergency',
          to: 'coordinator',
          priority: 'ROUTINE',
          subject: `Hospital Arrival (${emg.ambulanceId})`,
          body: `${emg.ambulanceId} (${emg.priority}) reached ${emg.hospitalName} in ${emg.elapsedSeconds}s (${emg.routeDistanceMeters}m).`,
        });
      } else {
        remainingEmergencies.push(emg);
      }
    }
    state.emergencies = remainingEmergencies;
    state.vehicles = state.vehicles.filter((v) => v.stopReason !== 'arrived');

    // Clear stale preemption flags before re-evaluating next waiting emergency
    for (const sig of Object.values(state.signals)) {
      if (sig.preemptEmergencyId && completedEmergencyIds.includes(sig.preemptEmergencyId)) {
        sig.preemptedFor = null;
        sig.preemptEmergencyId = null;
      }
    }

    if (state.emergencies.length > 0) {
      evaluateEmergencyPriority(state);
    } else {
      state.prioritizedEmergencyId = null;
      state.greenCorridorNodes = [];
      state.intersectionConflicts = [];
      state.agents.emergency.status = 'ACTIVE';
      state.agents.coordinator.status = 'COORDINATING';
      state.agents.coordinator.lastObservation = 'All active emergencies resolved.';
      state.agents.coordinator.lastAction = 'Green Corridor released; normal traffic flow resumed.';

      pushAgentMessage(state, {
        from: 'coordinator',
        to: 'traffic',
        priority: 'ROUTINE',
        subject: 'Resume Normal Signals',
        body: 'All ambulances arrived safely. Returning all intersection lights to normal Q-Learning control.',
      });
      pushExplainableDecision(state, {
        agentId: 'coordinator',
        agentName: 'Central Coordination Agent',
        observation: 'All active ambulances have reached their destination hospitals.',
        problem: 'Emergency corridors no longer needed.',
        algorithm: 'Multi-Agent Priority Coordination',
        decision: 'Released Green Corridor signal overrides and restored normal traffic control.',
        reason: 'Zero waiting emergencies remain in queue.',
        outcome: 'All intersections returned to adaptive Q-Learning control.',
      });
    }
  }
}

export function recordAnalyticsSample(state: SimulationState): void {
  const totalVehicles = state.vehicles.length || 1;
  const stoppedVehicles = state.vehicles.filter((v) => v.isStopped).length;
  const avgWait =
    state.vehicles.reduce((sum, v) => sum + v.waitTime, 0) / totalVehicles;
  const densityPct = Math.min(
    100,
    Math.round((state.vehicles.length / 40) * 100)
  );
  const flowEfficiencyPct = Math.max(
    25,
    Math.min(99, Math.round(100 - (stoppedVehicles / totalVehicles) * 75))
  );

  const emgCompleted = state.completedEmergencies;
  const emergencyResponseAvg =
    emgCompleted.length > 0
      ? Number(
          (
            emgCompleted.reduce((s, e) => s + e.elapsedSeconds, 0) /
            emgCompleted.length
          ).toFixed(1)
        )
      : state.emergencies[0]?.elapsedSeconds ?? 0;

  state.agents.traffic.efficiencyScore = flowEfficiencyPct;
  state.agents.coordinator.efficiencyScore = Math.round(
    (flowEfficiencyPct + state.agents.emergency.efficiencyScore) / 2
  );

  const mins = Math.floor(state.simTime / 60);
  const secs = Math.floor(state.simTime % 60);
  const label = `${mins}:${secs.toString().padStart(2, '0')}`;

  const point: AnalyticsPoint = {
    simTime: Number(state.simTime.toFixed(1)),
    label,
    activeVehicles: state.vehicles.length,
    trafficDensityPct: densityPct,
    avgWaitSeconds: Number(avgWait.toFixed(1)),
    throughput: state.totalVehiclesProcessed,
    emergencyResponseAvg,
    completedEmergencies: emgCompleted.length,
    qRewardAvg: state.qLearning.recentRewardAvg,
    flowEfficiencyPct,
  };

  state.analytics = [...state.analytics.slice(-35), point];
}

export function startDemoMode(state: SimulationState): void {
  applyScenarioPreset(state, 'Normal City');
  state.running = true;
  state.speedMultiplier = 2;
  state.demo = {
    active: true,
    paused: false,
    stepIndex: 0,
    stepElapsed: 0,
    completed: false,
    steps: DEMO_STEPS,
  };
  pushAgentMessage(state, {
    from: 'coordinator',
    to: 'all',
    priority: 'ELEVATED',
    subject: 'Live Demo Started',
    body: 'Step 1: Normal traffic moving across the city under Q-Learning signal control.',
  });
}

function stepDemoMode(state: SimulationState, dt: number): void {
  if (!state.demo.active || state.demo.paused || state.demo.completed) return;

  state.demo.stepElapsed += dt;
  const currentStep = state.demo.steps[state.demo.stepIndex];
  if (!currentStep) return;

  const advanceStep = () => {
    state.demo.stepIndex += 1;
    state.demo.stepElapsed = 0;
    const next = state.demo.steps[state.demo.stepIndex];
    if (!next) {
      state.demo.completed = true;
      state.demo.active = false;
      return;
    }

    if (next.id === 'emergency') {
      dispatchEmergency(state, 'N12', 'CRITICAL', 'N3');
    } else if (next.id === 'coordination') {
      pushAgentMessage(state, {
        from: 'coordinator',
        to: 'traffic',
        priority: 'CRITICAL',
        subject: 'Demo Step 3: Corridor Priority Sync',
        body: 'Coordinator and Traffic Agent actively holding GREEN signals ahead of the ambulance.',
      });
    } else if (next.id === 'report') {
      state.demo.completed = true;
      state.demo.active = false;
    }
  };

  if (currentStep.id === 'transit') {
    if (state.emergencies.length === 0 && state.demo.stepElapsed >= 0.6) {
      advanceStep();
      return;
    }
  }

  if (state.demo.stepElapsed >= currentStep.durationSeconds) {
    advanceStep();
  }
}

export function stepSimulation(state: SimulationState, rawDt: number): void {
  if (!state.running) return;

  const dt = Math.min(0.15, rawDt) * state.speedMultiplier;
  state.simTime += dt;
  state.tickCount += 1;

  state.incidents = state.incidents
    .map((inc) => ({ ...inc, remainingSeconds: inc.remainingSeconds - dt }))
    .filter((inc) => inc.remainingSeconds > 0);

  const shouldSampleAnalytics = state.tickCount % 18 === 0;

  stepTrafficManagementAgent(state, dt, state.tickCount % 32 === 0);
  stepVehicles(state, dt);

  if (shouldSampleAnalytics) {
    recordAnalyticsSample(state);
  }

  stepDemoMode(state, dt);
}

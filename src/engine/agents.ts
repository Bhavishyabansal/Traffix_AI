import {
  encodeTrafficState,
  runAStar,
  selectQAction,
  updateQTable,
  WaitCategory,
} from './algorithms';
import { CITY_GRAPH, HOSPITAL_NODE_IDS, getEdgeLengthPx } from './graph';
import {
  AgentId,
  AgentMessage,
  AgentPerformance,
  Direction,
  EmergencyIncident,
  EmergencyPriority,
  ExplainableDecision,
  IntersectionConflict,
  PriorityNotification,
  QAction,
  SimulationState,
  TrafficDensityLevel,
  TrafficSignalState,
} from './types';

export const AMBULANCE_ROUTE_COLORS = [
  '#4169E1', // Royal Blue
  '#8B5CF6', // Purple
  '#F59E0B', // Amber
  '#0284C7', // Sky Blue
  '#EC4899', // Rose
];

export const PRIORITY_WEIGHT: Record<EmergencyPriority, number> = {
  CRITICAL: 3,
  HIGH: 2,
  NORMAL: 1,
};

export interface RuleDefinition {
  id: string;
  agent: 'Traffic Management Agent' | 'Emergency Response Agent' | 'Central Coordination Agent';
  condition: string;
  action: string;
  priority: 'CRITICAL' | 'HIGH' | 'STANDARD';
}

export const SYSTEM_RULES: RuleDefinition[] = [
  {
    id: 'EMG-01',
    agent: 'Emergency Response Agent',
    condition: 'IF an emergency is triggered at any city intersection',
    action: 'THEN run A* search (f = g + h) to Metro General Hospital and dispatch ambulance',
    priority: 'CRITICAL',
  },
  {
    id: 'CRD-01',
    agent: 'Central Coordination Agent',
    condition: 'IF Emergency Agent calculates an active ambulance route',
    action: 'THEN notify Traffic Management Agent to clear signals along every route node',
    priority: 'CRITICAL',
  },
  {
    id: 'TRF-01',
    agent: 'Traffic Management Agent',
    condition: 'IF ambulance approaches a signalized intersection',
    action: 'THEN switch ambulance axis to GREEN safely via short YELLOW transition',
    priority: 'HIGH',
  },
  {
    id: 'TRF-02',
    agent: 'Traffic Management Agent',
    condition: 'IF opposing queue builds up during normal operation',
    action: 'THEN use Tabular Q-Learning to switch or extend green phase and minimize wait time',
    priority: 'STANDARD',
  },
];

export function createInitialAgents(): Record<AgentId, AgentPerformance> {
  return {
    traffic: {
      id: 'traffic',
      name: 'Traffic Management Agent',
      role: 'Controls traffic lights using Q-Learning and clears green waves for ambulances.',
      technique: 'Tabular Q-Learning (RL)',
      status: 'ACTIVE',
      decisionsCount: 0,
      messagesSent: 0,
      lastObservation: 'Monitoring 16 signalized intersections.',
      lastAction: 'Running balanced N-S and E-W signal timing.',
      efficiencyScore: 92,
    },
    emergency: {
      id: 'emergency',
      name: 'Emergency Response Agent',
      role: 'Calculates the fastest A* route from emergency location to the hospital.',
      technique: 'A* Shortest-Path Search',
      status: 'ACTIVE',
      decisionsCount: 0,
      messagesSent: 0,
      lastObservation: 'Standing by for emergency dispatch requests.',
      lastAction: 'Hospital node N3 (Metro General) indexed on road graph.',
      efficiencyScore: 98,
    },
    coordinator: {
      id: 'coordinator',
      name: 'Central Coordination Agent',
      role: 'Connects Emergency and Traffic agents to prioritize the ambulance corridor.',
      technique: 'Multi-Agent Message Coordinator',
      status: 'COORDINATING',
      decisionsCount: 0,
      messagesSent: 0,
      lastObservation: 'Synchronizing Emergency and Traffic agents.',
      lastAction: 'Maintaining normal city traffic flow.',
      efficiencyScore: 95,
    },
  };
}

export function pushAgentMessage(
  state: SimulationState,
  msg: Omit<AgentMessage, 'id' | 'simTime'>
): void {
  const id = `MSG-${state.nextEntityId++}`;
  const full: AgentMessage = {
    ...msg,
    id,
    simTime: Number(state.simTime.toFixed(1)),
  };
  state.messages = [full, ...state.messages].slice(0, 50);
  if (state.agents[msg.from]) {
    state.agents[msg.from].messagesSent += 1;
  }
}

export function pushExplainableDecision(
  state: SimulationState,
  dec: Omit<ExplainableDecision, 'id' | 'simTime'>
): void {
  const id = `DEC-${state.nextEntityId++}`;
  const full: ExplainableDecision = {
    ...dec,
    id,
    simTime: Number(state.simTime.toFixed(1)),
  };
  state.decisions = [full, ...state.decisions].slice(0, 30);
  if (state.agents[dec.agentId]) {
    state.agents[dec.agentId].decisionsCount += 1;
    state.agents[dec.agentId].lastObservation = dec.observation;
    state.agents[dec.agentId].lastAction = dec.decision;
  }
}

/**
 * Derive live weighted edge costs factoring traffic density and any active road incidents.
 */
export function computeLiveEdgeWeights(state: SimulationState): Record<string, number> {
  const weights: Record<string, number> = {};

  for (const edge of CITY_GRAPH.edges) {
    let vehicleLoad = 0;
    for (const v of state.vehicles) {
      const fromId = v.route[v.routeIndex];
      const toId = v.route[v.routeIndex + 1];
      if (fromId === edge.from && toId === edge.to) {
        vehicleLoad += v.isStopped ? 1.6 : 0.8;
      }
    }

    let incidentMult = 1;
    for (const inc of state.incidents) {
      if (inc.edgeId === edge.id || (inc.fromNodeId === edge.to && inc.toNodeId === edge.from)) {
        incidentMult = Math.max(incidentMult, inc.congestionMultiplier);
      }
    }

    weights[edge.id] = Math.round(
      edge.baseWeight * (1 + vehicleLoad * 0.18) * incidentMult
    );
  }

  return weights;
}

/**
 * Safety invariant helper: derives safe signal colors strictly from phase.
 */
export function applySignalColorsFromPhase(sig: TrafficSignalState): void {
  switch (sig.phase) {
    case 'NS_GREEN':
      sig.nsColor = 'GREEN';
      sig.ewColor = 'RED';
      break;
    case 'NS_YELLOW':
      sig.nsColor = 'YELLOW';
      sig.ewColor = 'RED';
      break;
    case 'EW_GREEN':
      sig.nsColor = 'RED';
      sig.ewColor = 'GREEN';
      break;
    case 'EW_YELLOW':
      sig.nsColor = 'RED';
      sig.ewColor = 'YELLOW';
      break;
  }
}

export function transitionSignalAxis(
  sig: TrafficSignalState,
  targetAxis: 'NS' | 'EW'
): boolean {
  if (targetAxis === 'NS') {
    if (sig.phase === 'NS_GREEN' || sig.phase === 'NS_YELLOW') return false;
    if (sig.phase === 'EW_GREEN') {
      sig.phase = 'EW_YELLOW';
      sig.timer = 0;
      applySignalColorsFromPhase(sig);
      return true;
    }
  } else {
    if (sig.phase === 'EW_GREEN' || sig.phase === 'EW_YELLOW') return false;
    if (sig.phase === 'NS_GREEN') {
      sig.phase = 'NS_YELLOW';
      sig.timer = 0;
      applySignalColorsFromPhase(sig);
      return true;
    }
  }
  return false;
}

interface CorridorApproachRequest {
  nodeId: string;
  axis: 'NS' | 'EW';
  emergencyId: string;
  ambulanceId: string;
  priority: EmergencyPriority;
  arrivalEtaAtNode: number;
  alreadyCommitted: boolean;
}

/**
 * Coordinates independent Green Corridors for ALL active ambulances simultaneously.
 * Detects conflicting approaches at shared intersections and arbitrates by
 * (1) already-crossing safety, (2) emergency severity, (3) earliest arrival ETA at that node.
 */
export function coordinateMultiAmbulanceCorridors(
  state: SimulationState
): Record<string, { axis: 'NS' | 'EW'; emergencyId: string }> {
  const requestsByNode: Record<string, CorridorApproachRequest[]> = {};

  for (const emg of state.emergencies) {
    const amb = state.vehicles.find(
      (v) => v.type === 'ambulance' && v.emergencyId === emg.id
    );
    if (!amb) continue;

    const nextIdx = amb.routeIndex + 1;
    const lookaheadEnd = Math.min(amb.route.length, nextIdx + 2);
    let distPx = 0;

    for (let look = nextIdx; look < lookaheadEnd; look++) {
      const targetNode = amb.route[look];
      const prevNode = amb.route[look - 1];
      if (!targetNode || !prevNode) continue;

      const nA = CITY_GRAPH.nodes[prevNode];
      const nB = CITY_GRAPH.nodes[targetNode];
      const edge = CITY_GRAPH.adjacency[prevNode]?.find((e) => e.to === targetNode);
      if (!nA || !nB || !edge) continue;

      const segLen = getEdgeLengthPx(nA, nB);
      distPx += look === nextIdx ? Math.max(0, 1 - amb.progress) * segLen : segLen;
      const arrivalEtaAtNode = distPx / Math.max(1, amb.maxSpeed);

      const axis: 'NS' | 'EW' =
        edge.direction === 'N' || edge.direction === 'S' ? 'NS' : 'EW';
      const sig = state.signals[targetNode];
      const currentAxisGreen =
        sig &&
        ((axis === 'NS' && sig.nsColor === 'GREEN') ||
          (axis === 'EW' && sig.ewColor === 'GREEN'));

      const alreadyCommitted =
        look === nextIdx && amb.progress >= 0.76 && Boolean(currentAxisGreen);

      if (!requestsByNode[targetNode]) requestsByNode[targetNode] = [];
      requestsByNode[targetNode].push({
        nodeId: targetNode,
        axis,
        emergencyId: emg.id,
        ambulanceId: emg.ambulanceId,
        priority: emg.priority,
        arrivalEtaAtNode,
        alreadyCommitted,
      });
    }
  }

  const emergencyPreemptAxis: Record<string, { axis: 'NS' | 'EW'; emergencyId: string }> = {};
  const nextConflicts: IntersectionConflict[] = [];
  const yieldingAtNode: Record<string, string> = {};
  const prevConflictByNode: Record<string, IntersectionConflict> = {};
  for (const c of state.intersectionConflicts) {
    prevConflictByNode[c.nodeId] = c;
  }

  for (const [nodeId, reqs] of Object.entries(requestsByNode)) {
    const ranked = [...reqs].sort((a, b) => {
      if (a.alreadyCommitted !== b.alreadyCommitted) {
        return a.alreadyCommitted ? -1 : 1;
      }
      const prioDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (prioDiff !== 0) return prioDiff;
      const etaDiff = a.arrivalEtaAtNode - b.arrivalEtaAtNode;
      if (Math.abs(etaDiff) > 0.05) return etaDiff;
      return a.emergencyId.localeCompare(b.emergencyId);
    });

    const winner = ranked[0];
    emergencyPreemptAxis[nodeId] = {
      axis: winner.axis,
      emergencyId: winner.emergencyId,
    };

    const conflictingYielders = ranked.filter((r) => r.axis !== winner.axis);
    if (conflictingYielders.length > 0) {
      const nodeMeta = CITY_GRAPH.nodes[nodeId];
      const conflict: IntersectionConflict = {
        nodeId,
        nodeName: nodeMeta?.name ?? nodeId,
        winnerEmergencyId: winner.emergencyId,
        winnerAmbulanceId: winner.ambulanceId,
        winnerPriority: winner.priority,
        winnerAxis: winner.axis,
        yieldingEmergencyIds: conflictingYielders.map((y) => y.emergencyId),
        yieldingAmbulanceIds: conflictingYielders.map((y) => y.ambulanceId),
        detectedAtSimTime:
          prevConflictByNode[nodeId]?.winnerEmergencyId === winner.emergencyId
            ? prevConflictByNode[nodeId].detectedAtSimTime
            : Number(state.simTime.toFixed(1)),
      };
      nextConflicts.push(conflict);

      for (const y of conflictingYielders) {
        yieldingAtNode[y.emergencyId] = nodeId;
      }

      const prev = prevConflictByNode[nodeId];
      if (!prev || prev.winnerEmergencyId !== winner.emergencyId) {
        const yNames = conflictingYielders
          .map((y) => `${y.ambulanceId} (${y.priority})`)
          .join(', ');
        const notifTitle = `Conflict at ${nodeId}: ${winner.ambulanceId} (${winner.priority}) Prioritized`;
        const notifBody = `Conflicting directions at ${conflict.nodeName} (${nodeId}). ${winner.ambulanceId} granted GREEN (${winner.axis}); ${yNames} yielding briefly.`;

        state.priorityNotifications = [
          {
            id: `NOTIF-${state.nextEntityId++}`,
            simTime: Number(state.simTime.toFixed(1)),
            title: notifTitle,
            message: notifBody,
            ambulanceId: winner.ambulanceId,
            priority: winner.priority,
          },
          ...state.priorityNotifications,
        ].slice(0, 8);

        pushAgentMessage(state, {
          from: 'coordinator',
          to: 'traffic',
          priority: 'CRITICAL',
          subject: notifTitle,
          body: notifBody,
        });

        pushExplainableDecision(state, {
          agentId: 'coordinator',
          agentName: 'Central Coordination Agent',
          observation: `Conflict detected at ${conflict.nodeName} (${nodeId}) between ${winner.ambulanceId} (${winner.axis}) and ${yNames}.`,
          problem: 'Conflicting directions cannot hold GREEN lights simultaneously.',
          algorithm: 'Intersection Conflict Arbiter (Severity + Arrival ETA)',
          decision: `Granted GREEN to ${winner.ambulanceId} (${winner.priority}) while safely holding cross traffic RED.`,
          reason: 'Higher emergency severity wins first; earliest intersection arrival ETA breaks ties.',
          outcome: `${winner.ambulanceId} crosses ${nodeId} first; ${yNames} receives priority immediately after clear.`,
        });
      }
    }
  }

  // Notify when a yielding ambulance immediately receives intersection priority after conflict clears
  for (const prev of state.intersectionConflicts) {
    for (let idx = 0; idx < prev.yieldingEmergencyIds.length; idx++) {
      const yId = prev.yieldingEmergencyIds[idx];
      const yAmbId = prev.yieldingAmbulanceIds[idx];
      const stillActive = state.emergencies.find((e) => e.id === yId);
      if (stillActive && yieldingAtNode[yId] !== prev.nodeId) {
        // Check that yId now holds preemption or already passed prev.nodeId cleanly
        const preemptedForY = emergencyPreemptAxis[prev.nodeId]?.emergencyId === yId;
        if (preemptedForY) {
          const title = `Intersection Priority: ${yAmbId} Cleared at ${prev.nodeId}`;
          const message = `${prev.winnerAmbulanceId} cleared ${prev.nodeName} (${prev.nodeId}); GREEN corridor immediately switched to ${yAmbId}.`;
          state.priorityNotifications = [
            {
              id: `NOTIF-${state.nextEntityId++}`,
              simTime: Number(state.simTime.toFixed(1)),
              title,
              message,
              ambulanceId: yAmbId,
              priority: stillActive.priority,
            },
            ...state.priorityNotifications,
          ].slice(0, 8);

          pushAgentMessage(state, {
            from: 'traffic',
            to: 'coordinator',
            priority: 'ELEVATED',
            subject: title,
            body: message,
          });
        }
      }
    }
  }

  state.intersectionConflicts = nextConflicts;
  state.greenCorridorNodes = Object.keys(emergencyPreemptAxis);

  for (const emg of state.emergencies) {
    const amb = state.vehicles.find(
      (v) => v.type === 'ambulance' && v.emergencyId === emg.id
    );
    const conflictNode = yieldingAtNode[emg.id];
    const atConflictingApproach =
      Boolean(conflictNode) &&
      amb &&
      amb.route[amb.routeIndex + 1] === conflictNode &&
      amb.progress >= 0.65;

    if (atConflictingApproach) {
      emg.status = 'YIELDING';
      emg.conflictNodeId = conflictNode;
      emg.isPrioritized = false;
    } else {
      emg.status = 'EN_ROUTE';
      emg.conflictNodeId = conflictNode;
      emg.isPrioritized = true;
    }
  }

  return emergencyPreemptAxis;
}

/**
 * AGENT 1: Traffic Management Agent (Tabular Q-Learning + Concurrent Green Corridors)
 */
export function stepTrafficManagementAgent(
  state: SimulationState,
  dt: number,
  logDecision: boolean
): void {
  const YELLOW_DURATION = 1.0;
  const MIN_GREEN_DURATION = 3.5;

  const emergencyPreemptAxis = coordinateMultiAmbulanceCorridors(state);

  let highestCongestionNode: TrafficSignalState | null = null;
  let maxQueueTotal = -1;

  for (const node of CITY_GRAPH.nodeList) {
    const sig = state.signals[node.id];
    sig.timer += dt;

    let qNS = 0;
    let qEW = 0;
    let waitSum = 0;
    let waitCount = 0;

    for (const v of state.vehicles) {
      const targetId = v.route[v.routeIndex + 1];
      if (targetId === node.id && v.progress > 0.45) {
        const isNS = v.direction === 'N' || v.direction === 'S';
        if (v.isStopped || v.speed < v.maxSpeed * 0.5) {
          if (isNS) qNS++;
          else qEW++;
        }
        waitSum += v.waitTime;
        waitCount++;
      }
    }

    sig.queueNS = qNS;
    sig.queueEW = qEW;
    sig.avgWaitAtNode = waitCount > 0 ? Number((waitSum / waitCount).toFixed(1)) : 0;

    if (qNS + qEW > maxQueueTotal) {
      maxQueueTotal = qNS + qEW;
      highestCongestionNode = sig;
    }

    if (sig.phase === 'NS_YELLOW' && sig.timer >= YELLOW_DURATION) {
      sig.phase = 'EW_GREEN';
      sig.timer = 0;
      applySignalColorsFromPhase(sig);
      continue;
    }
    if (sig.phase === 'EW_YELLOW' && sig.timer >= YELLOW_DURATION) {
      sig.phase = 'NS_GREEN';
      sig.timer = 0;
      applySignalColorsFromPhase(sig);
      continue;
    }

    const preempt = emergencyPreemptAxis[node.id];
    if (preempt) {
      sig.preemptedFor = preempt.axis === 'NS' ? 'N' : 'E';
      sig.preemptEmergencyId = preempt.emergencyId;
      sig.lastAction = 'PRIORITIZE_EMERGENCY';

      if (preempt.axis === 'NS' && sig.phase === 'EW_GREEN') {
        transitionSignalAxis(sig, 'NS');
      } else if (preempt.axis === 'EW' && sig.phase === 'NS_GREEN') {
        transitionSignalAxis(sig, 'EW');
      }
      applySignalColorsFromPhase(sig);
      continue;
    } else {
      sig.preemptedFor = null;
      sig.preemptEmergencyId = null;
    }

    if (
      (sig.phase === 'NS_GREEN' || sig.phase === 'EW_GREEN') &&
      sig.timer >= MIN_GREEN_DURATION
    ) {
      const currentAxis: 'NS' | 'EW' = sig.phase === 'NS_GREEN' ? 'NS' : 'EW';
      const totalQ = qNS + qEW;
      const density: TrafficDensityLevel =
        totalQ >= 4 ? 'High' : totalQ >= 2 ? 'Medium' : 'Low';
      const opposingQ = currentAxis === 'NS' ? qEW : qNS;
      const activeQ = currentAxis === 'NS' ? qNS : qEW;
      const waitCategory: WaitCategory =
        opposingQ >= 3 ? 'Long' : opposingQ >= 1 ? 'Medium' : 'Short';

      const sKey = encodeTrafficState({
        density,
        phase: currentAxis,
        emergency: false,
        waitCategory,
      });

      const action: QAction = selectQAction(state.qLearning, sKey, false);

      let reward = 0;
      if (action === 'SWITCH_PHASE') {
        reward = opposingQ > activeQ ? 2.8 + (opposingQ - activeQ) * 0.6 : -1.4;
        if (sig.timer > 11 && opposingQ > 0) reward += 1.2;
        transitionSignalAxis(sig, currentAxis === 'NS' ? 'EW' : 'NS');
      } else if (action === 'EXTEND_GREEN') {
        reward = activeQ >= opposingQ && activeQ > 0 ? 2.4 : -1.2;
        sig.timer = Math.max(0, sig.timer - 2.0);
      } else {
        reward = opposingQ === 0 ? 1.6 : -0.7 * opposingQ;
      }

      const updatedPhase = sig.phase as string;
      const nextAxis =
        updatedPhase === 'NS_GREEN' || updatedPhase === 'NS_YELLOW' ? 'NS' : 'EW';
      const nextKey = encodeTrafficState({
        density,
        phase: nextAxis,
        emergency: false,
        waitCategory,
      });

      state.qLearning = updateQTable(state.qLearning, sKey, action, reward, nextKey);
      sig.lastAction = action;
      sig.lastReward = Number(reward.toFixed(2));
    }

    if (
      (sig.phase === 'NS_GREEN' || sig.phase === 'EW_GREEN') &&
      sig.timer >= 14
    ) {
      transitionSignalAxis(sig, sig.phase === 'NS_GREEN' ? 'EW' : 'NS');
    }

    applySignalColorsFromPhase(sig);
  }

  state.agents.traffic.status =
    Object.keys(emergencyPreemptAxis).length > 0
      ? 'PRIORITY_MODE'
      : state.preset === 'AI Learning Mode'
      ? 'LEARNING'
      : 'ACTIVE';

  if (logDecision && highestCongestionNode) {
    const nodeMeta = CITY_GRAPH.nodes[highestCongestionNode.nodeId];
    const totalQ = highestCongestionNode.queueNS + highestCongestionNode.queueEW;
    const actionLabel =
      highestCongestionNode.lastAction === 'SWITCH_PHASE'
        ? 'Switch signal phase to clear waiting vehicles'
        : highestCongestionNode.lastAction === 'EXTEND_GREEN'
        ? 'Extend active green phase for busy lane'
        : highestCongestionNode.lastAction === 'PRIORITIZE_EMERGENCY'
        ? 'Hold green wave for ambulance corridor'
        : 'Keep current green signal phase';

    pushExplainableDecision(state, {
      agentId: 'traffic',
      agentName: 'Traffic Management Agent',
      observation: `Observed ${totalQ} queued vehicles at ${nodeMeta.name} (${highestCongestionNode.nodeId}).`,
      problem:
        totalQ >= 3
          ? 'Vehicles waiting on cross street.'
          : 'Routine traffic signal optimization.',
      algorithm: 'Tabular Q-Learning',
      decision: actionLabel,
      reason: `Selected ${highestCongestionNode.lastAction} based on highest learned Q-value (reward ${highestCongestionNode.lastReward >= 0 ? '+' : ''}${highestCongestionNode.lastReward}).`,
      outcome: `Q-table updated (#${state.qLearning.totalUpdates}) safely without conflicting green lights.`,
    });
  }
}

export function getRemainingEtaSeconds(
  state: SimulationState,
  emg: EmergencyIncident
): number {
  const amb = state.vehicles.find(
    (v) => v.type === 'ambulance' && v.emergencyId === emg.id
  );
  if (!amb || emg.route.length <= 1) return emg.estimatedEtaSeconds;
  const totalSegments = emg.route.length - 1;
  const completedSegments = amb.routeIndex + Math.min(1, Math.max(0, amb.progress));
  const remainingFraction = Math.max(0.05, (totalSegments - completedSegments) / totalSegments);
  return Number((emg.estimatedEtaSeconds * remainingFraction).toFixed(1));
}

export function computeEmergencyPriorityScore(
  state: SimulationState,
  emg: EmergencyIncident
): number {
  const severityBase = PRIORITY_WEIGHT[emg.priority] * 10000;
  const remainingEta = getRemainingEtaSeconds(state, emg);
  const etaBonus = Math.max(0, 1000 - remainingEta * 20);
  return severityBase + etaBonus;
}

export function evaluateEmergencyPriority(
  state: SimulationState,
  customNotification?: {
    title: string;
    message: string;
    ambulanceId: string;
    priority: EmergencyPriority;
  }
): EmergencyIncident | null {
  if (state.emergencies.length === 0) {
    state.prioritizedEmergencyId = null;
    state.greenCorridorNodes = [];
    state.intersectionConflicts = [];
    state.agents.emergency.status = 'ACTIVE';
    state.agents.coordinator.status = 'COORDINATING';
    return null;
  }

  const ranked = [...state.emergencies].sort((a, b) => {
    const scoreDiff =
      computeEmergencyPriorityScore(state, b) - computeEmergencyPriorityScore(state, a);
    if (Math.abs(scoreDiff) > 0.01) return scoreDiff;
    return a.startedAtSimTime - b.startedAtSimTime;
  });

  const lead = ranked[0];
  state.prioritizedEmergencyId = lead.id;

  // All ambulances operate concurrently on independent Green Corridors;
  // only yield briefly if detected in an intersection conflict.
  coordinateMultiAmbulanceCorridors(state);

  if (customNotification) {
    state.priorityNotifications = [
      {
        id: `NOTIF-${state.nextEntityId++}`,
        simTime: Number(state.simTime.toFixed(1)),
        title: customNotification.title,
        message: customNotification.message,
        ambulanceId: customNotification.ambulanceId,
        priority: customNotification.priority,
      },
      ...state.priorityNotifications,
    ].slice(0, 8);
  }

  state.agents.emergency.status = 'PRIORITY_MODE';
  state.agents.coordinator.status = 'PRIORITY_MODE';
  state.agents.coordinator.lastObservation = `Coordinating ${state.emergencies.length} simultaneous ambulance corridor(s).`;
  state.agents.coordinator.lastAction =
    state.intersectionConflicts.length > 0
      ? `Resolved ${state.intersectionConflicts.length} intersection conflict(s) safely; all non-conflicting corridors moving.`
      : `Independent Green Corridors active for ${state.emergencies.map((e) => e.ambulanceId).join(', ')}.`;

  return lead;
}

/**
 * AGENT 2: Emergency Response Agent (A* Weighted Search + Multi-Ambulance Dispatch)
 */
export function dispatchEmergency(
  state: SimulationState,
  requestedOriginId?: string,
  priority: EmergencyPriority = 'HIGH',
  requestedHospitalId?: string
): EmergencyIncident {
  const weights = computeLiveEdgeWeights(state);

  const preferredSpreadOrigins = [
    'N12', 'N0', 'N8', 'N14', 'N4', 'N1', 'N13', 'N6', 'N10', 'N2', 'N9', 'N5', 'N7', 'N11',
  ].filter((id) => CITY_GRAPH.nodes[id] && !CITY_GRAPH.nodes[id].isHospital);

  const occupiedStartNodes = new Set<string>();
  for (const emg of state.emergencies) {
    occupiedStartNodes.add(emg.originNodeId);
    const amb = state.vehicles.find((v) => v.type === 'ambulance' && v.emergencyId === emg.id);
    if (amb && amb.routeIndex === 0 && amb.progress < 0.35) {
      occupiedStartNodes.add(amb.route[0]);
    }
  }
  const freeOrigin = preferredSpreadOrigins.find((id) => !occupiedStartNodes.has(id));

  const originNodeId =
    requestedOriginId && CITY_GRAPH.nodes[requestedOriginId]
      ? requestedOriginId
      : freeOrigin ?? preferredSpreadOrigins[state.nextEntityId % preferredSpreadOrigins.length];

  let bestHospitalId = HOSPITAL_NODE_IDS[0];
  let bestResult = runAStar(CITY_GRAPH, originNodeId, bestHospitalId, weights);

  if (
    requestedHospitalId &&
    HOSPITAL_NODE_IDS.includes(requestedHospitalId) &&
    requestedHospitalId !== originNodeId
  ) {
    bestHospitalId = requestedHospitalId;
    bestResult = runAStar(CITY_GRAPH, originNodeId, bestHospitalId, weights);
  } else {
    // Pick nearest reachable hospital by A* cost
    let minCost = Infinity;
    for (const hId of HOSPITAL_NODE_IDS) {
      if (hId === originNodeId) continue;
      const candidate = runAStar(CITY_GRAPH, originNodeId, hId, weights);
      if (candidate.found && candidate.totalCost < minCost) {
        minCost = candidate.totalCost;
        bestHospitalId = hId;
        bestResult = candidate;
      }
    }
  }

  const originNode = CITY_GRAPH.nodes[originNodeId];
  const hospitalNode = CITY_GRAPH.nodes[bestHospitalId];
  const emergencyId = `EMG-${state.nextEntityId++}`;
  const ambulanceId = `AMB-${state.nextEntityId++}`;

  let routeDistanceMeters = 0;
  for (let i = 0; i < bestResult.path.length - 1; i++) {
    const edge = CITY_GRAPH.adjacency[bestResult.path[i]]?.find(
      (e) => e.to === bestResult.path[i + 1]
    );
    if (edge) routeDistanceMeters += edge.distance;
  }

  const estimatedEtaSeconds = Number(
    Math.max(2.5, routeDistanceMeters / 2.5 / 110).toFixed(1)
  );

  const nextNode = CITY_GRAPH.nodes[bestResult.path[1] ?? bestHospitalId];
  const dx = nextNode.x - originNode.x;
  const dy = nextNode.y - originNode.y;
  const dir: Direction =
    Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N';

  const usedColors = new Set(state.emergencies.map((e) => e.routeColor));
  const routeColor =
    AMBULANCE_ROUTE_COLORS.find((c) => !usedColors.has(c)) ??
    AMBULANCE_ROUTE_COLORS[state.emergencies.length % AMBULANCE_ROUTE_COLORS.length];

  state.vehicles.push({
    id: ambulanceId,
    type: 'ambulance',
    label: ambulanceId,
    route: bestResult.path,
    routeIndex: 0,
    progress: 0.02,
    speed: 110,
    maxSpeed: 110,
    x: originNode.x,
    y: originNode.y,
    angle: Math.atan2(dy, dx),
    direction: dir,
    waitTime: 0,
    isStopped: false,
    emergencyId,
    color: routeColor,
  });

  const incident: EmergencyIncident = {
    id: emergencyId,
    originNodeId,
    originName: originNode.name,
    hospitalNodeId: bestHospitalId,
    hospitalName: hospitalNode.hospitalName ?? hospitalNode.name,
    ambulanceId,
    priority,
    status: 'EN_ROUTE',
    isPrioritized: true,
    routeColor,
    route: bestResult.path,
    exploredNodes: bestResult.exploredOrder,
    openSetSize: bestResult.openSetRemaining.length,
    closedSetSize: bestResult.closedSet.length,
    routeDistanceMeters,
    estimatedEtaSeconds,
    elapsedSeconds: 0,
    startedAtSimTime: Number(state.simTime.toFixed(1)),
    preemptedIntersections: bestResult.path.slice(1),
  };

  state.emergencies.push(incident);

  pushAgentMessage(state, {
    from: 'emergency',
    to: 'coordinator',
    priority: priority === 'CRITICAL' ? 'CRITICAL' : priority === 'HIGH' ? 'ELEVATED' : 'ROUTINE',
    subject: `${ambulanceId} (${priority}) A* Route: ${originNodeId} → ${bestHospitalId}`,
    body: `Calculated independent A* route ${bestResult.path.join(' → ')} (${routeDistanceMeters}m, ETA ${estimatedEtaSeconds}s) to ${incident.hospitalName}.`,
  });

  pushAgentMessage(state, {
    from: 'coordinator',
    to: 'traffic',
    priority: priority === 'CRITICAL' ? 'CRITICAL' : 'ELEVATED',
    subject: `Activate Green Corridor (${ambulanceId})`,
    body: `Coordinating concurrent Green Corridor along ${bestResult.path.slice(1).join(' → ')} for ${ambulanceId} (${priority}).`,
  });

  pushAgentMessage(state, {
    from: 'traffic',
    to: 'coordinator',
    priority: priority === 'CRITICAL' ? 'CRITICAL' : 'ELEVATED',
    subject: `Corridor Active (${ambulanceId})`,
    body: `Signals along ${bestResult.path.slice(1).join(' → ')} prioritizing ${ambulanceId}; non-conflicting ambulances move simultaneously.`,
  });

  pushExplainableDecision(state, {
    agentId: 'emergency',
    agentName: 'Emergency Response Agent',
    observation: `${priority} emergency added at ${originNode.name} (${originNodeId}).`,
    problem: `Need fastest A* route to ${incident.hospitalName} (${bestHospitalId}).`,
    algorithm: 'A* Shortest-Path Search',
    decision: `Dispatched ${ambulanceId} (${priority}) via ${bestResult.path.join(' → ')}.`,
    reason: `Evaluated ${bestResult.exploredOrder.length} intersections using f(n) = g(n) + h(n); ETA ${estimatedEtaSeconds}s.`,
    outcome: `${ambulanceId} started moving immediately with an independent Green Corridor.`,
  });

  evaluateEmergencyPriority(state, {
    title: `Green Corridor Active: ${ambulanceId} (${priority})`,
    message: `Independent Green Corridor active for ${ambulanceId} (${priority}): ${bestResult.path.join(' → ')}.`,
    ambulanceId,
    priority,
  });

  return incident;
}

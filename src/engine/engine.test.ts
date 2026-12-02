import test from 'node:test';
import assert from 'node:assert/strict';
import { CITY_GRAPH, HOSPITAL_NODE_IDS } from './graph';
import {
  createInitialQLearningState,
  encodeTrafficState,
  runAStar,
  runBFS,
  runDFS,
  runStandaloneQLearningEpisodes,
  solveTrafficMDP,
  updateQTable,
} from './algorithms';
import { dispatchEmergency } from './agents';
import { createInitialSimulation, stepSimulation } from './simulation';

test('BFS finds shortest hop path from N0 to N15', () => {
  const res = runBFS(CITY_GRAPH, 'N0', 'N15');
  assert.equal(res.found, true);
  assert.equal(res.path[0], 'N0');
  assert.equal(res.path[res.path.length - 1], 'N15');
  // 4x4 grid Manhattan distance from (0,0) to (3,3) is 6 edges = 7 nodes
  assert.equal(res.path.length, 7);
  assert.ok(res.exploredOrder.length >= 7);
});

test('DFS explores graph and finds valid connected path from N0 to N15', () => {
  const res = runDFS(CITY_GRAPH, 'N0', 'N15');
  assert.equal(res.found, true);
  assert.equal(res.path[0], 'N0');
  assert.equal(res.path[res.path.length - 1], 'N15');
  // Verify every consecutive step is a valid edge
  for (let i = 0; i < res.path.length - 1; i++) {
    const edge = CITY_GRAPH.adjacency[res.path[i]].find(
      (e) => e.to === res.path[i + 1]
    );
    assert.ok(edge, `Missing edge ${res.path[i]} -> ${res.path[i + 1]}`);
  }
});

test('A* computes optimal weighted route and tracks open/closed sets', () => {
  // Penalize N0->N1 heavily so A* avoids N1 and routes via N4
  const weights: Record<string, number> = {
    'N0->N1': 9999,
  };
  const res = runAStar(CITY_GRAPH, 'N0', 'N3', weights);
  assert.equal(res.found, true);
  assert.equal(res.path[0], 'N0');
  assert.equal(res.path[res.path.length - 1], 'N3');
  assert.equal(res.path.includes('N1'), false);
  assert.ok(res.closedSet.length > 0);
});

test('Tabular Q-Learning updates Q-values with positive reward', () => {
  let qState = createInitialQLearningState();
  const s1 = encodeTrafficState({
    density: 'High',
    phase: 'NS',
    emergency: false,
    waitCategory: 'Long',
  });
  const s2 = encodeTrafficState({
    density: 'Medium',
    phase: 'EW',
    emergency: false,
    waitCategory: 'Short',
  });
  const before = qState.qTable[s1].SWITCH_PHASE;
  qState = updateQTable(qState, s1, 'SWITCH_PHASE', 5.0, s2);
  const after = qState.qTable[s1].SWITCH_PHASE;
  assert.ok(after > before);
  assert.equal(qState.totalUpdates, 1);
});

test('Standalone Q-Learning & MDP Value Iteration converge cleanly', () => {
  const rl = runStandaloneQLearningEpisodes(15);
  assert.equal(rl.episodes.length, 15);
  const mdp = solveTrafficMDP(0.85);
  assert.equal(mdp.states.length, 5);
  assert.equal(mdp.policy.Low_Flow, 'Keep_Phase');
  assert.equal(mdp.policy.Gridlock_Risk, 'Switch_Phase');
});

test('Traffic signal safety invariant: N-S and E-W never both GREEN', () => {
  const sim = createInitialSimulation('Heavy Traffic');
  for (let i = 0; i < 120; i++) {
    stepSimulation(sim, 0.1);
    for (const sig of Object.values(sim.signals)) {
      const bothGreen = sig.nsColor === 'GREEN' && sig.ewColor === 'GREEN';
      assert.equal(
        bothGreen,
        false,
        `Unsafe conflict at ${sig.nodeId}: NS=${sig.nsColor}, EW=${sig.ewColor}`
      );
    }
  }
});

test('End-to-end ambulance emergency reaches hospital and records report', () => {
  const sim = createInitialSimulation('Normal City');
  const incident = dispatchEmergency(sim, 'N14');
  assert.equal(incident.status, 'EN_ROUTE');
  assert.ok(HOSPITAL_NODE_IDS.includes(incident.hospitalNodeId));
  assert.ok(incident.route.length >= 2);
  assert.ok(sim.messages.length >= 4);

  // Step simulation up to 35 seconds so ambulance completes route
  for (let i = 0; i < 350; i++) {
    stepSimulation(sim, 0.1);
    if (sim.completedEmergencies.length > 0) break;
  }

  assert.equal(sim.emergencies.length, 0);
  assert.equal(sim.completedEmergencies.length, 1);
  assert.equal(sim.completedEmergencies[0].status, 'COMPLETED');
  assert.ok(sim.completedEmergencies[0].elapsedSeconds > 0);
});

test('Non-conflicting ambulances move simultaneously with independent Green Corridors', () => {
  const sim = createInitialSimulation('Normal City');
  // Shorter NORMAL ambulance on South corridor (N14 -> N15)
  const normalShort = dispatchEmergency(sim, 'N14', 'NORMAL', 'N15');
  // Longer CRITICAL ambulance on North corridor (N0 -> N3)
  const criticalLong = dispatchEmergency(sim, 'N0', 'CRITICAL', 'N3');

  assert.equal(sim.emergencies.length, 2);
  assert.ok(criticalLong.routeDistanceMeters > normalShort.routeDistanceMeters);
  assert.equal(normalShort.status, 'EN_ROUTE');
  assert.equal(criticalLong.status, 'EN_ROUTE');
  assert.equal(sim.intersectionConflicts.length, 0);

  // Step 1.5 seconds and confirm BOTH ambulances have physically progressed along their routes
  for (let i = 0; i < 15; i++) {
    stepSimulation(sim, 0.1);
  }
  const normalVeh = sim.vehicles.find((v) => v.emergencyId === normalShort.id);
  const criticalVeh = sim.vehicles.find((v) => v.emergencyId === criticalLong.id);
  assert.ok(normalVeh || sim.completedEmergencies.some((e) => e.id === normalShort.id));
  assert.ok(criticalVeh);
  assert.ok(criticalVeh.routeIndex > 0 || criticalVeh.progress > 0.2);

  // Step until both complete; shorter non-conflicting ambulance must arrive first without waiting
  for (let i = 0; i < 300; i++) {
    stepSimulation(sim, 0.1);
    if (sim.completedEmergencies.length === 2) break;
  }

  assert.equal(sim.emergencies.length, 0);
  assert.equal(sim.completedEmergencies.length, 2);
  // completedEmergencies is newest-first: [lastCompleted, firstCompleted]
  assert.equal(sim.completedEmergencies[1].id, normalShort.id);
  assert.equal(sim.completedEmergencies[0].id, criticalLong.id);
});

test('Intersection conflict arbitration prioritizes higher severity and hands off immediately', () => {
  const sim = createInitialSimulation('Normal City');
  // Keep intersection approach free of random background traffic interference while testing deterministic crossing at N5
  sim.vehicles = [];
  // Penalize alternate edges by placing congestion incidents so N1->N15 takes N1->N5 (NS) and N4->N3 takes N4->N5 (EW)
  sim.incidents = [
    {
      id: 'INC-TEST-1',
      edgeId: 'N1->N2',
      fromNodeId: 'N1',
      toNodeId: 'N2',
      description: 'Test diversion',
      congestionMultiplier: 10,
      remainingSeconds: 60,
    },
    {
      id: 'INC-TEST-2',
      edgeId: 'N4->N0',
      fromNodeId: 'N4',
      toNodeId: 'N0',
      description: 'Test diversion',
      congestionMultiplier: 10,
      remainingSeconds: 60,
    },
  ];

  // N1 -> N15 enters N5 from North (NS, shorter approach 325m) as NORMAL
  const ambNormal = dispatchEmergency(sim, 'N1', 'NORMAL', 'N15');
  // N4 -> N3 enters N5 from West (EW, longer approach 563m) as CRITICAL
  const ambCritical = dispatchEmergency(sim, 'N4', 'CRITICAL', 'N3');

  assert.ok(ambNormal.route.includes('N5'));
  assert.ok(ambCritical.route.includes('N5'));
  assert.ok(sim.intersectionConflicts.some((c) => c.nodeId === 'N5'));
  const conflict = sim.intersectionConflicts.find((c) => c.nodeId === 'N5')!;
  assert.equal(conflict.winnerEmergencyId, ambCritical.id);
  assert.ok(conflict.yieldingEmergencyIds.includes(ambNormal.id));

  let sawYielding = false;
  let sawImmediateHandoffBeforeCriticalFinished = false;

  for (let i = 0; i < 400; i++) {
    stepSimulation(sim, 0.1);
    for (const sig of Object.values(sim.signals)) {
      assert.equal(
        sig.nsColor === 'GREEN' && sig.ewColor === 'GREEN',
        false,
        `Unsafe signal conflict at ${sig.nodeId}`
      );
    }

    const activeNormal = sim.emergencies.find((e) => e.id === ambNormal.id);
    if (activeNormal?.status === 'YIELDING') {
      sawYielding = true;
    }

    // Verify N5 switches GREEN to EW then switches back to NS for ambNormal while ambCritical is still en route elsewhere
    const normalVeh = sim.vehicles.find((v) => v.emergencyId === ambNormal.id);
    const criticalStillActive = sim.emergencies.some((e) => e.id === ambCritical.id);
    if (
      normalVeh &&
      criticalStillActive &&
      normalVeh.routeIndex >= ambNormal.route.indexOf('N5') &&
      ambNormal.route.indexOf('N5') > 0
    ) {
      sawImmediateHandoffBeforeCriticalFinished = true;
    }

    if (sim.completedEmergencies.length === 2) break;
  }

  assert.equal(sawYielding, true, 'Yielding ambulance should pause briefly at conflicting node N5');
  assert.equal(
    sawImmediateHandoffBeforeCriticalFinished,
    true,
    'Yielding ambulance should cross N5 immediately after winner clears without waiting for hospital arrival'
  );
  assert.equal(sim.emergencies.length, 0);
  assert.equal(sim.completedEmergencies.length, 2);
});

test('Three simultaneous ambulances operate concurrently without signal safety violations', () => {
  const sim = createInitialSimulation('Normal City');
  dispatchEmergency(sim, 'N14', 'NORMAL', 'N15');
  dispatchEmergency(sim, 'N8', 'CRITICAL', 'N3');
  dispatchEmergency(sim, 'N6', 'HIGH', 'N3');

  assert.equal(sim.emergencies.length, 3);
  assert.ok(sim.greenCorridorNodes.length >= 3);

  for (let i = 0; i < 450; i++) {
    stepSimulation(sim, 0.1);
    for (const sig of Object.values(sim.signals)) {
      assert.equal(
        sig.nsColor === 'GREEN' && sig.ewColor === 'GREEN',
        false,
        `Unsafe signal conflict at ${sig.nodeId}`
      );
    }
    if (sim.completedEmergencies.length === 3) break;
  }

  assert.equal(sim.emergencies.length, 0);
  assert.equal(sim.completedEmergencies.length, 3);
  assert.equal(sim.prioritizedEmergencyId, null);
  assert.equal(sim.intersectionConflicts.length, 0);
});

test('Default multi-ambulance dispatches spread across distinct start locations and route colors', () => {
  const sim = createInitialSimulation('Normal City');
  const a1 = dispatchEmergency(sim);
  const a2 = dispatchEmergency(sim);
  const a3 = dispatchEmergency(sim);
  const a4 = dispatchEmergency(sim);

  const origins = new Set([a1.originNodeId, a2.originNodeId, a3.originNodeId, a4.originNodeId]);
  const colors = new Set([a1.routeColor, a2.routeColor, a3.routeColor, a4.routeColor]);
  assert.equal(origins.size, 4, 'Each ambulance should spawn at a distinct location by default');
  assert.equal(colors.size, 4, 'Each concurrent ambulance should receive a distinct route color');
});




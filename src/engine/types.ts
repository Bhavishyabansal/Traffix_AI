export type Direction = 'N' | 'S' | 'E' | 'W';

export type SignalColor = 'GREEN' | 'YELLOW' | 'RED';

export type AxisPhase = 'NS_GREEN' | 'NS_YELLOW' | 'EW_GREEN' | 'EW_YELLOW';

export type VehicleType = 'car' | 'bus' | 'ambulance';

export type TrafficDensityLevel = 'Low' | 'Medium' | 'High';

export type ScenarioPreset =
  | 'Normal City'
  | 'Heavy Traffic'
  | 'Ambulance Emergency'
  | 'AI Learning Mode';

export type AgentId = 'traffic' | 'emergency' | 'coordinator';

export interface CityNode {
  id: string;
  name: string;
  row: number;
  col: number;
  x: number;
  y: number;
  isHospital?: boolean;
  hospitalName?: string;
  isBusStop?: boolean;
  busStopName?: string;
}

export interface CityEdge {
  id: string;
  from: string;
  to: string;
  distance: number; // meters
  baseWeight: number;
  direction: Direction;
}

export interface CityGraph {
  nodes: Record<string, CityNode>;
  nodeList: CityNode[];
  edges: CityEdge[];
  adjacency: Record<string, CityEdge[]>;
}

export interface TrafficSignalState {
  nodeId: string;
  phase: AxisPhase;
  nsColor: SignalColor;
  ewColor: SignalColor;
  timer: number;
  minGreen: number;
  preemptedFor?: Direction | null;
  preemptEmergencyId?: string | null;
  lastAction: QAction;
  lastReward: number;
  queueNS: number;
  queueEW: number;
  avgWaitAtNode: number;
}

export interface Vehicle {
  id: string;
  type: VehicleType;
  label: string;
  route: string[];
  routeIndex: number;
  progress: number;
  speed: number;
  maxSpeed: number;
  x: number;
  y: number;
  angle: number;
  direction: Direction;
  waitTime: number;
  isStopped: boolean;
  stopReason?: 'signal' | 'spacing' | 'incident' | 'arrived';
  routeName?: string;
  emergencyId?: string;
  color: string;
}

export type EmergencyPriority = 'CRITICAL' | 'HIGH' | 'NORMAL';

export interface EmergencyIncident {
  id: string;
  originNodeId: string;
  originName: string;
  hospitalNodeId: string;
  hospitalName: string;
  ambulanceId: string;
  priority: EmergencyPriority;
  status: 'DISPATCHING' | 'EN_ROUTE' | 'WAITING' | 'YIELDING' | 'COMPLETED';
  isPrioritized: boolean;
  conflictNodeId?: string;
  routeColor: string;
  route: string[];
  exploredNodes: string[];
  openSetSize: number;
  closedSetSize: number;
  routeDistanceMeters: number;
  estimatedEtaSeconds: number;
  elapsedSeconds: number;
  startedAtSimTime: number;
  completedAtSimTime?: number;
  preemptedIntersections: string[];
}

export interface IntersectionConflict {
  nodeId: string;
  nodeName: string;
  winnerEmergencyId: string;
  winnerAmbulanceId: string;
  winnerPriority: EmergencyPriority;
  winnerAxis: 'NS' | 'EW';
  yieldingEmergencyIds: string[];
  yieldingAmbulanceIds: string[];
  detectedAtSimTime: number;
}

export interface PriorityNotification {
  id: string;
  simTime: number;
  title: string;
  message: string;
  ambulanceId: string;
  priority: EmergencyPriority;
}

export interface RoadIncident {
  id: string;
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  description: string;
  congestionMultiplier: number;
  remainingSeconds: number;
}

export interface AgentMessage {
  id: string;
  simTime: number;
  from: AgentId;
  to: AgentId | 'all';
  priority: 'ROUTINE' | 'ELEVATED' | 'CRITICAL';
  subject: string;
  body: string;
}

export interface ExplainableDecision {
  id: string;
  simTime: number;
  agentId: AgentId;
  agentName: string;
  observation: string;
  problem: string;
  algorithm: string;
  decision: string;
  reason: string;
  outcome: string;
}

export type QAction =
  | 'KEEP_PHASE'
  | 'SWITCH_PHASE'
  | 'EXTEND_GREEN'
  | 'PRIORITIZE_EMERGENCY';

export interface QStepRecord {
  step: number;
  stateKey: string;
  action: QAction;
  reward: number;
  qValueBefore: number;
  qValueAfter: number;
  epsilon: number;
}

export interface QLearningState {
  qTable: Record<string, Record<QAction, number>>;
  epsilon: number;
  alpha: number;
  gamma: number;
  totalUpdates: number;
  cumulativeReward: number;
  recentRewardAvg: number;
  lastStateKey: string;
  lastAction: QAction;
  lastReward: number;
  history: { episode: number; avgReward: number; cumulativeReward: number }[];
  recentUpdates: QStepRecord[];
}

export interface AgentPerformance {
  id: AgentId;
  name: string;
  role: string;
  technique: string;
  status: 'ACTIVE' | 'COORDINATING' | 'LEARNING' | 'PRIORITY_MODE';
  decisionsCount: number;
  messagesSent: number;
  lastObservation: string;
  lastAction: string;
  efficiencyScore: number;
}

export interface AnalyticsPoint {
  simTime: number;
  label: string;
  activeVehicles: number;
  trafficDensityPct: number;
  avgWaitSeconds: number;
  throughput: number;
  emergencyResponseAvg: number;
  completedEmergencies: number;
  qRewardAvg: number;
  flowEfficiencyPct: number;
}

export interface DemoModeState {
  active: boolean;
  paused: boolean;
  stepIndex: number;
  stepElapsed: number;
  completed: boolean;
  steps: {
    id: string;
    title: string;
    description: string;
    agentFocus: AgentId;
    durationSeconds: number;
  }[];
}

export interface SimulationState {
  running: boolean;
  speedMultiplier: 1 | 2 | 4;
  simTime: number;
  tickCount: number;
  preset: ScenarioPreset;
  densitySetting: TrafficDensityLevel;
  targetCarCount: number;

  signals: Record<string, TrafficSignalState>;
  vehicles: Vehicle[];
  emergencies: EmergencyIncident[];
  completedEmergencies: EmergencyIncident[];
  prioritizedEmergencyId: string | null;
  greenCorridorNodes: string[];
  intersectionConflicts: IntersectionConflict[];
  priorityNotifications: PriorityNotification[];
  incidents: RoadIncident[];

  qLearning: QLearningState;
  agents: Record<AgentId, AgentPerformance>;
  messages: AgentMessage[];
  decisions: ExplainableDecision[];
  analytics: AnalyticsPoint[];

  totalVehiclesProcessed: number;
  nextEntityId: number;
  demo: DemoModeState;
}

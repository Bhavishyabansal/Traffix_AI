import { CityEdge, CityGraph, CityNode, Direction } from './types';

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 600;

const COLS_X = [140, 365, 595, 820];
const ROWS_Y = [105, 235, 365, 495];

const NODE_DEFS: Omit<CityNode, 'x' | 'y'>[] = [
  // Row 0 (North)
  { id: 'N0', name: 'North Depot', row: 0, col: 0 },
  { id: 'N1', name: 'Oakwood Ave', row: 0, col: 1, isBusStop: true, busStopName: 'Oakwood Stop' },
  { id: 'N2', name: 'Tech Park North', row: 0, col: 2 },
  { id: 'N3', name: 'Metro General', row: 0, col: 3, isHospital: true, hospitalName: 'Metro General Hospital' },

  // Row 1 (Upper Midtown)
  { id: 'N4', name: 'Westgate Hub', row: 1, col: 0, isBusStop: true, busStopName: 'Westgate Transit' },
  { id: 'N5', name: 'Central Plaza', row: 1, col: 1 },
  { id: 'N6', name: 'Civic Center', row: 1, col: 2, isBusStop: true, busStopName: 'Civic Terminal' },
  { id: 'N7', name: 'MedCore Cross', row: 1, col: 3 },

  // Row 2 (Lower Midtown)
  { id: 'N8', name: 'Riverfront Rd', row: 2, col: 0 },
  { id: 'N9', name: 'Commerce Sq', row: 2, col: 1 },
  { id: 'N10', name: 'Innovation Blvd', row: 2, col: 2 },
  { id: 'N11', name: 'Eastside Gate', row: 2, col: 3, isBusStop: true, busStopName: 'Eastside Station' },

  // Row 3 (South)
  { id: 'N12', name: 'Southgate Sq', row: 3, col: 0 },
  { id: 'N13', name: 'South Terminal', row: 3, col: 1, isBusStop: true, busStopName: 'South Terminal' },
  { id: 'N14', name: 'Freight Corridor', row: 3, col: 2 },
  { id: 'N15', name: 'Harbour City', row: 3, col: 3, isHospital: true, hospitalName: 'Harbour City Hospital' },
];

function getDirection(from: CityNode, to: CityNode): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? 'E' : 'W';
  }
  return dy > 0 ? 'S' : 'N';
}

export function buildCityGraph(): CityGraph {
  const nodes: Record<string, CityNode> = {};
  const nodeList: CityNode[] = [];

  for (const def of NODE_DEFS) {
    const node: CityNode = {
      ...def,
      x: COLS_X[def.col],
      y: ROWS_Y[def.row],
    };
    nodes[node.id] = node;
    nodeList.push(node);
  }

  const edges: CityEdge[] = [];
  const adjacency: Record<string, CityEdge[]> = {};
  for (const n of nodeList) {
    adjacency[n.id] = [];
  }

  const addBidirectional = (aId: string, bId: string) => {
    const a = nodes[aId];
    const b = nodes[bId];
    const pixelDist = Math.hypot(b.x - a.x, b.y - a.y);
    const meters = Math.round(pixelDist * 2.5);

    const forward: CityEdge = {
      id: `${aId}->${bId}`,
      from: aId,
      to: bId,
      distance: meters,
      baseWeight: meters,
      direction: getDirection(a, b),
    };
    const backward: CityEdge = {
      id: `${bId}->${aId}`,
      from: bId,
      to: aId,
      distance: meters,
      baseWeight: meters,
      direction: getDirection(b, a),
    };

    edges.push(forward, backward);
    adjacency[aId].push(forward);
    adjacency[bId].push(backward);
  };

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const id = `N${r * 4 + c}`;
      if (c < 3) {
        addBidirectional(id, `N${r * 4 + (c + 1)}`);
      }
      if (r < 3) {
        addBidirectional(id, `N${(r + 1) * 4 + c}`);
      }
    }
  }

  return { nodes, nodeList, edges, adjacency };
}

export const CITY_GRAPH = buildCityGraph();

export const HOSPITAL_NODE_IDS = CITY_GRAPH.nodeList
  .filter((n) => n.isHospital)
  .map((n) => n.id);

export const BUS_ROUTES: { id: string; name: string; nodes: string[]; color: string }[] = [
  {
    id: 'BUS_A',
    name: 'Civic Loop A',
    nodes: ['N4', 'N5', 'N6', 'N10', 'N9', 'N8', 'N4'],
    color: '#F59E0B',
  },
  {
    id: 'BUS_B',
    name: 'Metro Express B',
    nodes: ['N1', 'N2', 'N6', 'N7', 'N11', 'N15', 'N14', 'N13', 'N9', 'N5', 'N1'],
    color: '#FB923C',
  },
];

export const LANE_OFFSET_PX = 10;

export function getLanePosition(
  from: CityNode,
  to: CityNode,
  progress: number,
  extraOffset = 0
): { x: number; y: number; angle: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const offset = LANE_OFFSET_PX + extraOffset;
  const x = from.x + dx * progress + nx * offset;
  const y = from.y + dy * progress + ny * offset;
  const angle = Math.atan2(dy, dx);
  return { x, y, angle };
}

export function getEdgeLengthPx(from: CityNode, to: CityNode): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}

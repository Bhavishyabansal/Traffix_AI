import React, { useEffect, useRef, useState } from 'react';
import { CITY_GRAPH, MAP_HEIGHT, MAP_WIDTH } from '../engine/graph';
import { SimulationState } from '../engine/types';

interface CityMapCanvasProps {
  simRef: React.MutableRefObject<SimulationState>;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  compact?: boolean;
}

export const CityMapCanvas: React.FC<CityMapCanvasProps> = ({
  simRef,
  selectedNodeId,
  onSelectNode,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastDraw = 0;
    let lastTick = -1;
    let lastSelKey = '';

    const renderFrame = (now: number) => {
      const selKey = `${selectedNodeId ?? ''}|${hoveredNodeId ?? ''}|${simRef.current.emergencies.length}|${simRef.current.prioritizedEmergencyId ?? ''}`;
      const needsDraw =
        simRef.current.tickCount !== lastTick ||
        selKey !== lastSelKey ||
        (simRef.current.running && now - lastDraw >= 36);

      if (needsDraw && now - lastDraw >= 32) {
        lastDraw = now;
        lastTick = simRef.current.tickCount;
        lastSelKey = selKey;
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = window.devicePixelRatio || 1;
            const targetW = MAP_WIDTH * dpr;
            const targetH = MAP_HEIGHT * dpr;
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }

            ctx.save();
            ctx.scale(dpr, dpr);
            drawCityScene(ctx, simRef.current, selectedNodeId, hoveredNodeId);
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [simRef, selectedNodeId, hoveredNodeId]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = MAP_WIDTH / rect.width;
    const scaleY = MAP_HEIGHT / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    for (const node of CITY_GRAPH.nodeList) {
      if (Math.hypot(mx - node.x, my - node.y) <= 26) {
        onSelectNode(node.id);
        return;
      }
    }
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = MAP_WIDTH / rect.width;
    const scaleY = MAP_HEIGHT / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    let found: string | null = null;
    for (const node of CITY_GRAPH.nodeList) {
      if (Math.hypot(mx - node.x, my - node.y) <= 26) {
        found = node.id;
        break;
      }
    }
    setHoveredNodeId(found);
  };

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <canvas
        ref={canvasRef}
        data-testid="city-simulation-canvas"
        onClick={handleCanvasClick}
        onMouseMove={handleCanvasMove}
        onMouseLeave={() => setHoveredNodeId(null)}
        style={{ cursor: hoveredNodeId ? 'pointer' : 'default' }}
        className={`block w-full h-auto ${compact ? 'max-h-[470px]' : 'max-h-[620px]'} object-contain`}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs text-[#64748B]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
            <span className="inline-block h-2.5 w-3.5 rounded-xs bg-[#4169E1]" />
            Cars
          </span>
          <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
            <span className="inline-block h-2.5 w-4 rounded-xs bg-[#F59E0B]" />
            Buses
          </span>
          <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
            <span className="inline-block h-2.5 w-4 rounded-xs border border-[#EF5350] bg-white" />
            Ambulance
          </span>
          <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
            <span className="inline-block h-1.5 w-4 rounded-full bg-[#10B981]" />
            Active Green Corridor
          </span>
          <span className="flex items-center gap-1.5 font-medium text-[#1E293B]">
            <span className="inline-block h-1 w-4 rounded-full bg-[#4169E1]" />
            Ambulance Routes
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Green
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-400" />
            Yellow
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#EF5350]" />
            Red
          </span>
        </div>
        <span>Click any intersection to inspect or dispatch ambulance</span>
      </div>
    </div>
  );
};

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, shade: string) {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.beginPath();
  ctx.arc(x + 1.5, y + 2, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

function drawCityScene(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  selectedNodeId: string | null,
  hoveredNodeId: string | null
) {
  // 1. Clean bright smart-city background
  ctx.fillStyle = '#EEF3F9';
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.13)';
  ctx.lineWidth = 1;
  for (let x = 20; x < MAP_WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, MAP_HEIGHT);
    ctx.stroke();
  }
  for (let y = 20; y < MAP_HEIGHT; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(MAP_WIDTH, y);
    ctx.stroke();
  }

  // 2. City blocks with green parks, trees, and blue/neutral buildings
  const colsX = [140, 365, 595, 820];
  const rowsY = [105, 235, 365, 495];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const bx = colsX[c] + 34;
      const by = rowsY[r] + 30;
      const bw = colsX[c + 1] - colsX[c] - 68;
      const bh = rowsY[r + 1] - rowsY[r] - 60;

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      const isParkBlock = (r + c) % 2 === 0;

      if (isParkBlock) {
        const px = bx + 10;
        const py = by + 8;
        const pw = bw * 0.48;
        const ph = bh - 16;
        ctx.fillStyle = '#DCFCE7';
        ctx.strokeStyle = '#BBF7D0';
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 6);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px + 6, py + ph * 0.5);
        ctx.quadraticCurveTo(px + pw * 0.5, py + ph * 0.2, px + pw - 6, py + ph * 0.55);
        ctx.stroke();

        drawTree(ctx, px + 16, py + 16, 6.5, '#22C55E');
        drawTree(ctx, px + pw - 16, py + 17, 5.5, '#16A34A');
        drawTree(ctx, px + pw * 0.48, py + ph - 14, 6, '#4ADE80');

        const b1x = bx + pw + 18;
        const b1y = by + 9;
        const b1w = bw - pw - 28;
        const b1h = bh - 18;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
        ctx.beginPath();
        ctx.roundRect(b1x + 2, b1y + 3, b1w, b1h, 5);
        ctx.fill();

        ctx.fillStyle = '#DBEAFE';
        ctx.strokeStyle = '#93C5FD';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(b1x, b1y, b1w, b1h, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#BFDBFE';
        ctx.fillRect(b1x + 6, b1y + 6, b1w - 12, b1h * 0.45);
      } else {
        const b1w = bw * 0.42;
        const b1h = bh * 0.58;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
        ctx.beginPath();
        ctx.roundRect(bx + 12, by + 11, b1w, b1h, 4);
        ctx.fill();

        ctx.fillStyle = '#E2E8F0';
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx + 10, by + 8, b1w, b1h, 4);
        ctx.fill();
        ctx.stroke();

        const b2x = bx + bw * 0.54;
        const b2w = bw * 0.38;
        const b2h = bh - 16;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.06)';
        ctx.beginPath();
        ctx.roundRect(b2x + 2, by + 10, b2w, b2h, 4);
        ctx.fill();

        ctx.fillStyle = '#DBEAFE';
        ctx.strokeStyle = '#93C5FD';
        ctx.beginPath();
        ctx.roundRect(b2x, by + 8, b2w, b2h, 4);
        ctx.fill();
        ctx.stroke();

        drawTree(ctx, bx + 22, by + bh - 14, 5.5, '#22C55E');
        drawTree(ctx, bx + 42, by + bh - 14, 4.8, '#16A34A');
      }
    }
  }

  // 3. Light Grey Roads with Crisp White Lane Markings
  const ROAD_WIDTH = 38;
  ctx.lineCap = 'butt';
  for (let r = 0; r < 4; r++) {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = ROAD_WIDTH + 2;
    ctx.beginPath();
    ctx.moveTo(colsX[0] - 28, rowsY[r]);
    ctx.lineTo(colsX[3] + 28, rowsY[r]);
    ctx.stroke();

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = ROAD_WIDTH - 2;
    ctx.beginPath();
    ctx.moveTo(colsX[0] - 27, rowsY[r]);
    ctx.lineTo(colsX[3] + 27, rowsY[r]);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(colsX[0] - 18, rowsY[r]);
    ctx.lineTo(colsX[3] + 18, rowsY[r]);
    ctx.stroke();
    ctx.restore();
  }

  for (let c = 0; c < 4; c++) {
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = ROAD_WIDTH + 2;
    ctx.beginPath();
    ctx.moveTo(colsX[c], rowsY[0] - 28);
    ctx.lineTo(colsX[c], rowsY[3] + 28);
    ctx.stroke();

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = ROAD_WIDTH - 2;
    ctx.beginPath();
    ctx.moveTo(colsX[c], rowsY[0] - 27);
    ctx.lineTo(colsX[c], rowsY[3] + 27);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(colsX[c], rowsY[0] - 18);
    ctx.lineTo(colsX[c], rowsY[3] + 18);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Road Slowdown / Incident Marker (if active)
  for (const inc of state.incidents) {
    const a = CITY_GRAPH.nodes[inc.fromNodeId];
    const b = CITY_GRAPH.nodes[inc.toNodeId];
    if (!a || !b) continue;
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.lineWidth = 12;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Simultaneous Multi-Ambulance A* Routes (Distinct colours per ambulance + bright GREEN active corridors)
  for (const emg of state.emergencies) {
    // 5a. Distinct coloured full A* route for each ambulance
    ctx.save();
    ctx.strokeStyle = `${emg.routeColor}26`;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    emg.route.forEach((nId, idx) => {
      const n = CITY_GRAPH.nodes[nId];
      if (!n) return;
      if (idx === 0) ctx.moveTo(n.x, n.y);
      else ctx.lineTo(n.x, n.y);
    });
    ctx.stroke();

    ctx.strokeStyle = emg.routeColor;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -(state.simTime * 22);
    ctx.beginPath();
    emg.route.forEach((nId, idx) => {
      const n = CITY_GRAPH.nodes[nId];
      if (!n) return;
      if (idx === 0) ctx.moveTo(n.x, n.y);
      else ctx.lineTo(n.x, n.y);
    });
    ctx.stroke();
    ctx.restore();

    // 5b. Bright GREEN active corridor overlay along intersections currently preempted for this ambulance
    const amb = state.vehicles.find(
      (v) => v.type === 'ambulance' && v.emergencyId === emg.id
    );
    if (amb) {
      const activeCorridorNodes: string[] = [amb.route[amb.routeIndex]];
      for (let look = amb.routeIndex + 1; look < Math.min(amb.route.length, amb.routeIndex + 3); look++) {
        const nid = emg.route[look];
        if (nid && state.signals[nid]?.preemptEmergencyId === emg.id) {
          activeCorridorNodes.push(nid);
        }
      }

      if (activeCorridorNodes.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.30)';
        ctx.lineWidth = 13;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        activeCorridorNodes.forEach((nId, idx) => {
          const n = CITY_GRAPH.nodes[nId];
          if (!n) return;
          if (idx === 0) ctx.moveTo(n.x, n.y);
          else ctx.lineTo(n.x, n.y);
        });
        ctx.stroke();

        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 5;
        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = -(state.simTime * 42);
        ctx.beginPath();
        activeCorridorNodes.forEach((nId, idx) => {
          const n = CITY_GRAPH.nodes[nId];
          if (!n) return;
          if (idx === 0) ctx.moveTo(n.x, n.y);
          else ctx.lineTo(n.x, n.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    const orig = CITY_GRAPH.nodes[emg.originNodeId];
    if (orig) {
      ctx.strokeStyle = emg.routeColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(orig.x, orig.y, 25, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 6. Crisp White Intersections, Traffic Lights & Hospital Landmark
  for (const node of CITY_GRAPH.nodeList) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let s = -12; s <= 12; s += 6) {
      ctx.fillRect(node.x + s - 1.5, node.y - 24, 3, 4);
      ctx.fillRect(node.x + s - 1.5, node.y + 20, 3, 4);
      ctx.fillRect(node.x - 24, node.y + s - 1.5, 4, 3);
      ctx.fillRect(node.x + 20, node.y + s - 1.5, 4, 3);
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(node.x - 19, node.y - 19, 38, 38, 4);
    ctx.fill();
    ctx.stroke();

    if (node.id === selectedNodeId || node.id === hoveredNodeId) {
      ctx.strokeStyle = node.id === selectedNodeId ? '#4169E1' : '#64748B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(node.x - 23, node.y - 23, 46, 46, 6);
      ctx.stroke();
    }

    const sig = state.signals[node.id];
    if (sig) {
      const colorMap = {
        GREEN: '#10B981',
        YELLOW: '#F59E0B',
        RED: '#EF5350',
      };

      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(node.x, node.y - 13.5, 5.2, 0, Math.PI * 2);
      ctx.arc(node.x, node.y + 13.5, 5.2, 0, Math.PI * 2);
      ctx.arc(node.x - 13.5, node.y, 5.2, 0, Math.PI * 2);
      ctx.arc(node.x + 13.5, node.y, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = colorMap[sig.nsColor];
      ctx.beginPath();
      ctx.arc(node.x, node.y - 13.5, 3.6, 0, Math.PI * 2);
      ctx.arc(node.x, node.y + 13.5, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = colorMap[sig.ewColor];
      ctx.beginPath();
      ctx.arc(node.x - 13.5, node.y, 3.6, 0, Math.PI * 2);
      ctx.arc(node.x + 13.5, node.y, 3.6, 0, Math.PI * 2);
      ctx.fill();

      const hasConflict = state.intersectionConflicts.some(
        (c) => c.nodeId === node.id
      );
      if (hasConflict) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 28, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (sig.preemptEmergencyId) {
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 24, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1E293B';
    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillText(node.id, node.x, node.y);

    if (node.isHospital) {
      // Prominent Hospital Landmark Card
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#EF5350';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(node.x + 18, node.y - 42, 76, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EF5350';
      ctx.fillRect(node.x + 25, node.y - 32.5, 10, 3.4);
      ctx.fillRect(node.x + 28.3, node.y - 35.8, 3.4, 10);

      ctx.fillStyle = '#1E293B';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Hospital', node.x + 63, node.y - 30.5);
    } else if (node.isBusStop) {
      ctx.fillStyle = '#FFFBEB';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(node.x + 19, node.y - 33, 34, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B45309';
      ctx.font = '600 8.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Bus', node.x + 36, node.y - 25);
    }

    ctx.fillStyle = '#334155';
    ctx.font = '600 9.5px "DM Sans", sans-serif';
    ctx.fillText(node.name, node.x, node.y + 30);
  }

  // 7. Colourful Moving Vehicles (Cars, Buses, Multiple Concurrent Ambulances)
  for (const v of state.vehicles) {
    const ambEmg =
      v.type === 'ambulance'
        ? state.emergencies.find((e) => e.id === v.emergencyId)
        : undefined;
    const isYieldingAmb = ambEmg?.status === 'YIELDING';

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);

    if (v.type === 'ambulance') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
      ctx.beginPath();
      ctx.roundRect(-11, -5.5, 24, 13, 3.5);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = isYieldingAmb ? '#F59E0B' : ambEmg?.routeColor ?? '#10B981';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.roundRect(-12, -6.5, 24, 13, 3.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EF5350';
      ctx.fillRect(-6, -1.6, 6.5, 3.2);
      ctx.fillRect(-4.4, -3.2, 3.2, 6.5);

      if (!isYieldingAmb) {
        const flash = Math.floor(state.simTime * 8) % 2 === 0;
        ctx.fillStyle = flash ? '#EF5350' : '#10B981';
      } else {
        ctx.fillStyle = '#F59E0B';
      }
      ctx.fillRect(4.5, -4.5, 3.8, 9);
    } else if (v.type === 'bus') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.beginPath();
      ctx.roundRect(-9, -4, 19, 10, 2.5);
      ctx.fill();

      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-9.5, -4.8, 19, 9.6, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1E293B';
      ctx.fillRect(5, -3.5, 2.8, 7);
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.beginPath();
      ctx.roundRect(-6, -3, 13, 7.6, 2);
      ctx.fill();

      ctx.fillStyle = v.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(-6.5, -3.6, 13, 7.2, 2.2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(1.5, -2.4, 2.4, 4.8);

      if (v.isStopped) {
        ctx.fillStyle = '#EF5350';
        ctx.fillRect(-6.5, -2.8, 2, 5.6);
      }
    }

    ctx.restore();

    if (v.type === 'ambulance' && ambEmg) {
      const nearHospital = v.x > 730 && (v.y < 145 || v.y > 445);
      const badgeY = nearHospital ? v.y + 12 : v.y - 26;
      const totalSegs = Math.max(1, ambEmg.route.length - 1);
      const remFrac = Math.max(
        0.05,
        (totalSegs - (v.routeIndex + Math.min(1, Math.max(0, v.progress)))) / totalSegs
      );
      const liveEta = (ambEmg.estimatedEtaSeconds * remFrac).toFixed(1);

      const badgeBg = isYieldingAmb ? '#F59E0B' : ambEmg.routeColor;
      const labelText = isYieldingAmb
        ? `${v.label} · YIELD`
        : `${v.label} · ${liveEta}s`;
      const badgeW = 84;

      ctx.fillStyle = badgeBg;
      ctx.beginPath();
      ctx.roundRect(v.x - badgeW / 2, badgeY, badgeW, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 8.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, v.x, badgeY + 8);
    }
  }
}

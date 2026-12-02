import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Ambulance,
  BarChart3,
  Bot,
  FlaskConical,
  LayoutDashboard,
  Map,
  Menu,
  X,
} from 'lucide-react';
import { AgentsView } from './components/AgentsView';
import { AlgorithmsLabView } from './components/AlgorithmsLabView';
import { AnalyticsReportsView } from './components/AnalyticsReportsView';
import { CommandCenterView } from './components/CommandCenterView';
import { ControlBar } from './components/ControlBar';
import { EmergencyView } from './components/EmergencyView';
import { LiveSimulationView } from './components/LiveSimulationView';
import { dispatchEmergency } from './engine/agents';
import {
  applyScenarioPreset,
  createInitialSimulation,
  generateTrafficBurst,
  setTrafficDensity,
  startDemoMode,
  stepSimulation,
} from './engine/simulation';
import {
  EmergencyPriority,
  ScenarioPreset,
  SimulationState,
  TrafficDensityLevel,
} from './engine/types';

type ModuleId =
  | 'dashboard'
  | 'simulation'
  | 'agents'
  | 'emergency'
  | 'algorithms'
  | 'analytics';

const NAV_ITEMS: {
  id: ModuleId;
  label: string;
  icon: React.ReactNode;
  iconBg: string;
}[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: <LayoutDashboard className="h-4 w-4 text-[#4169E1]" />,
    iconBg: 'bg-blue-50',
  },
  {
    id: 'simulation',
    label: 'Live City Simulation',
    icon: <Map className="h-4 w-4 text-[#14B8A6]" />,
    iconBg: 'bg-teal-50',
  },
  {
    id: 'agents',
    label: 'AI Agents',
    icon: <Bot className="h-4 w-4 text-[#8B5CF6]" />,
    iconBg: 'bg-purple-50',
  },
  {
    id: 'emergency',
    label: 'Emergency Management',
    icon: <Ambulance className="h-4 w-4 text-[#EF5350]" />,
    iconBg: 'bg-red-50',
  },
  {
    id: 'algorithms',
    label: 'AI Algorithms',
    icon: <FlaskConical className="h-4 w-4 text-[#F59E0B]" />,
    iconBg: 'bg-amber-50',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: <BarChart3 className="h-4 w-4 text-[#4169E1]" />,
    iconBg: 'bg-indigo-50',
  },
];

const TraffixLogo: React.FC = () => (
  <div className="flex items-center gap-2.5">
    <svg
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="9" fill="#4169E1" />
      <path
        d="M9 12H27M18 12V26M12 21L18 15L24 21"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="12" r="2.2" fill="#14B8A6" />
    </svg>
    <div className="min-w-0">
      <div className="font-display text-base font-bold tracking-tight text-[#1E293B] leading-tight">
        TRAFFIX AI
      </div>
      <div className="text-[11px] font-medium text-[#64748B] truncate">
        Smart City Simulator
      </div>
    </div>
  </div>
);

export default function App() {
  const simRef = useRef<SimulationState>(createInitialSimulation('Normal City'));
  const [simSnapshot, setSimSnapshot] = useState<SimulationState>(() => ({
    ...simRef.current,
  }));
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('N5');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const syncUi = () => {
    setSimSnapshot({ ...simRef.current });
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      startDemoMode(simRef.current);
      syncUi();
    }

    let lastTime = performance.now();
    let uiSyncAccumulator = 0;

    const timerId = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      if (simRef.current.running) {
        stepSimulation(simRef.current, dt);
      }

      uiSyncAccumulator += dt;
      if (uiSyncAccumulator >= 0.2) {
        uiSyncAccumulator = 0;
        syncUi();
      }
    }, 40);

    return () => window.clearInterval(timerId);
  }, []);

  const handleToggleRun = () => {
    simRef.current.running = !simRef.current.running;
    syncUi();
  };

  const handleReset = () => {
    const fresh = createInitialSimulation(simRef.current.preset);
    simRef.current = fresh;
    syncUi();
  };

  const handleGenerateTraffic = () => {
    generateTrafficBurst(simRef.current);
    syncUi();
  };

  const handleGenerateEmergency = (
    originNodeId?: string,
    priority: EmergencyPriority = 'HIGH',
    hospitalNodeId?: string
  ) => {
    dispatchEmergency(simRef.current, originNodeId, priority, hospitalNodeId);
    syncUi();
  };

  const handleChangeSpeed = (s: 1 | 2 | 4) => {
    simRef.current.speedMultiplier = s;
    syncUi();
  };

  const handleChangeDensity = (d: TrafficDensityLevel) => {
    setTrafficDensity(simRef.current, d);
    syncUi();
  };

  const handleChangePreset = (p: ScenarioPreset) => {
    applyScenarioPreset(simRef.current, p);
    syncUi();
  };

  const handleStartDemo = () => {
    startDemoMode(simRef.current);
    setActiveModule('dashboard');
    syncUi();
  };

  const handleToggleDemoPause = () => {
    simRef.current.demo.paused = !simRef.current.demo.paused;
    simRef.current.running = !simRef.current.demo.paused;
    syncUi();
  };

  const handleStopDemo = () => {
    simRef.current.demo.active = false;
    simRef.current.demo.completed = false;
    simRef.current.demo.paused = false;
    simRef.current.speedMultiplier = 1;
    syncUi();
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule)!;

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#1E293B] flex">
      {/* Clean Light Sidebar (6 Main Sections) */}
      <aside className="hidden lg:flex lg:w-[250px] lg:shrink-0 lg:flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <TraffixLogo />
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-4 overflow-y-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-[#4169E1] font-semibold shadow-2xs'
                    : 'text-[#64748B] hover:bg-slate-50 hover:text-[#1E293B]'
                }`}
              >
                <span
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                    active ? 'bg-white shadow-2xs' : item.iconBg
                  }`}
                >
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-5 py-4 text-[11px]">
          <div className="font-semibold text-[#1E293B]">Beyond Traffic.</div>
          <div className="text-[#64748B]">Towards Intelligent Cities.</div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-[260px] flex-col border-r border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <TraffixLogo />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#1E293B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1.5 px-3 py-3 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                      active
                        ? 'bg-blue-50 text-[#4169E1] font-semibold'
                        : 'text-[#64748B] hover:bg-slate-50 hover:text-[#1E293B]'
                    }`}
                  >
                    <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${item.iconBg}`}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-[#64748B] hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-semibold text-[#1E293B]">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 text-xs">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono tabular-nums text-[#64748B]">
              <Activity
                className={`h-3.5 w-3.5 ${
                  simSnapshot.running ? 'text-[#14B8A6]' : 'text-[#F59E0B]'
                }`}
              />
              <span>
                {simSnapshot.running ? 'Running' : 'Paused'} ·{' '}
                {simSnapshot.speedMultiplier}x · t={simSnapshot.simTime.toFixed(1)}s
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          <ControlBar
            running={simSnapshot.running}
            speedMultiplier={simSnapshot.speedMultiplier}
            preset={simSnapshot.preset}
            density={simSnapshot.densitySetting}
            demo={simSnapshot.demo}
            onToggleRun={handleToggleRun}
            onReset={handleReset}
            onGenerateTraffic={handleGenerateTraffic}
            onGenerateEmergency={() => handleGenerateEmergency()}
            onChangeSpeed={handleChangeSpeed}
            onChangeDensity={handleChangeDensity}
            onChangePreset={handleChangePreset}
            onStartDemo={handleStartDemo}
            onToggleDemoPause={handleToggleDemoPause}
            onStopDemo={handleStopDemo}
            onOpenReport={() => setActiveModule('analytics')}
          />

          {activeModule === 'dashboard' && (
            <CommandCenterView
              sim={simSnapshot}
              simRef={simRef}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onDispatchFromNode={(nodeId) => handleGenerateEmergency(nodeId)}
            />
          )}

          {activeModule === 'simulation' && (
            <LiveSimulationView
              sim={simSnapshot}
              simRef={simRef}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onDispatchFromNode={(nodeId) => handleGenerateEmergency(nodeId)}
            />
          )}

          {activeModule === 'agents' && <AgentsView sim={simSnapshot} />}

          {activeModule === 'emergency' && (
            <EmergencyView
              sim={simSnapshot}
              onDispatchEmergency={(origin, priority, hospitalId) =>
                handleGenerateEmergency(origin, priority, hospitalId)
              }
            />
          )}

          {activeModule === 'algorithms' && <AlgorithmsLabView sim={simSnapshot} />}

          {activeModule === 'analytics' && (
            <AnalyticsReportsView sim={simSnapshot} />
          )}
        </main>
      </div>
    </div>
  );
}

import React from 'react';
import {
  Ambulance,
  Car,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
} from 'lucide-react';
import {
  DemoModeState,
  ScenarioPreset,
  TrafficDensityLevel,
} from '../engine/types';

interface ControlBarProps {
  running: boolean;
  speedMultiplier: 1 | 2 | 4;
  preset: ScenarioPreset;
  density: TrafficDensityLevel;
  demo: DemoModeState;
  onToggleRun: () => void;
  onReset: () => void;
  onGenerateTraffic: () => void;
  onGenerateEmergency: () => void;
  onChangeSpeed: (s: 1 | 2 | 4) => void;
  onChangeDensity: (d: TrafficDensityLevel) => void;
  onChangePreset: (p: ScenarioPreset) => void;
  onStartDemo: () => void;
  onToggleDemoPause: () => void;
  onStopDemo: () => void;
  onOpenReport: () => void;
}

const PRESETS: ScenarioPreset[] = [
  'Normal City',
  'Heavy Traffic',
  'Ambulance Emergency',
  'AI Learning Mode',
];

export const ControlBar: React.FC<ControlBarProps> = ({
  running,
  speedMultiplier,
  preset,
  density,
  demo,
  onToggleRun,
  onReset,
  onGenerateTraffic,
  onGenerateEmergency,
  onChangeSpeed,
  onChangeDensity,
  onChangePreset,
  onStartDemo,
  onToggleDemoPause,
  onStopDemo,
  onOpenReport,
}) => {
  const currentDemoStep = demo.steps[demo.stepIndex];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
        {/* Left: Prominent START LIVE DEMO + Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartDemo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#3558C6] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            START LIVE DEMO
          </button>

          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            {running ? <Pause className="h-3.5 w-3.5 text-[#4169E1]" /> : <Play className="h-3.5 w-3.5 text-[#14B8A6]" />}
            {running ? 'Pause' : 'Resume'}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#64748B]" />
            Reset
          </button>

          <div className="mx-0.5 hidden h-5 w-px bg-slate-200 xl:block" />

          <button
            type="button"
            onClick={onGenerateEmergency}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EF5350] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#E04340] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <Ambulance className="h-3.5 w-3.5" />
            Dispatch Ambulance
          </button>

          <button
            type="button"
            onClick={onGenerateTraffic}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E293B] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Car className="h-3.5 w-3.5 text-[#4169E1]" />
            Add Traffic
          </button>
        </div>

        {/* Right: Simple Speed, Density & Scenario */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <span className="px-1.5 text-[11px] font-medium text-[#64748B]">Speed</span>
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-md px-2 py-1 text-xs font-mono tabular-nums font-medium transition-colors whitespace-nowrap shrink-0 ${
                  speedMultiplier === spd
                    ? 'bg-[#4169E1] text-white shadow-xs'
                    : 'text-[#64748B] hover:text-[#1E293B]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="density-select" className="text-[11px] font-medium text-[#64748B] whitespace-nowrap">
              Density
            </label>
            <select
              id="density-select"
              value={density}
              onChange={(e) => onChangeDensity(e.target.value as TrafficDensityLevel)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#1E293B] focus:border-[#4169E1] focus:outline-none"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="preset-select" className="text-[11px] font-medium text-[#64748B] whitespace-nowrap">
              Scenario
            </label>
            <select
              id="preset-select"
              value={preset}
              onChange={(e) => onChangePreset(e.target.value as ScenarioPreset)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-[#1E293B] focus:border-[#4169E1] focus:outline-none"
            >
              {PRESETS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Interactive Guided Demo Progress Banner */}
      {(demo.active || demo.completed) && (
        <div
          data-testid="demo-mode-banner"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-purple-200 bg-purple-50/70 px-4 py-3.5 shadow-xs"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#6D28D9]">
              <span>
                {demo.completed
                  ? 'Live Demo Complete'
                  : `Live Demo · Step ${demo.stepIndex + 1} of ${demo.steps.length}`}
              </span>
              {demo.paused && <span className="text-amber-700">· Paused</span>}
            </div>
            <p className="text-sm font-semibold text-[#1E293B]">
              {demo.completed
                ? 'Ambulance reached Metro General Hospital! Agents coordinated A* routing and green-wave traffic signals.'
                : currentDemoStep?.title}
            </p>
            {!demo.completed && currentDemoStep && (
              <p className="text-xs text-[#64748B]">{currentDemoStep.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!demo.completed ? (
              <>
                <button
                  type="button"
                  onClick={onToggleDemoPause}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {demo.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {demo.paused ? 'Resume Demo' : 'Pause Demo'}
                </button>
                <button
                  type="button"
                  onClick={onStopDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-[#EF5350] hover:bg-red-100 whitespace-nowrap shrink-0"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop Demo
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenReport}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169E1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3558C6] whitespace-nowrap shrink-0"
                >
                  View Analytics
                </button>
                <button
                  type="button"
                  onClick={onStopDemo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Dismiss
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

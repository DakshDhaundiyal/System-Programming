import { SkipBack, SkipForward, Play, Pause, X, Bug } from 'lucide-react';
import { TraceStep } from '../types';

interface DebuggerBarProps {
  trace: TraceStep[];
  stepIndex: number;
  isPlaying: boolean;
  onStepChange: (idx: number) => void;
  onTogglePlay: () => void;
  onExit: () => void;
}

export function DebuggerBar({
  trace,
  stepIndex,
  isPlaying,
  onStepChange,
  onTogglePlay,
  onExit,
}: DebuggerBarProps) {
  const current = trace[stepIndex];
  if (!current) return null;

  return (
    <div
      className="flex flex-wrap items-center gap-2 px-4 py-1.5 text-xs shrink-0"
      style={{
        background: 'rgba(6, 182, 212, 0.08)',
        borderBottom: '1px solid rgba(6, 182, 212, 0.35)',
        fontFamily: "'JetBrains Mono', monospace",
      }}
    >
      <div className="flex items-center gap-1.5 font-semibold" style={{ color: '#22d3ee' }}>
        <Bug size={13} />
        <span>DEBUGGER</span>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center gap-1">
        <button
          onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
          disabled={stepIndex <= 0}
          className="p-1 rounded disabled:opacity-30 hover:bg-white/10"
          title="Step Back"
          style={{ color: 'var(--text-primary)' }}
        >
          <SkipBack size={13} />
        </button>
        <button
          onClick={onTogglePlay}
          className="flex items-center gap-1 px-2 py-0.5 rounded font-semibold"
          style={{ background: '#06b6d4', color: '#0a0a0f' }}
          title={isPlaying ? 'Pause' : 'Auto-Play Trace'}
        >
          {isPlaying ? <Pause size={12} /> : <Play size={12} />}
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          onClick={() => onStepChange(Math.min(trace.length - 1, stepIndex + 1))}
          disabled={stepIndex >= trace.length - 1}
          className="p-1 rounded disabled:opacity-30 hover:bg-white/10"
          title="Step Forward"
          style={{ color: 'var(--text-primary)' }}
        >
          <SkipForward size={13} />
        </button>
      </div>

      {/* Scrub Slider */}
      <input
        type="range"
        min={0}
        max={Math.max(0, trace.length - 1)}
        value={stepIndex}
        onChange={(e) => onStepChange(Number(e.target.value))}
        className="w-28 md:w-40 accent-cyan-400"
      />
      <span style={{ color: 'var(--text-secondary)' }}>
        Step {stepIndex + 1}/{trace.length}
      </span>

      {/* Current Action Detail */}
      <span className="px-1.5 py-0.5 rounded font-semibold text-[10px]" style={{ background: 'rgba(99,102,241,0.2)', color: 'var(--accent)' }}>
        L{current.line} · {current.action}
      </span>
      <span className="truncate max-w-[260px]" style={{ color: 'var(--text-primary)' }} title={current.detail}>
        {current.detail}
      </span>

      {/* Call Stack */}
      <div className="hidden lg:flex items-center gap-1 ml-auto">
        <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>Stack:</span>
        {current.callStack.map((frame, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span style={{ color: 'var(--text-muted)' }}>›</span>}
            <span
              className="px-1.5 py-0.5 rounded text-[10px]"
              style={{
                background: i === current.callStack.length - 1 ? 'rgba(244,114,182,0.2)' : 'var(--bg-tertiary)',
                color: i === current.callStack.length - 1 ? '#f472b6' : 'var(--text-secondary)',
              }}
            >
              {frame}
            </span>
          </span>
        ))}
      </div>

      <button
        onClick={onExit}
        className="p-1 rounded hover:bg-white/10 ml-auto lg:ml-1"
        title="Exit Debugger Mode"
        style={{ color: 'var(--text-muted)' }}
      >
        <X size={13} />
      </button>
    </div>
  );
}

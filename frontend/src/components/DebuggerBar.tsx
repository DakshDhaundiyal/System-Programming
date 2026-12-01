import { SkipBack, SkipForward, Play, Pause, X, Bug, RotateCcw } from 'lucide-react';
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

  const maxIdx = Math.max(1, trace.length - 1);
  const progressPct = trace.length <= 1 ? 100 : (stepIndex / maxIdx) * 100;

  return (
    <div
      className="flex flex-wrap items-center gap-2.5 px-4 py-2 text-xs shrink-0"
      style={{
        background: 'rgba(14, 165, 233, 0.08)',
        borderBottom: '1px solid rgba(56, 189, 248, 0.3)',
      }}
    >
      <div className="flex items-center gap-1.5 font-semibold shrink-0" style={{ color: 'var(--accent)' }}>
        <Bug size={14} aria-hidden="true" />
        <span>Time-Travel Debugger</span>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center gap-1 rounded-md p-0.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}>
        <button
          type="button"
          onClick={() => onStepChange(0)}
          disabled={stepIndex <= 0}
          className="btn-tactile p-1.5 rounded disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          title="Jump to Start"
          aria-label="Jump to start"
          style={{ color: 'var(--text-secondary)' }}
        >
          <RotateCcw size={13} />
        </button>
        <button
          type="button"
          onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
          disabled={stepIndex <= 0}
          className="btn-tactile p-1.5 rounded disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          title="Step Back"
          aria-label="Step back"
          style={{ color: 'var(--text-primary)' }}
        >
          <SkipBack size={13} />
        </button>
        <button
          type="button"
          onClick={onTogglePlay}
          className="btn-tactile flex items-center gap-1 px-2.5 py-1 rounded font-semibold cursor-pointer"
          style={{ background: 'var(--accent)', color: '#08101a' }}
          title={isPlaying ? 'Pause Playback' : 'Auto-Play Execution Trace'}
        >
          {isPlaying ? <Pause size={12} /> : <Play size={12} />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={() => onStepChange(Math.min(trace.length - 1, stepIndex + 1))}
          disabled={stepIndex >= trace.length - 1}
          className="btn-tactile p-1.5 rounded disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          title="Step Forward"
          aria-label="Step forward"
          style={{ color: 'var(--text-primary)' }}
        >
          <SkipForward size={13} />
        </button>
      </div>

      {/* Accessible Scrub Slider */}
      <div className="flex items-center gap-2">
        <label htmlFor="debug-step-slider" className="sr-only">
          Execution step
        </label>
        <input
          id="debug-step-slider"
          type="range"
          min={0}
          max={Math.max(0, trace.length - 1)}
          value={stepIndex}
          aria-valuetext={`Step ${stepIndex + 1} of ${trace.length}, Line ${current.line}`}
          onChange={(e) => onStepChange(Number(e.target.value))}
          className="debug-slider w-28 sm:w-40"
          style={{ '--slider-progress': `${progressPct}%` } as React.CSSProperties}
        />
        <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          Step <strong style={{ color: 'var(--text-primary)' }}>{stepIndex + 1}</strong>/{trace.length}
        </span>
      </div>

      {/* Plain Current Step Info */}
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="px-2 py-0.5 rounded font-mono font-semibold text-[11px] shrink-0"
          style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
        >
          Line {current.line}
        </span>
        <span className="text-xs truncate max-w-[280px] sm:max-w-[360px]" style={{ color: 'var(--text-primary)' }} title={current.detail}>
          {current.detail}
        </span>
      </div>

      {/* Compact Call Stack */}
      <div className="hidden xl:flex items-center gap-1 ml-auto font-mono">
        <span className="text-[10px] mr-0.5" style={{ color: 'var(--text-muted)' }}>Stack:</span>
        {current.callStack.map((frame, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span style={{ color: 'var(--text-muted)' }}>›</span>}
            <span
              className="px-1.5 py-0.5 rounded text-[10px]"
              style={{
                background: i === current.callStack.length - 1 ? 'rgba(251, 113, 133, 0.18)' : 'var(--bg-tertiary)',
                color: i === current.callStack.length - 1 ? 'var(--macro)' : 'var(--text-secondary)',
              }}
            >
              {frame}
            </span>
          </span>
        ))}
      </div>

      <button
        type="button"
        onClick={onExit}
        className="btn-tactile flex items-center gap-1 px-2 py-1 rounded text-[11px] ml-auto xl:ml-2 cursor-pointer"
        style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
        title="Exit Debugger Mode"
      >
        <X size={12} />
        <span>Exit</span>
      </button>
    </div>
  );
}

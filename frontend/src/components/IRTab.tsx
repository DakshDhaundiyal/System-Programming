import { ExecutionResult } from '../types';

export function IRTab({ result }: { result: ExecutionResult | null }) {
  if (!result || !result.ir) {
    return (
      <div className="flex items-center justify-center h-full p-6 text-xs" style={{ color: 'var(--text-muted)' }}>
        Run code to generate Three-Address Code (TAC) and run the 4-pass Optimizer.
      </div>
    );
  }

  const { unoptimized, optimized, optimizations, reductionPercent } = result.ir;

  if (unoptimized.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-6 text-xs" style={{ color: 'var(--text-muted)' }}>
        No IR instructions generated (fix earlier syntax or semantic errors first).
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-4 text-xs">
      {/* Plain-English Summary + Compact Stat Cards */}
      <div
        className="px-3 py-2.5 rounded-lg flex flex-wrap items-center justify-between gap-3"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}
      >
        <p className="text-xs max-w-xl" style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>How Phase 4 works:</strong> Breaks complex formulas into simple 1-step instructions (TAC), then folds constants and removes dead code across 4 passes.
        </p>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="px-2 py-1 rounded-md" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
            Before: <strong>{unoptimized.length}</strong> lines
          </span>
          <span style={{ color: 'var(--text-muted)' }}>→</span>
          <span className="px-2 py-1 rounded-md" style={{ background: 'rgba(52,211,153,0.14)', color: 'var(--success)' }}>
            After: <strong>{optimized.length}</strong> lines
          </span>
          <span className="px-2 py-1 rounded-md font-semibold" style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}>
            {reductionPercent > 0 ? `-${reductionPercent.toFixed(1)}% smaller` : 'Already minimal'}
          </span>
        </div>
      </div>

      {/* Side-by-side TAC */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 font-mono">
        {/* Unoptimized */}
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <div className="mb-2">
            <h4 className="text-xs font-sans font-semibold" style={{ color: 'var(--text-primary)' }}>
              Raw Three-Address Code
            </h4>
            <p className="text-[11px] font-sans" style={{ color: 'var(--text-muted)' }}>
              Direct line-by-line translation from the Syntax Tree
            </p>
          </div>
          <div className="flex flex-col gap-0.5 max-h-[260px] overflow-auto rounded-md p-1.5" style={{ background: 'var(--bg-primary)' }}>
            {unoptimized.map((ins) => (
              <div key={ins.id} className="row-hover flex items-center gap-2 py-0.5 px-1.5 rounded">
                <span className="w-6 text-right shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {String(ins.id).padStart(2, '0')}
                </span>
                <span
                  style={{
                    color:
                      ins.op === 'LABEL' || ins.op === 'FUNC_BEGIN' || ins.op === 'FUNC_END'
                        ? 'var(--macro)'
                        : ins.op === 'GOTO' || ins.op === 'IF_FALSE'
                        ? 'var(--warning)'
                        : 'var(--text-primary)',
                  }}
                >
                  {ins.text}
                </span>
                <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  L{ins.line}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Optimized */}
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid rgba(52,211,153,0.3)' }}>
          <div className="mb-2">
            <h4 className="text-xs font-sans font-semibold" style={{ color: 'var(--success)' }}>
              Optimized TAC ({optimizations.length} rewrites)
            </h4>
            <p className="text-[11px] font-sans" style={{ color: 'var(--text-muted)' }}>
              Simplified via constant folding, identities, copy propagation &amp; DCE
            </p>
          </div>
          <div className="flex flex-col gap-0.5 max-h-[260px] overflow-auto rounded-md p-1.5" style={{ background: 'var(--bg-primary)' }}>
            {optimized.map((ins) => (
              <div key={ins.id} className="row-hover flex items-center gap-2 py-0.5 px-1.5 rounded">
                <span className="w-6 text-right shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {String(ins.id).padStart(2, '0')}
                </span>
                <span
                  style={{
                    color:
                      ins.op === 'LABEL' || ins.op === 'FUNC_BEGIN' || ins.op === 'FUNC_END'
                        ? 'var(--macro)'
                        : ins.op === 'GOTO' || ins.op === 'IF_FALSE'
                        ? 'var(--warning)'
                        : '#a7f3d0',
                  }}
                >
                  {ins.text}
                </span>
                <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  L{ins.line}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Optimization Pass Log */}
      {optimizations.length > 0 && (
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-xs font-semibold mb-2" style={{ color: 'var(--warning)' }}>
            What the Optimizer Changed ({optimizations.length})
          </h4>
          <div className="flex flex-col gap-1.5 max-h-[180px] overflow-auto font-mono">
            {optimizations.map((opt, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 py-1.5 px-2.5 rounded-md text-[11px]" style={{ background: 'var(--bg-primary)' }}>
                <span className="px-1.5 py-0.5 rounded font-sans font-semibold text-[10px]" style={{ background: 'rgba(251,191,36,0.14)', color: 'var(--warning)' }}>
                  {opt.pass}
                </span>
                <span style={{ color: 'var(--error)', textDecoration: 'line-through' }}>{opt.before}</span>
                <span style={{ color: 'var(--text-muted)' }}>→</span>
                <span style={{ color: 'var(--success)' }}>{opt.after}</span>
                <span className="ml-auto font-sans text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {opt.description}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

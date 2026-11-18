import { ExecutionResult } from '../types';

export function IRTab({ result }: { result: ExecutionResult | null }) {
  if (!result || !result.ir) {
    return (
      <div className="flex items-center justify-center h-full text-xs" style={{ color: 'var(--text-muted)' }}>
        Run code to generate Three-Address Code (TAC) &amp; run Optimizer
      </div>
    );
  }

  const { unoptimized, optimized, optimizations, reductionPercent } = result.ir;

  if (unoptimized.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-xs" style={{ color: 'var(--text-muted)' }}>
        No IR instructions generated (check earlier pipeline phases for errors).
      </div>
    );
  }

  return (
    <div className="p-3 flex flex-col gap-3 text-xs" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      {/* Metrics Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(148,148,168,0.14)', color: 'var(--text-secondary)' }}>
          Unoptimized: {unoptimized.length} instrs
        </span>
        <span style={{ color: 'var(--text-muted)' }}>→</span>
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(52,211,153,0.14)', color: 'var(--success)' }}>
          Optimized: {optimized.length} instrs
        </span>
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(99,102,241,0.16)', color: 'var(--accent)' }}>
          Reduction: {reductionPercent.toFixed(1)}%
        </span>
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(251,191,36,0.14)', color: 'var(--warning)' }}>
          Optimizations Applied: {optimizations.length}
        </span>
      </div>

      {/* Side-by-side TAC */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Unoptimized */}
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
            Unoptimized Three-Address Code (TAC)
          </h4>
          <div className="flex flex-col gap-0.5 max-h-[200px] overflow-auto">
            {unoptimized.map((ins) => (
              <div key={ins.id} className="flex items-center gap-2 py-0.5 px-1 rounded hover:bg-white/5">
                <span className="w-7 text-right shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {String(ins.id).padStart(2, '0')}
                </span>
                <span
                  style={{
                    color:
                      ins.op === 'LABEL' || ins.op === 'FUNC_BEGIN' || ins.op === 'FUNC_END'
                        ? '#f472b6'
                        : ins.op === 'GOTO' || ins.op === 'IF_FALSE'
                        ? '#fbbf24'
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
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid rgba(52,211,153,0.25)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--success)' }}>
            Optimized TAC (Folded + Simplified + Pruned)
          </h4>
          <div className="flex flex-col gap-0.5 max-h-[200px] overflow-auto">
            {optimized.map((ins) => (
              <div key={ins.id} className="flex items-center gap-2 py-0.5 px-1 rounded hover:bg-white/5">
                <span className="w-7 text-right shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {String(ins.id).padStart(2, '0')}
                </span>
                <span
                  style={{
                    color:
                      ins.op === 'LABEL' || ins.op === 'FUNC_BEGIN' || ins.op === 'FUNC_END'
                        ? '#f472b6'
                        : ins.op === 'GOTO' || ins.op === 'IF_FALSE'
                        ? '#fbbf24'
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
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--warning)' }}>
            Optimization Pass Log ({optimizations.length} transformations)
          </h4>
          <div className="flex flex-col gap-1 max-h-[140px] overflow-auto">
            {optimizations.map((opt, idx) => (
              <div key={idx} className="flex flex-wrap items-center gap-2 py-1 px-1.5 rounded text-[11px]" style={{ background: 'var(--bg-primary)' }}>
                <span className="px-1.5 py-0.5 rounded font-semibold text-[10px]" style={{ background: 'rgba(251,191,36,0.14)', color: 'var(--warning)' }}>
                  {opt.pass}
                </span>
                <span style={{ color: '#f87171', textDecoration: 'line-through' }}>{opt.before}</span>
                <span style={{ color: 'var(--text-muted)' }}>→</span>
                <span style={{ color: 'var(--success)' }}>{opt.after}</span>
                <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>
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

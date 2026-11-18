import { ExecutionResult } from '../types';

export function MacrosTab({ result }: { result: ExecutionResult | null }) {
  if (!result || !result.macros) {
    return (
      <div className="flex items-center justify-center h-full text-xs" style={{ color: 'var(--text-muted)' }}>
        Run code to inspect Macro Preprocessor tables (MNT / MDT / ALA)
      </div>
    );
  }

  const { mnt, mdt, ala, expandedSource, expansionCount } = result.macros;

  if (mnt.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>No MACRO definitions in this program (pass-through mode).</span>
        <span style={{ fontSize: '11px' }}>
          Try selecting <strong style={{ color: 'var(--accent)' }}>🧩 Macro Preprocessor (MNT / MDT / ALA)</strong> from Examples!
        </span>
      </div>
    );
  }

  return (
    <div className="p-3 flex flex-col gap-4 text-xs" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      {/* Summary Strip */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(244,114,182,0.14)', color: '#f472b6' }}>
          Macros Defined: {mnt.length}
        </span>
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(99,102,241,0.14)', color: 'var(--accent)' }}>
          MDT Lines: {mdt.length}
        </span>
        <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(52,211,153,0.14)', color: 'var(--success)' }}>
          Expansions: {expansionCount}
        </span>
      </div>

      {/* MNT & MDT Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* MNT */}
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: '#f472b6' }}>
            MNT — Macro Name Table
          </h4>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th className="text-left p-1">#</th>
                <th className="text-left p-1">Macro Name</th>
                <th className="text-left p-1">Params</th>
                <th className="text-right p-1">MDT Ptr</th>
              </tr>
            </thead>
            <tbody>
              {mnt.map((m) => (
                <tr key={m.index} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="p-1" style={{ color: 'var(--text-muted)' }}>{m.index}</td>
                  <td className="p-1 font-semibold" style={{ color: '#f472b6' }}>{m.name}</td>
                  <td className="p-1" style={{ color: 'var(--token-identifier)' }}>
                    {m.params.length > 0 ? m.params.join(', ') : '(none)'}
                  </td>
                  <td className="p-1 text-right" style={{ color: 'var(--accent)' }}>[{m.mdtIndex}]</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* MDT */}
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--accent)' }}>
            MDT — Macro Definition Table
          </h4>
          <table className="w-full text-xs">
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th className="text-left p-1 w-12">Idx</th>
                <th className="text-left p-1">Template Body (Positional Params &1, &2...)</th>
              </tr>
            </thead>
            <tbody>
              {mdt.map((d) => (
                <tr key={d.index} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="p-1" style={{ color: 'var(--text-muted)' }}>{d.index}</td>
                  <td className="p-1 whitespace-pre" style={{ color: d.line === 'MEND' ? '#f472b6' : 'var(--text-primary)' }}>
                    {d.line}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ALA & Expanded Source */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* ALA */}
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: '#34d399' }}>
            ALA — Argument List Array
          </h4>
          {ala.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>No macro invocations recorded.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {ala.map((entry, idx) => (
                <div key={idx} className="p-2 rounded" style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold" style={{ color: '#f472b6' }}>{entry.macroName}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>Line {entry.line}</span>
                  </div>
                  {entry.mappings.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>(no arguments)</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {entry.mappings.map((mp) => (
                        <span key={mp.index} className="px-1.5 py-0.5 rounded text-[11px]" style={{ background: 'var(--bg-tertiary)' }}>
                          <span style={{ color: 'var(--accent)' }}>&amp;{mp.index}</span>{' '}
                          <span style={{ color: 'var(--text-muted)' }}>({mp.formal})</span>{' '}
                          → <span style={{ color: 'var(--token-string)' }}>{mp.actual}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Expanded Source */}
        <div className="rounded-lg p-2.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: '#fbbf24' }}>
            Expanded Source (Input to Lexer)
          </h4>
          <pre
            className="p-2 rounded overflow-auto text-[11px] leading-relaxed"
            style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', maxHeight: '180px' }}
          >
            {expandedSource}
          </pre>
        </div>
      </div>
    </div>
  );
}

import { ExecutionResult } from '../types';

export function MacrosTab({ result }: { result: ExecutionResult | null }) {
  if (!result || !result.macros) {
    return (
      <div className="flex items-center justify-center h-full p-6 text-xs" style={{ color: 'var(--text-muted)' }}>
        Run your code to inspect Phase 0 Macro expansion tables (MNT, MDT, and ALA).
      </div>
    );
  }

  const { mnt, mdt, ala, expandedSource, expansionCount } = result.macros;

  if (mnt.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 gap-2 text-center">
        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          No macros defined in this program
        </span>
        <span className="text-xs max-w-md leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Code passed straight through Phase 0 unchanged. Pick{' '}
          <strong style={{ color: 'var(--accent)' }}>Macro Preprocessor</strong> from Examples to see MNT, MDT, and ALA tables in action.
        </span>
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-4 text-xs">
      {/* Plain-English Phase Summary */}
      <div
        className="px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-3"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}
      >
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>How Phase 0 works:</strong> Replaces every{' '}
          <code className="px-1 py-0.5 rounded font-mono text-[11px]" style={{ background: 'var(--bg-tertiary)', color: 'var(--macro)' }}>
            MACRO
          </code>{' '}
          shortcut with its expanded code before compiling.
        </p>
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(251,113,133,0.14)', color: 'var(--macro)' }}>
            {mnt.length} defined
          </span>
          <span className="px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(52,211,153,0.14)', color: 'var(--success)' }}>
            {expansionCount} expanded
          </span>
        </div>
      </div>

      {/* MNT & MDT Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* MNT */}
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <div className="mb-2">
            <h4 className="text-xs font-semibold" style={{ color: 'var(--macro)' }}>
              MNT — Macro Name Table
            </h4>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Index of macro names and where each body starts in MDT
            </p>
          </div>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th className="text-left py-1.5 px-1 font-medium">#</th>
                <th className="text-left py-1.5 px-1 font-medium">Name</th>
                <th className="text-left py-1.5 px-1 font-medium">Parameters</th>
                <th className="text-right py-1.5 px-1 font-medium">MDT Ptr</th>
              </tr>
            </thead>
            <tbody>
              {mnt.map((m) => (
                <tr key={m.index} className="row-hover" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="py-1.5 px-1" style={{ color: 'var(--text-muted)' }}>{m.index}</td>
                  <td className="py-1.5 px-1 font-semibold" style={{ color: 'var(--macro)' }}>{m.name}</td>
                  <td className="py-1.5 px-1" style={{ color: 'var(--text-primary)' }}>
                    {m.params.length > 0 ? m.params.join(', ') : '(none)'}
                  </td>
                  <td className="py-1.5 px-1 text-right" style={{ color: 'var(--accent)' }}>[{m.mdtIndex}]</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* MDT */}
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <div className="mb-2">
            <h4 className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              MDT — Macro Definition Table
            </h4>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Stored templates using positional placeholders (&amp;1, &amp;2…)
            </p>
          </div>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th className="text-left py-1.5 px-1 w-10 font-medium">Idx</th>
                <th className="text-left py-1.5 px-1 font-medium">Template Line</th>
              </tr>
            </thead>
            <tbody>
              {mdt.map((d) => (
                <tr key={d.index} className="row-hover" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="py-1.5 px-1" style={{ color: 'var(--text-muted)' }}>{d.index}</td>
                  <td className="py-1.5 px-1 whitespace-pre" style={{ color: d.line === 'MEND' ? 'var(--macro)' : 'var(--text-primary)' }}>
                    {d.line}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ALA & Expanded Source */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* ALA */}
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <div className="mb-2">
            <h4 className="text-xs font-semibold" style={{ color: 'var(--success)' }}>
              ALA — Argument List Array
            </h4>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Maps real values passed into each macro invocation
            </p>
          </div>
          {ala.length === 0 ? (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>No macro calls recorded.</div>
          ) : (
            <div className="flex flex-col gap-2 font-mono">
              {ala.map((entry, idx) => (
                <div key={idx} className="p-2 rounded-md" style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold" style={{ color: 'var(--macro)' }}>{entry.macroName}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>Line {entry.line}</span>
                  </div>
                  {entry.mappings.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>(no arguments)</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {entry.mappings.map((mp) => (
                        <span key={mp.index} className="px-2 py-0.5 rounded text-[11px]" style={{ background: 'var(--bg-tertiary)' }}>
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
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <div className="mb-2">
            <h4 className="text-xs font-semibold" style={{ color: 'var(--warning)' }}>
              Expanded Source Code
            </h4>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Final preprocessed code fed directly into the Lexer
            </p>
          </div>
          <pre
            className="p-2.5 rounded-md overflow-auto text-[11.5px] font-mono leading-relaxed"
            style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', maxHeight: '220px' }}
          >
            {expandedSource}
          </pre>
        </div>
      </div>
    </div>
  );
}

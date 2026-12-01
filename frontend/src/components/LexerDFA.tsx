export function LexerDFA() {
  return (
    <div className="rounded-lg p-3.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h4 className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            Lexer State Machine (DFA)
          </h4>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            How the scanner reads one character at a time from S0 into accepting token states
          </p>
        </div>
        <div className="flex items-center gap-3 text-[10px]" style={{ color: 'var(--text-muted)' }}>
          <span>◎ Double circle = Valid token emitted</span>
          <span>┄ Dashed = Error recovery</span>
        </div>
      </div>

      <div className="overflow-auto">
        <svg
          className="w-full max-w-3xl h-auto"
          viewBox="0 0 760 240"
          xmlns="http://www.w3.org/2000/svg"
          style={{ fontFamily: "'JetBrains Mono', monospace" }}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#7b8ba3" />
            </marker>
          </defs>

          {/* Start arrow */}
          <line x1="12" y1="120" x2="48" y2="120" stroke="#38bdf8" strokeWidth="2" markerEnd="url(#arrow)" />
          <text x="10" y="108" fill="#38bdf8" fontSize="9" fontWeight="600">START</text>

          {/* S0 Start State */}
          <circle cx="80" cy="120" r="28" fill="#172030" stroke="#38bdf8" strokeWidth="2" />
          <text x="80" y="124" textAnchor="middle" fill="#eef2f7" fontSize="11" fontWeight="700">S0</text>

          {/* S0 -> IDENT / KEYWORD */}
          <path d="M 103 102 Q 160 40 230 35" fill="none" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="165" y="42" textAnchor="middle" fill="#93c5fd" fontSize="9">[A-Za-z_]</text>
          <circle cx="264" cy="35" r="24" fill="#111722" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="264" cy="35" r="20" fill="none" stroke="#38bdf8" strokeWidth="1" />
          <text x="264" y="33" textAnchor="middle" fill="#38bdf8" fontSize="9.5" fontWeight="700">IDENT</text>
          <text x="264" y="45" textAnchor="middle" fill="#a7b5ca" fontSize="8">or KW</text>

          {/* S0 -> INTEGER -> FLOAT */}
          <line x1="108" y1="115" x2="236" y2="95" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="172" y="96" textAnchor="middle" fill="#fbbf24" fontSize="9">[0-9]</text>
          <circle cx="264" cy="95" r="24" fill="#111722" stroke="#fbbf24" strokeWidth="2" />
          <circle cx="264" cy="95" r="20" fill="none" stroke="#fbbf24" strokeWidth="1" />
          <text x="264" y="98" textAnchor="middle" fill="#fbbf24" fontSize="9.5" fontWeight="700">INT</text>

          {/* INT -> DOT -> FLOAT */}
          <line x1="288" y1="95" x2="386" y2="95" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="336" y="88" textAnchor="middle" fill="#f59e0b" fontSize="9">'.'</text>
          <circle cx="412" cy="95" r="20" fill="#111722" stroke="#a7b5ca" strokeWidth="1.5" />
          <text x="412" y="98" textAnchor="middle" fill="#eef2f7" fontSize="9">DOT</text>

          <line x1="432" y1="95" x2="528" y2="95" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="480" y="88" textAnchor="middle" fill="#f59e0b" fontSize="9">[0-9]+</text>
          <circle cx="556" cy="95" r="24" fill="#111722" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="556" cy="95" r="20" fill="none" stroke="#f59e0b" strokeWidth="1" />
          <text x="556" y="98" textAnchor="middle" fill="#f59e0b" fontSize="9.5" fontWeight="700">FLOAT</text>

          {/* DOT -> ERROR */}
          <line x1="428" y1="108" x2="656" y2="195" stroke="#f87171" strokeWidth="1.25" strokeDasharray="3,3" markerEnd="url(#arrow)" />
          <text x="560" y="148" fill="#f87171" fontSize="8.5">non-digit / 2nd '.'</text>

          {/* S0 -> STRING */}
          <line x1="108" y1="126" x2="236" y2="152" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="172" y="135" textAnchor="middle" fill="#34d399" fontSize="9">'"'</text>
          <circle cx="264" cy="155" r="20" fill="#111722" stroke="#34d399" strokeWidth="1.5" />
          <text x="264" y="158" textAnchor="middle" fill="#eef2f7" fontSize="9">STR*</text>

          <line x1="284" y1="155" x2="386" y2="155" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="335" y="148" textAnchor="middle" fill="#34d399" fontSize="9">closing '"'</text>
          <circle cx="414" cy="155" r="24" fill="#111722" stroke="#34d399" strokeWidth="2" />
          <circle cx="414" cy="155" r="20" fill="none" stroke="#34d399" strokeWidth="1" />
          <text x="414" y="158" textAnchor="middle" fill="#34d399" fontSize="9.5" fontWeight="700">STRING</text>

          {/* S0 -> OP / DELIM / COMMENT */}
          <path d="M 98 143 Q 150 205 236 208" fill="none" stroke="#7b8ba3" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <text x="155" y="200" textAnchor="middle" fill="#fb923c" fontSize="9">+ - * / = [ ] ( ) , #</text>
          <circle cx="264" cy="208" r="24" fill="#111722" stroke="#fb923c" strokeWidth="2" />
          <circle cx="264" cy="208" r="20" fill="none" stroke="#fb923c" strokeWidth="1" />
          <text x="264" y="206" textAnchor="middle" fill="#fb923c" fontSize="9" fontWeight="700">OP /</text>
          <text x="264" y="218" textAnchor="middle" fill="#a7b5ca" fontSize="8">DELIM</text>

          {/* ERROR State */}
          <circle cx="684" cy="204" r="24" fill="#111722" stroke="#f87171" strokeWidth="2" />
          <text x="684" y="208" textAnchor="middle" fill="#f87171" fontSize="9.5" fontWeight="700">ERROR</text>
          <text x="684" y="170" textAnchor="middle" fill="#a7b5ca" fontSize="8.5">Recovery: skip &amp; continue</text>
        </svg>
      </div>
    </div>
  );
}

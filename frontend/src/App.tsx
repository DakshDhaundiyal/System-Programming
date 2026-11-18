import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Play, RotateCcw, ChevronDown, Terminal, Braces, Table,
  AlertTriangle, BookOpen, Loader2, WifiOff, Zap, Layers,
  GitBranch, Bug
} from 'lucide-react';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, Decoration, DecorationSet } from '@codemirror/view';
import { EditorState, StateField, StateEffect } from '@codemirror/state';
import { bracketMatching } from '@codemirror/language';
import { defaultKeymap, indentWithTab, history, historyKeymap } from '@codemirror/commands';
import { miniLangLanguage } from './minilang-lang';
import { executeCode, healthCheck } from './api';
import { ExecutionResult, ErrorEntry, SymbolEntry } from './types';
import { EXAMPLES } from './examples';
import { MacrosTab } from './components/MacrosTab';
import { IRTab } from './components/IRTab';
import { ASTGraph } from './components/ASTGraph';
import { LexerDFA } from './components/LexerDFA';
import { DebuggerBar } from './components/DebuggerBar';
import './index.css';

// --- Editor Line Decorations (Errors, Warnings, Debugger Active Line) ---
interface LineDecorPayload {
  errors: number[];
  warnings: number[];
  debugLine: number | null;
}

const setLineDecors = StateEffect.define<LineDecorPayload>();

const lineDecorField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    for (const e of tr.effects) {
      if (e.is(setLineDecors)) {
        const lineClasses = new Map<number, string>();
        for (const l of e.value.warnings) {
          if (l >= 1 && l <= tr.state.doc.lines) lineClasses.set(l, 'cm-warning-line');
        }
        for (const l of e.value.errors) {
          if (l >= 1 && l <= tr.state.doc.lines) lineClasses.set(l, 'cm-error-line');
        }
        if (e.value.debugLine && e.value.debugLine >= 1 && e.value.debugLine <= tr.state.doc.lines) {
          lineClasses.set(e.value.debugLine, 'cm-debug-line');
        }
        const sortedLines = Array.from(lineClasses.keys()).sort((a, b) => a - b);
        const ranges = sortedLines.map((line) => {
          const lineObj = tr.state.doc.line(line);
          return Decoration.line({ class: lineClasses.get(line)! }).range(lineObj.from);
        });
        return Decoration.set(ranges);
      }
    }
    return decorations;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// --- Tabs (7 Focused Tabs) ---
type TabId = 'macros' | 'tokens' | 'ast' | 'ir' | 'symbols' | 'errors' | 'grammar';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'macros', label: 'Macros', icon: <Layers size={13} /> },
  { id: 'tokens', label: 'Tokens', icon: <Table size={13} /> },
  { id: 'ast', label: 'AST', icon: <Braces size={13} /> },
  { id: 'ir', label: 'IR / TAC', icon: <GitBranch size={13} /> },
  { id: 'symbols', label: 'Symbols & Stack', icon: <Zap size={13} /> },
  { id: 'errors', label: 'Diagnostics', icon: <AlertTriangle size={13} /> },
  { id: 'grammar', label: 'Grammar & DFA', icon: <BookOpen size={13} /> },
];

const PHASE_TO_TAB: Record<string, TabId> = {
  macro: 'macros',
  lexer: 'tokens',
  parser: 'ast',
  semantic: 'errors',
  ir: 'ir',
  runtime: 'symbols',
};

function App() {
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('tokens');
  const [backendOnline, setBackendOnline] = useState(true);
  const [showExamples, setShowExamples] = useState(false);

  // Time-travel step debugger state
  const [debugMode, setDebugMode] = useState(false);
  const [debugStep, setDebugStep] = useState(0);
  const [debugPlaying, setDebugPlaying] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const examplesRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef(code);
  codeRef.current = code;

  const updateEditorDecors = useCallback(
    (res: ExecutionResult | null, activeDebugLine: number | null) => {
      if (!viewRef.current) return;
      const errors = res ? res.errors.filter((e) => e.line > 0).map((e) => e.line) : [];
      const warnings = res && res.warnings ? res.warnings.filter((w) => w.line > 0).map((w) => w.line) : [];
      viewRef.current.dispatch({
        effects: setLineDecors.of({ errors, warnings, debugLine: activeDebugLine }),
      });
    },
    []
  );

  const jumpToLine = useCallback((line: number) => {
    if (!viewRef.current || line < 1) return;
    const doc = viewRef.current.state.doc;
    if (line > doc.lines) return;
    const lineObj = doc.line(line);
    viewRef.current.dispatch({
      selection: { anchor: lineObj.from },
      scrollIntoView: true,
    });
  }, []);

  const runCode = useCallback(async (enterDebug = false) => {
    setLoading(true);
    setDebugPlaying(false);
    try {
      const res = await executeCode(codeRef.current);
      setResult(res);
      setBackendOnline(true);

      if (enterDebug && res.trace && res.trace.length > 0) {
        setDebugMode(true);
        setDebugStep(0);
        setActiveTab('symbols');
        const firstLine = res.trace[0].line;
        updateEditorDecors(res, firstLine);
        jumpToLine(firstLine);
      } else {
        setDebugMode(false);
        setDebugStep(0);
        updateEditorDecors(res, null);

        if (res.errors.length > 0) {
          setActiveTab('errors');
        } else if (res.macros && res.macros.mnt.length > 0) {
          setActiveTab('macros');
        }
      }
    } catch {
      setBackendOnline(false);
      setResult(null);
      setDebugMode(false);
    } finally {
      setLoading(false);
    }
  }, [updateEditorDecors, jumpToLine]);

  useEffect(() => {
    if (debugMode && result && result.trace && result.trace[debugStep]) {
      const line = result.trace[debugStep].line;
      updateEditorDecors(result, line);
      jumpToLine(line);
    } else if (!debugMode && result) {
      updateEditorDecors(result, null);
    }
  }, [debugMode, debugStep, result, updateEditorDecors, jumpToLine]);

  useEffect(() => {
    if (!debugPlaying || !debugMode || !result?.trace?.length) return;
    const timer = setInterval(() => {
      setDebugStep((prev) => {
        if (prev >= result.trace.length - 1) {
          setDebugPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 550);
    return () => clearInterval(timer);
  }, [debugPlaying, debugMode, result]);

  useEffect(() => {
    if (!editorRef.current || viewRef.current) return;

    const runKeymap = keymap.of([
      { key: 'Ctrl-Enter', run: () => { runCode(false); return true; } },
      { key: 'Mod-Enter', run: () => { runCode(false); return true; } },
    ]);

    const state = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        bracketMatching(),
        history(),
        miniLangLanguage,
        lineDecorField,
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        runKeymap,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) setCode(update.state.doc.toString());
        }),
        EditorView.theme({
          '&': { height: '100%' },
          '.cm-scroller': { overflow: 'auto' },
        }),
      ],
    });

    viewRef.current = new EditorView({ state, parent: editorRef.current });
    healthCheck().then(setBackendOnline);

    return () => {
      viewRef.current?.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (examplesRef.current && !examplesRef.current.contains(e.target as Node)) {
        setShowExamples(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const setEditorCode = (newCode: string) => {
    setCode(newCode);
    if (viewRef.current) {
      viewRef.current.dispatch({
        changes: { from: 0, to: viewRef.current.state.doc.length, insert: newCode },
        effects: setLineDecors.of({ errors: [], warnings: [], debugLine: null }),
      });
    }
  };

  const selectExample = (index: number) => {
    setEditorCode(EXAMPLES[index].code);
    setShowExamples(false);
    setResult(null);
    setDebugMode(false);
    setDebugPlaying(false);
  };

  const reset = () => {
    setEditorCode(EXAMPLES[0].code);
    setResult(null);
    setDebugMode(false);
    setDebugPlaying(false);
  };

  const phases = result?.phases;
  const activeTraceStep = debugMode && result?.trace ? result.trace[debugStep] : null;
  const displayedOutput = activeTraceStep ? activeTraceStep.output : result?.output || [];
  const displayedSymbols: SymbolEntry[] = activeTraceStep ? activeTraceStep.symbols : result?.symbols || [];
  const displayedStack = activeTraceStep ? activeTraceStep.callStack : ['global'];
  const totalDiagnostics = (result?.errors.length || 0) + (result?.warnings?.length || 0);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Clean Header */}
      <header
        className="flex items-center justify-between px-4 py-2 shrink-0 gap-2"
        style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              className="text-base font-bold tracking-tight"
              style={{
                background: 'linear-gradient(135deg, var(--accent-start), var(--accent-end))',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              MiniLang
            </span>
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
              style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
            >
              v2.0
            </span>
          </div>

          {/* Examples Dropdown */}
          <div className="relative" ref={examplesRef}>
            <button
              onClick={() => setShowExamples(!showExamples)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors"
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              Examples
              <ChevronDown size={12} />
            </button>

            {showExamples && (
              <div
                className="absolute top-full left-0 mt-1 py-1 rounded-lg shadow-2xl z-50 min-w-[260px]"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
              >
                {EXAMPLES.map((ex, i) => (
                  <button
                    key={i}
                    onClick={() => selectExample(i)}
                    className="w-full text-left px-3 py-2 text-xs transition-colors flex flex-col gap-0.5 hover:bg-indigo-500/15"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <span className="font-medium">{ex.name}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                      {ex.description}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!backendOnline && (
            <div
              className="flex items-center gap-1.5 px-2 py-1 rounded text-xs"
              style={{ background: 'rgba(248,113,113,0.1)', color: 'var(--error)' }}
            >
              <WifiOff size={12} /> Offline
            </div>
          )}
          <button
            onClick={() => runCode(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-all"
            style={{
              background: debugMode ? 'rgba(6,182,212,0.2)' : 'var(--bg-tertiary)',
              color: '#22d3ee',
              border: '1px solid rgba(6,182,212,0.4)',
            }}
            title="Run & Step-Through with Time-Travel Debugger"
          >
            <Bug size={12} />
            Step Debug
          </button>
          <button
            onClick={() => runCode(false)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all"
            style={{
              background: loading
                ? 'var(--bg-tertiary)'
                : 'linear-gradient(135deg, var(--accent-start), var(--accent-end))',
              color: '#fff',
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            {loading ? 'Running...' : 'Run'}
            <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: '10px' }}>Ctrl↵</span>
          </button>
          <button
            onClick={reset}
            className="flex items-center gap-1 px-2 py-1.5 rounded text-xs"
            style={{ color: 'var(--text-muted)', border: '1px solid var(--border)' }}
            title="Reset Editor"
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </header>

      {/* 6-Phase Pipeline Strip */}
      {phases && (
        <div
          className="flex items-center gap-1 px-4 py-1.5 text-[11px] shrink-0 overflow-x-auto"
          style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}
        >
          <span style={{ color: 'var(--text-muted)' }}>Pipeline:</span>
          {(['macro', 'lexer', 'parser', 'semantic', 'ir', 'runtime'] as const).map((phase, i) => {
            const status = phases[phase] || 'skipped';
            const colors: Record<string, { bg: string; text: string }> = {
              ok: { bg: 'rgba(52,211,153,0.12)', text: 'var(--success)' },
              error: { bg: 'rgba(248,113,113,0.12)', text: 'var(--error)' },
              skipped: { bg: 'rgba(107,114,128,0.12)', text: 'var(--skipped)' },
            };
            const { bg, text } = colors[status] || colors.skipped;
            return (
              <div key={phase} className="flex items-center gap-1 shrink-0">
                {i > 0 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
                <button
                  onClick={() => setActiveTab(PHASE_TO_TAB[phase])}
                  className="px-2 py-0.5 rounded font-medium uppercase tracking-wide hover:opacity-85 cursor-pointer"
                  style={{ background: bg, color: text, fontSize: '10px' }}
                >
                  {phase}: {status}
                </button>
              </div>
            );
          })}
          {result && (
            <span className="ml-auto shrink-0 pl-3" style={{ color: 'var(--text-muted)' }}>
              {result.executionTimeMs.toFixed(1)}ms
              {result.trace?.length > 0 && ` · ${result.trace.length} steps`}
            </span>
          )}
        </div>
      )}

      {/* Time-Travel Debugger Toolbar */}
      {debugMode && result && result.trace && result.trace.length > 0 && (
        <DebuggerBar
          trace={result.trace}
          stepIndex={debugStep}
          isPlaying={debugPlaying}
          onStepChange={(idx) => {
            setDebugPlaying(false);
            setDebugStep(idx);
          }}
          onTogglePlay={() => {
            if (debugStep >= result.trace.length - 1) setDebugStep(0);
            setDebugPlaying((p) => !p);
          }}
          onExit={() => {
            setDebugMode(false);
            setDebugPlaying(false);
          }}
        />
      )}

      {/* Main Content */}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row">
        {/* Editor */}
        <div className="flex-1 min-h-0 flex flex-col" style={{ borderRight: '1px solid var(--border)' }}>
          <div
            className="px-3 py-1.5 text-xs font-medium shrink-0 flex items-center justify-between"
            style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <div className="flex items-center gap-2">
              <Terminal size={12} />
              Editor
            </div>
            {debugMode && activeTraceStep && (
              <span className="text-[11px] font-mono" style={{ color: '#22d3ee' }}>
                ● Paused at Line {activeTraceStep.line}
              </span>
            )}
          </div>
          <div ref={editorRef} className="flex-1 min-h-0 overflow-auto" style={{ background: 'var(--bg-primary)' }} />
        </div>

        {/* Output Panel */}
        <div className="flex-1 min-h-0 flex flex-col" style={{ maxWidth: '100%' }}>
          <div
            className="px-3 py-1.5 text-xs font-medium shrink-0 flex items-center gap-2"
            style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <Terminal size={12} />
            Output {debugMode && <span style={{ color: '#22d3ee' }}>(at Step {debugStep + 1})</span>}
          </div>
          <div
            className="flex-1 min-h-0 overflow-auto p-3"
            style={{ background: 'var(--bg-primary)', fontFamily: "'JetBrains Mono', monospace", fontSize: '13px' }}
          >
            {!backendOnline ? (
              <div className="flex flex-col items-center justify-center h-full gap-3" style={{ color: 'var(--text-muted)' }}>
                <WifiOff size={32} />
                <div className="text-sm">Backend is offline</div>
                <div className="text-xs">Start the server: <code style={{ color: 'var(--accent)' }}>npm run dev</code></div>
              </div>
            ) : !result ? (
              <div className="flex flex-col items-center justify-center h-full gap-2" style={{ color: 'var(--text-muted)' }}>
                <Play size={24} />
                <div className="text-xs">Press Run (Ctrl+Enter) or Step Debug to execute</div>
              </div>
            ) : displayedOutput.length === 0 && result.errors.length === 0 ? (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {debugMode ? 'No output printed up to this step.' : 'No output produced.'}
              </div>
            ) : (
              <div className="flex flex-col gap-0.5">
                {displayedOutput.map((line, i) => (
                  <div key={i} className="whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                    {line}
                  </div>
                ))}
                {!debugMode &&
                  result.errors
                    .filter((e) => e.phase === 'runtime')
                    .map((err, i) => (
                      <div key={`err-${i}`} className="mt-1" style={{ color: 'var(--error)' }}>
                        ✗ {err.message}
                      </div>
                    ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Tabs */}
      <div className="shrink-0 flex flex-col" style={{ height: '300px', borderTop: '1px solid var(--border)' }}>
        <div
          className="flex items-center gap-0.5 px-2 shrink-0 overflow-x-auto"
          style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors relative shrink-0"
              style={{
                color: activeTab === tab.id ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {tab.icon}
              {tab.label}
              {tab.id === 'macros' && result?.macros && result.macros.mnt.length > 0 && (
                <span className="px-1.5 rounded-full text-[10px] font-semibold" style={{ background: 'rgba(244,114,182,0.16)', color: '#f472b6' }}>
                  {result.macros.mnt.length}
                </span>
              )}
              {tab.id === 'ir' && result?.ir && result.ir.optimizations.length > 0 && (
                <span className="px-1.5 rounded-full text-[10px] font-semibold" style={{ background: 'rgba(52,211,153,0.16)', color: 'var(--success)' }}>
                  -{result.ir.reductionPercent.toFixed(0)}%
                </span>
              )}
              {tab.id === 'errors' && totalDiagnostics > 0 && (
                <span
                  className="px-1.5 py-0 rounded-full text-[10px] font-semibold"
                  style={{
                    background: result && result.errors.length > 0 ? 'rgba(248,113,113,0.18)' : 'rgba(251,191,36,0.18)',
                    color: result && result.errors.length > 0 ? 'var(--error)' : 'var(--warning)',
                  }}
                >
                  {totalDiagnostics}
                </span>
              )}
              {activeTab === tab.id && (
                <div
                  className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full"
                  style={{ background: 'linear-gradient(90deg, var(--accent-start), var(--accent-end))' }}
                />
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-auto" style={{ background: 'var(--bg-primary)' }}>
          {activeTab === 'macros' && <MacrosTab result={result} />}
          {activeTab === 'tokens' && <TokensTab result={result} />}
          {activeTab === 'ast' && <ASTTab result={result} />}
          {activeTab === 'ir' && <IRTab result={result} />}
          {activeTab === 'symbols' && (
            <SymbolsTab
              result={result}
              symbols={displayedSymbols}
              callStack={displayedStack}
              debugMode={debugMode}
            />
          )}
          {activeTab === 'errors' && <ErrorsTab result={result} jumpToLine={jumpToLine} />}
          {activeTab === 'grammar' && <GrammarTab />}
        </div>
      </div>
    </div>
  );
}

// ==================== TOKENS TAB ====================
function TokensTab({ result }: { result: ExecutionResult | null }) {
  if (!result) return <EmptyPanel message="Run code to see tokens" />;

  const tokenColors: Record<string, string> = {
    KEYWORD: 'var(--token-keyword)',
    IDENTIFIER: 'var(--token-identifier)',
    INTEGER: 'var(--token-integer)',
    FLOAT: 'var(--token-float)',
    STRING: 'var(--token-string)',
    OPERATOR: 'var(--token-operator)',
    DELIMITER: 'var(--token-delimiter)',
    NEWLINE: 'var(--token-delimiter)',
    COMMENT: 'var(--token-comment)',
    EOF: 'var(--token-delimiter)',
    ERROR: 'var(--token-error)',
  };

  return (
    <div className="p-2">
      <table className="w-full text-xs" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
        <thead>
          <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
            <th className="text-left p-1.5 font-medium">Index</th>
            <th className="text-left p-1.5 font-medium">Type</th>
            <th className="text-left p-1.5 font-medium">Lexeme</th>
            <th className="text-right p-1.5 font-medium">Line</th>
            <th className="text-right p-1.5 font-medium">Col</th>
          </tr>
        </thead>
        <tbody>
          {result.tokens.map((tok, i) => (
            <tr key={i} className="hover:bg-indigo-500/10" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
              <td className="p-1.5" style={{ color: 'var(--text-muted)' }}>{tok.index}</td>
              <td className="p-1.5">
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                  style={{
                    background: `${tokenColors[tok.type] || 'var(--text-muted)'}18`,
                    color: tokenColors[tok.type] || 'var(--text-muted)',
                  }}
                >
                  {tok.type}
                </span>
              </td>
              <td className="p-1.5" style={{ color: 'var(--text-primary)' }}>
                {tok.lexeme === '\\n' ? (
                  <span style={{ color: 'var(--text-muted)' }}>↵</span>
                ) : tok.lexeme === '' ? (
                  <span style={{ color: 'var(--text-muted)' }}>eof</span>
                ) : (
                  tok.lexeme
                )}
              </td>
              <td className="p-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{tok.line}</td>
              <td className="p-1.5 text-right" style={{ color: 'var(--text-muted)' }}>{tok.col}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ==================== AST TAB (VISUAL SVG GRAPH + TREE) ====================
function ASTTab({ result }: { result: ExecutionResult | null }) {
  const [viewMode, setViewMode] = useState<'graph' | 'tree'>('graph');
  if (!result || !result.ast) return <EmptyPanel message="Run code to see AST" />;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-3 py-1.5 shrink-0" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>AST View:</span>
        <button
          onClick={() => setViewMode('graph')}
          className="px-2 py-0.5 rounded text-[11px] font-medium"
          style={{
            background: viewMode === 'graph' ? 'var(--accent-dim)' : 'transparent',
            color: viewMode === 'graph' ? 'var(--accent)' : 'var(--text-muted)',
          }}
        >
          Visual SVG Graph
        </button>
        <button
          onClick={() => setViewMode('tree')}
          className="px-2 py-0.5 rounded text-[11px] font-medium"
          style={{
            background: viewMode === 'tree' ? 'var(--accent-dim)' : 'transparent',
            color: viewMode === 'tree' ? 'var(--accent)' : 'var(--text-muted)',
          }}
        >
          Expandable Tree
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {viewMode === 'graph' ? (
          <ASTGraph ast={result.ast} />
        ) : (
          <div className="p-3" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '12px' }}>
            <ASTNodeView node={result.ast} depth={0} />
          </div>
        )}
      </div>
    </div>
  );
}

function ASTNodeView({ node, depth }: { node: Record<string, unknown>; depth: number }) {
  const [expanded, setExpanded] = useState(depth < 3);
  if (!node || typeof node !== 'object') return null;

  const nodeType = node.type as string;
  const line = node.line as number;
  const col = node.col as number;

  const nodeColors: Record<string, string> = {
    Program: '#818cf8', FuncDef: '#f472b6', Assign: '#c084fc', IndexAssign: '#a855f7',
    Print: '#34d399', If: '#fbbf24', Elif: '#f59e0b', While: '#f59e0b', For: '#fb923c',
    Return: '#ec4899', Break: '#f87171', Continue: '#fb7185', CallExpr: '#22d3ee',
    ArrayLiteral: '#2dd4bf', IndexExpr: '#14b8a6', BinaryExpr: '#f87171',
    UnaryExpr: '#fb923c', Literal: '#60a5fa', Variable: '#93c5fd',
  };

  const childKeys = Object.keys(node).filter(
    (k) =>
      k !== 'type' && k !== 'line' && k !== 'col' && k !== 'valueType' &&
      (typeof node[k] === 'object' || k === 'name' || k === 'op' || k === 'value')
  );

  return (
    <div style={{ marginLeft: depth > 0 ? 16 : 0 }}>
      <div className="flex items-center gap-1 py-0.5 cursor-pointer select-none" onClick={() => setExpanded(!expanded)}>
        <span style={{ color: 'var(--text-muted)', width: '12px', fontSize: '10px' }}>
          {childKeys.length > 0 ? (expanded ? '▼' : '▶') : ' '}
        </span>
        <span
          className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
          style={{
            background: `${nodeColors[nodeType] || '#6b7280'}20`,
            color: nodeColors[nodeType] || '#6b7280',
          }}
        >
          {nodeType}
        </span>
        {typeof node.name === 'string' && node.name && (
          <span style={{ color: 'var(--token-identifier)' }}>{node.name}</span>
        )}
        {typeof node.op === 'string' && node.op && (
          <span style={{ color: 'var(--token-operator)' }}>{node.op}</span>
        )}
        {nodeType === 'Literal' && (
          <span style={{ color: 'var(--token-string)' }}>
            {String(node.value)}{' '}
            <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>({node.valueType as string})</span>
          </span>
        )}
        <span style={{ color: 'var(--text-muted)', fontSize: '10px', marginLeft: 'auto' }}>
          {line}:{col}
        </span>
      </div>

      {expanded &&
        childKeys.map((key) => {
          const val = node[key];
          if (Array.isArray(val)) {
            if (key === 'params') {
              return (
                <div key={key} style={{ marginLeft: 16, color: 'var(--text-muted)', fontSize: '11px' }}>
                  params: [{(val as string[]).join(', ')}]
                </div>
              );
            }
            return (
              <div key={key} style={{ marginLeft: 16 }}>
                <div className="py-0.5" style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{key}:</div>
                {val.map((child: Record<string, unknown>, i: number) => (
                  <ASTNodeView key={i} node={child} depth={depth + 1} />
                ))}
                {val.length === 0 && (
                  <span className="ml-4" style={{ color: 'var(--text-muted)', fontSize: '10px' }}>(empty)</span>
                )}
              </div>
            );
          }
          if (val && typeof val === 'object' && 'type' in (val as Record<string, unknown>)) {
            return (
              <div key={key} style={{ marginLeft: 16 }}>
                <div className="py-0.5" style={{ color: 'var(--text-muted)', fontSize: '10px' }}>{key}:</div>
                <ASTNodeView node={val as Record<string, unknown>} depth={depth + 1} />
              </div>
            );
          }
          return null;
        })}
    </div>
  );
}

// ==================== SYMBOLS & CALL STACK TAB ====================
function SymbolsTab({
  result,
  symbols,
  callStack,
  debugMode,
}: {
  result: ExecutionResult | null;
  symbols: SymbolEntry[];
  callStack: string[];
  debugMode: boolean;
}) {
  if (!result) return <EmptyPanel message="Run code to see scoped symbol table & call stack" />;

  return (
    <div className="p-3 flex flex-col gap-3 text-xs" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
        <span className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
          {debugMode ? 'Live Call Stack:' : 'Active Stack:'}
        </span>
        {callStack.map((frame, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
            <span
              className="px-2 py-0.5 rounded text-[11px] font-semibold"
              style={{
                background: i === callStack.length - 1 ? 'rgba(244,114,182,0.18)' : 'var(--bg-tertiary)',
                color: i === callStack.length - 1 ? '#f472b6' : 'var(--text-secondary)',
              }}
            >
              {frame}
            </span>
          </span>
        ))}
        <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>
          Peak Call Depth: {result.maxCallDepth}
        </span>
      </div>

      {symbols.length === 0 ? (
        <div className="text-center py-6" style={{ color: 'var(--text-muted)' }}>No variables in scope</div>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th className="text-left p-1.5 font-medium">Name</th>
              <th className="text-left p-1.5 font-medium">Type</th>
              <th className="text-left p-1.5 font-medium">Value</th>
              <th className="text-left p-1.5 font-medium">Scope</th>
            </tr>
          </thead>
          <tbody>
            {symbols.map((sym, i) => (
              <tr key={i} className="hover:bg-indigo-500/10" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td className="p-1.5" style={{ color: 'var(--token-identifier)' }}>{sym.name}</td>
                <td className="p-1.5">
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                    style={{
                      background: sym.type === 'func' ? 'rgba(244,114,182,0.15)' : sym.type === 'array' ? 'rgba(45,212,191,0.15)' : 'rgba(96,165,250,0.12)',
                      color: sym.type === 'func' ? '#f472b6' : sym.type === 'array' ? '#2dd4bf' : '#60a5fa',
                    }}
                  >
                    {sym.type}
                  </span>
                </td>
                <td className="p-1.5" style={{ color: 'var(--text-primary)' }}>{sym.value}</td>
                <td className="p-1.5">
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px]"
                    style={{
                      background: sym.scope === 'global' ? 'var(--bg-tertiary)' : 'rgba(6,182,212,0.15)',
                      color: sym.scope === 'global' ? 'var(--text-muted)' : '#22d3ee',
                    }}
                  >
                    {sym.scope}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ==================== DIAGNOSTICS (ERRORS + WARNINGS) TAB ====================
function ErrorsTab({
  result,
  jumpToLine,
}: {
  result: ExecutionResult | null;
  jumpToLine: (line: number) => void;
}) {
  if (!result) return <EmptyPanel message="Run code to see errors & semantic warnings" />;

  const errors = result.errors || [];
  const warnings = result.warnings || [];

  if (errors.length === 0 && warnings.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--success)' }}>
          ✓ No errors or semantic warnings
        </div>
      </div>
    );
  }

  const groupedErrors: Record<string, ErrorEntry[]> = {};
  for (const err of errors) {
    if (!groupedErrors[err.phase]) groupedErrors[err.phase] = [];
    groupedErrors[err.phase].push(err);
  }

  return (
    <div className="p-3 flex flex-col gap-3">
      {Object.entries(groupedErrors).map(([phase, list]) => (
        <div key={phase}>
          <div className="flex items-center gap-2 mb-1.5">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase"
              style={{ background: 'rgba(248,113,113,0.12)', color: 'var(--error)' }}
            >
              {phase} error
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {list.length} error{list.length > 1 ? 's' : ''}
            </span>
          </div>
          {list.map((err, i) => (
            <div
              key={i}
              className="flex items-start gap-2 py-1.5 px-2 rounded text-xs cursor-pointer hover:bg-red-500/10"
              style={{ color: 'var(--text-primary)' }}
              onClick={() => jumpToLine(err.line)}
            >
              <AlertTriangle size={12} style={{ color: 'var(--error)', marginTop: '1px', flexShrink: 0 }} />
              <div className="flex flex-col gap-0.5">
                <span>{err.message}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                  {err.type} — Line {err.line}, Col {err.col}
                </span>
              </div>
            </div>
          ))}
        </div>
      ))}

      {warnings.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase"
              style={{ background: 'rgba(251,191,36,0.15)', color: 'var(--warning)' }}
            >
              semantic warning
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {warnings.length} warning{warnings.length > 1 ? 's' : ''} (non-blocking)
            </span>
          </div>
          {warnings.map((w, i) => (
            <div
              key={i}
              className="flex items-start gap-2 py-1.5 px-2 rounded text-xs cursor-pointer hover:bg-amber-500/10"
              style={{ color: 'var(--text-primary)' }}
              onClick={() => jumpToLine(w.line)}
            >
              <AlertTriangle size={12} style={{ color: 'var(--warning)', marginTop: '1px', flexShrink: 0 }} />
              <div className="flex flex-col gap-0.5">
                <span>{w.message}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                  {w.type} — Line {w.line}, Col {w.col}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== GRAMMAR & LEXER DFA TAB ====================
function GrammarTab() {
  return (
    <div className="p-4 overflow-auto text-xs flex flex-col gap-5" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <div className="flex flex-col lg:flex-row gap-6">
        <div className="flex-1">
          <h3 className="text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            Context-Free Grammar (MiniLang v2.0)
          </h3>
          <div className="flex flex-col gap-1" style={{ color: 'var(--text-secondary)' }}>
            <GrammarRule rule="macro" def="MACRO ID '(' params? ')' NL lines MEND" />
            <GrammarRule rule="program" def="statement*" />
            <GrammarRule rule="statement" def="SET ID ('[' expr ']')? '=' expr NL" />
            <GrammarRule rule="" def="| PRINT expr NL | ID '(' args? ')' NL" />
            <GrammarRule rule="" def="| IF expr NL block (ELIF expr NL block)* (ELSE NL block)? END" />
            <GrammarRule rule="" def="| WHILE expr NL block END" />
            <GrammarRule rule="" def="| FOR ID '=' expr TO expr (STEP expr)? NL block END" />
            <GrammarRule rule="" def="| FUNC ID '(' params? ')' NL block END" />
            <GrammarRule rule="" def="| RETURN expr? NL | BREAK NL | CONTINUE NL" />
            <div className="my-1" style={{ borderTop: '1px solid var(--border-subtle)' }} />
            <GrammarRule rule="expr" def="or → and → not → comparison → arith → term → unary → postfix" />
            <GrammarRule rule="postfix" def="factor ('[' expr ']')*" />
            <GrammarRule rule="factor" def="INT | FLOAT | STRING | TRUE | FALSE | '[' args? ']' | ID '(' args? ')' | ID | '(' expr ')'" />
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h3 className="text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color: '#22d3ee' }}>
              Core Built-in Functions (6)
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {['LEN', 'TYPE', 'STR', 'INT', 'PUSH', 'POP'].map((b) => (
                <span key={b} className="px-1.5 py-0.5 rounded text-[11px]" style={{ background: 'rgba(34,211,238,0.12)', color: '#22d3ee' }}>
                  {b}()
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold mb-2 uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              Lexer Regex Specification
            </h3>
            <div className="flex flex-col gap-1" style={{ color: 'var(--text-secondary)' }}>
              {[
                { token: 'IDENTIFIER', regex: '[A-Za-z_][A-Za-z0-9_]*' },
                { token: 'INTEGER', regex: '[0-9]+' },
                { token: 'FLOAT', regex: '[0-9]+\\.[0-9]+' },
                { token: 'STRING', regex: '"([^"\\\\\\n]|\\\\.)*"' },
                { token: 'COMMENT', regex: '#.*' },
              ].map((spec) => (
                <div key={spec.token} className="flex gap-3 items-center">
                  <span className="w-24" style={{ color: 'var(--text-muted)' }}>{spec.token}</span>
                  <code style={{ color: 'var(--accent)' }}>{spec.regex}</code>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <LexerDFA />
    </div>
  );
}

function GrammarRule({ rule, def }: { rule: string; def: string }) {
  return (
    <div className="flex gap-2">
      <span className="w-20 text-right shrink-0" style={{ color: 'var(--token-keyword)' }}>
        {rule}
      </span>
      <span style={{ color: 'var(--text-muted)' }}>{rule ? '→' : ' '}</span>
      <span>{def}</span>
    </div>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-full">
      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{message}</span>
    </div>
  );
}

export default App;

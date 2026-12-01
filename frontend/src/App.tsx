import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Play, RotateCcw, ChevronDown, Terminal, Braces, Table,
  AlertTriangle, BookOpen, Loader2, WifiOff, Layers,
  GitBranch, Bug, CheckCircle2, XCircle, MinusCircle,
  Cpu, Code2, Maximize2, Minimize2, ArrowRight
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

// --- Tabs Ordered Along the 6-Phase Translation Pipeline ---
type TabId = 'macros' | 'tokens' | 'ast' | 'errors' | 'ir' | 'symbols' | 'grammar';

const TABS: { id: TabId; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  { id: 'macros', label: '0. Macros', shortLabel: 'Macros', icon: <Layers size={13} /> },
  { id: 'tokens', label: '1. Tokens', shortLabel: 'Tokens', icon: <Table size={13} /> },
  { id: 'ast', label: '2. AST Tree', shortLabel: 'AST', icon: <Braces size={13} /> },
  { id: 'errors', label: '3. Checks', shortLabel: 'Checks', icon: <AlertTriangle size={13} /> },
  { id: 'ir', label: '4. Optimizer', shortLabel: 'IR / TAC', icon: <GitBranch size={13} /> },
  { id: 'symbols', label: '5. Memory', shortLabel: 'Memory', icon: <Cpu size={13} /> },
  { id: 'grammar', label: 'Guide & DFA', shortLabel: 'Guide', icon: <BookOpen size={13} /> },
];

const PHASE_META: { key: keyof ExecutionResult['phases']; label: string; tab: TabId }[] = [
  { key: 'macro', label: '0. Macros', tab: 'macros' },
  { key: 'lexer', label: '1. Lexer', tab: 'tokens' },
  { key: 'parser', label: '2. Parser', tab: 'ast' },
  { key: 'semantic', label: '3. Checks', tab: 'errors' },
  { key: 'ir', label: '4. IR Opt', tab: 'ir' },
  { key: 'runtime', label: '5. Run', tab: 'symbols' },
];

function App() {
  const [selectedExampleIdx, setSelectedExampleIdx] = useState<number | null>(0);
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('symbols');
  const [backendOnline, setBackendOnline] = useState(true);
  const [showExamples, setShowExamples] = useState(false);
  const [inspectorExpanded, setInspectorExpanded] = useState(false);

  // Time-travel step debugger state
  const [debugMode, setDebugMode] = useState(false);
  const [debugStep, setDebugStep] = useState(0);
  const [debugPlaying, setDebugPlaying] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const examplesRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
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
    viewRef.current.focus();
  }, []);

  const runCode = useCallback(async (enterDebug = false, overrideSource?: string) => {
    setLoading(true);
    setDebugPlaying(false);
    try {
      const sourceToRun = overrideSource ?? codeRef.current;
      const res = await executeCode(sourceToRun);
      setResult(res);
      setBackendOnline(true);

      if (enterDebug && res.trace && res.trace.length > 0) {
        setDebugMode(true);
        setDebugStep(0);
        setInspectorExpanded(false);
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

  // Initialize CodeMirror + auto-run initial example if backend is healthy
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
          if (update.docChanged) {
            setCode(update.state.doc.toString());
          }
        }),
        EditorView.theme({
          '&': { height: '100%' },
          '.cm-scroller': { overflow: 'auto' },
        }),
      ],
    });

    viewRef.current = new EditorView({ state, parent: editorRef.current });

    healthCheck().then((online) => {
      setBackendOnline(online);
      if (online) {
        runCode(false, EXAMPLES[0].code);
      }
    });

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
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExamples(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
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
    const chosen = EXAMPLES[index];
    setSelectedExampleIdx(index);
    setEditorCode(chosen.code);
    setShowExamples(false);
    setDebugMode(false);
    setDebugPlaying(false);
    runCode(false, chosen.code);
  };

  const reset = () => {
    setSelectedExampleIdx(0);
    setEditorCode(EXAMPLES[0].code);
    setDebugMode(false);
    setDebugPlaying(false);
    runCode(false, EXAMPLES[0].code);
  };

  const handleTabChange = (tabId: TabId) => {
    setActiveTab(tabId);
    tabRefs.current[tabId]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;

    if (nextIdx >= 0) {
      e.preventDefault();
      const targetTab = TABS[nextIdx];
      handleTabChange(targetTab.id);
      tabRefs.current[targetTab.id]?.focus();
    }
  };

  const phases = result?.phases;
  const activeTraceStep = debugMode && result?.trace ? result.trace[debugStep] : null;
  const displayedOutput = activeTraceStep ? activeTraceStep.output : result?.output || [];
  const displayedSymbols: SymbolEntry[] = activeTraceStep ? activeTraceStep.symbols : result?.symbols || [];
  const displayedStack = activeTraceStep ? activeTraceStep.callStack : ['global'];
  const totalDiagnostics = (result?.errors.length || 0) + (result?.warnings?.length || 0);
  const lineCount = code.split('\n').length;
  const currentExampleLabel =
    selectedExampleIdx !== null && code.trim() === EXAMPLES[selectedExampleIdx].code.trim()
      ? EXAMPLES[selectedExampleIdx].name
      : 'Custom Program';

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Clean Header */}
      <header
        className="flex items-center justify-between px-4 py-2.5 shrink-0 gap-3"
        style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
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
            <span className="hidden md:inline text-xs pl-1" style={{ color: 'var(--text-muted)' }}>
              System Programming IDE
            </span>
          </div>

          {/* Examples Selector */}
          <div className="relative" ref={examplesRef}>
            <button
              type="button"
              onClick={() => setShowExamples((v) => !v)}
              aria-expanded={showExamples}
              aria-haspopup="listbox"
              className="btn-tactile flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer max-w-[230px]"
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
              }}
            >
              <Code2 size={13} style={{ color: 'var(--accent)' }} className="shrink-0" />
              <span className="truncate">{currentExampleLabel}</span>
              <ChevronDown size={13} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>

            {showExamples && (
              <div
                role="listbox"
                aria-label="Example programs"
                className="popover-menu absolute top-full left-0 mt-1.5 py-1.5 rounded-lg shadow-2xl z-50 w-[300px] max-h-[420px] overflow-auto"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
              >
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Demo Programs
                </div>
                {EXAMPLES.map((ex, i) => {
                  const isActive = selectedExampleIdx === i;
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      key={i}
                      onClick={() => selectExample(i)}
                      className="row-hover w-full text-left px-3 py-2 text-xs flex flex-col gap-0.5 cursor-pointer"
                      style={{
                        background: isActive ? 'rgba(56, 189, 248, 0.1)' : 'transparent',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{ex.name}</span>
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0"
                          style={{ background: 'var(--bg-tertiary)', color: 'var(--accent)' }}
                        >
                          {ex.category}
                        </span>
                      </div>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {ex.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {!backendOnline && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium"
              style={{ background: 'rgba(248,113,113,0.12)', color: 'var(--error)' }}
            >
              <WifiOff size={13} />
              <span>Offline</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => runCode(true)}
            disabled={loading}
            className="btn-tactile flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              background: debugMode ? 'rgba(56, 189, 248, 0.18)' : 'var(--bg-tertiary)',
              color: 'var(--accent)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
            }}
            title="Run and step through execution line by line"
          >
            <Bug size={13} />
            <span>Step Debug</span>
          </button>
          <button
            type="button"
            onClick={() => runCode(false)}
            disabled={loading}
            className="btn-tactile flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-60"
            style={{
              background: 'linear-gradient(135deg, var(--accent-start), var(--accent-end))',
              color: '#06121e',
            }}
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
            <span>{loading ? 'Running...' : 'Run'}</span>
            <span className="hidden sm:inline text-[10px] font-mono opacity-75">Ctrl+↵</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="btn-tactile p-1.5 rounded-md cursor-pointer"
            style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
            title="Reset to default program"
            aria-label="Reset editor"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </header>

      {/* 6-Phase Visual Pipeline Bar */}
      <div
        className="flex items-center gap-1.5 px-4 py-2 text-[11px] shrink-0 overflow-x-auto"
        style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}
      >
        <span className="font-medium shrink-0 mr-1" style={{ color: 'var(--text-muted)' }}>
          Pipeline:
        </span>
        {PHASE_META.map((item, i) => {
          const status = phases ? phases[item.key] || 'skipped' : 'pending';
          const statusConfig: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
            ok: { bg: 'rgba(52,211,153,0.12)', text: 'var(--success)', icon: <CheckCircle2 size={11} /> },
            error: { bg: 'rgba(248,113,113,0.14)', text: 'var(--error)', icon: <XCircle size={11} /> },
            skipped: { bg: 'rgba(123,139,163,0.12)', text: 'var(--skipped)', icon: <MinusCircle size={11} /> },
            pending: { bg: 'var(--bg-tertiary)', text: 'var(--text-muted)', icon: <MinusCircle size={11} /> },
          };
          const cfg = statusConfig[status] || statusConfig.pending;
          const isCurrentTab = activeTab === item.tab;
          return (
            <div key={item.key} className="flex items-center gap-1.5 shrink-0">
              {i > 0 && <ArrowRight size={11} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />}
              <button
                type="button"
                onClick={() => handleTabChange(item.tab)}
                className="btn-tactile flex items-center gap-1 px-2 py-0.5 rounded font-medium cursor-pointer"
                style={{
                  background: cfg.bg,
                  color: cfg.text,
                  border: isCurrentTab ? '1px solid var(--accent)' : '1px solid transparent',
                }}
                title={`Click to inspect ${item.label}`}
              >
                {cfg.icon}
                <span>{item.label}</span>
              </button>
            </div>
          );
        })}

        {result && (
          <div className="ml-auto flex items-center gap-3 shrink-0 pl-3 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>{result.executionTimeMs.toFixed(1)} ms</span>
            {result.trace?.length > 0 && <span>{result.trace.length} steps</span>}
          </div>
        )}
      </div>

      {/* Time-Travel Debugger Bar */}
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

      {/* Main Clean Two-Column Workbench */}
      <main className="flex flex-1 min-h-0 flex-col lg:flex-row">
        {/* Left Column: Full-Height Code Editor */}
        <section
          aria-label="Source Code Editor"
          className="lg:w-[43%] min-h-[260px] lg:min-h-0 flex flex-col shrink-0"
          style={{ borderRight: '1px solid var(--border)', borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div
            className="px-3.5 py-2 text-xs font-medium shrink-0 flex items-center justify-between"
            style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <Code2 size={13} style={{ color: 'var(--accent)' }} />
              <span style={{ color: 'var(--text-primary)' }}>Source Code</span>
              <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                {lineCount} lines
              </span>
            </div>
            {debugMode && activeTraceStep ? (
              <span className="text-[11px] font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                Paused at Line {activeTraceStep.line}
              </span>
            ) : (
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Ctrl+Enter to run
              </span>
            )}
          </div>
          <div ref={editorRef} className="flex-1 min-h-0 overflow-auto" style={{ background: 'var(--bg-primary)' }} />
        </section>

        {/* Right Column: Output Console + Spacious Phase Inspector */}
        <div className="flex-1 min-h-0 min-w-0 flex flex-col">
          {/* Top Output Panel (Collapsible for extra AST/Inspector space) */}
          {!inspectorExpanded && (
            <section
              aria-label="Program Output"
              className="shrink-0 flex flex-col"
              style={{ height: '185px', borderBottom: '1px solid var(--border)' }}
            >
              <div
                className="px-3.5 py-2 text-xs font-medium shrink-0 flex items-center justify-between"
                style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <Terminal size={13} style={{ color: 'var(--success)' }} />
                  <span style={{ color: 'var(--text-primary)' }}>Output</span>
                  {debugMode && (
                    <span className="text-[11px] font-mono" style={{ color: 'var(--accent)' }}>
                      (through Step {debugStep + 1})
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setInspectorExpanded(true)}
                  className="btn-tactile flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer"
                  style={{ color: 'var(--text-muted)', background: 'var(--bg-tertiary)' }}
                  title="Collapse Output to expand Inspector"
                >
                  <Maximize2 size={11} />
                  <span>Expand Inspector</span>
                </button>
              </div>

              <div
                className="flex-1 min-h-0 overflow-auto p-3 font-mono text-[13px] leading-relaxed"
                style={{ background: 'var(--bg-primary)' }}
              >
                {!backendOnline ? (
                  <div className="flex flex-col items-center justify-center h-full gap-2 text-center" style={{ color: 'var(--text-muted)' }}>
                    <WifiOff size={24} style={{ color: 'var(--error)' }} />
                    <div className="text-xs font-sans" style={{ color: 'var(--text-secondary)' }}>
                      Backend server is offline. Run <code style={{ color: 'var(--accent)' }}>npm run dev</code> in <code style={{ color: 'var(--accent)' }}>backend/</code>.
                    </div>
                  </div>
                ) : !result ? (
                  <div className="flex items-center justify-center h-full text-xs font-sans" style={{ color: 'var(--text-muted)' }}>
                    Press <strong className="mx-1" style={{ color: 'var(--text-secondary)' }}>Run</strong> or <strong className="mx-1" style={{ color: 'var(--accent)' }}>Step Debug</strong> to execute your program.
                  </div>
                ) : displayedOutput.length === 0 && result.errors.length === 0 ? (
                  <div className="text-xs font-sans" style={{ color: 'var(--text-muted)' }}>
                    {debugMode ? 'No PRINT output up to this step yet.' : 'Program finished with no PRINT output.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {displayedOutput.map((line, i) => (
                      <div key={i} className="flex gap-3 whitespace-pre-wrap">
                        <span className="select-none text-[11px] w-5 text-right shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {i + 1}
                        </span>
                        <span style={{ color: 'var(--text-primary)' }}>{line}</span>
                      </div>
                    ))}
                    {!debugMode &&
                      result.errors
                        .filter((e) => e.phase === 'runtime')
                        .map((err, i) => (
                          <div key={`err-${i}`} className="mt-1.5 flex items-center gap-1.5 text-xs" style={{ color: 'var(--error)' }}>
                            <XCircle size={13} className="shrink-0" />
                            <span>{err.message} (Line {err.line})</span>
                          </div>
                        ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Bottom Inspector Section (Spacious Remainder) */}
          <section aria-label="Compiler Phase Inspector" className="flex-1 min-h-0 min-w-0 flex flex-col">
            <div
              className="flex items-center justify-between pr-2 shrink-0"
              style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div
                role="tablist"
                aria-label="Compiler phases"
                className="flex items-center overflow-x-auto px-2"
              >
                {TABS.map((tab, idx) => {
                  const isSelected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => { tabRefs.current[tab.id] = el; }}
                      type="button"
                      role="tab"
                      id={`tab-${tab.id}`}
                      aria-selected={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => handleTabChange(tab.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      className="ide-tab flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium cursor-pointer"
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                      {tab.id === 'macros' && result?.macros && result.macros.mnt.length > 0 && (
                        <span className="px-1.5 py-0 rounded-full text-[10px] font-semibold" style={{ background: 'rgba(251,113,133,0.16)', color: 'var(--macro)' }}>
                          {result.macros.mnt.length}
                        </span>
                      )}
                      {tab.id === 'ir' && result?.ir && result.ir.optimizations.length > 0 && (
                        <span className="px-1.5 py-0 rounded-full text-[10px] font-semibold" style={{ background: 'rgba(52,211,153,0.16)', color: 'var(--success)' }}>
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
                    </button>
                  );
                })}
              </div>

              {inspectorExpanded && (
                <button
                  type="button"
                  onClick={() => setInspectorExpanded(false)}
                  className="btn-tactile flex items-center gap-1 px-2 py-1 rounded text-[11px] shrink-0 cursor-pointer"
                  style={{ color: 'var(--accent)', background: 'var(--accent-dim)' }}
                  title="Show Output Console"
                >
                  <Minimize2 size={11} />
                  <span>Show Output</span>
                </button>
              )}
            </div>

            <div
              role="tabpanel"
              aria-labelledby={`tab-${activeTab}`}
              tabIndex={0}
              className={`flex-1 min-h-0 min-w-0 flex flex-col ${activeTab === 'ast' ? 'overflow-hidden' : 'overflow-auto'}`}
              style={{ background: 'var(--bg-primary)' }}
            >
              {activeTab === 'macros' && <MacrosTab result={result} />}
              {activeTab === 'tokens' && <TokensTab result={result} />}
              {activeTab === 'ast' && <ASTTab result={result} />}
              {activeTab === 'errors' && <ErrorsTab result={result} jumpToLine={jumpToLine} />}
              {activeTab === 'ir' && <IRTab result={result} />}
              {activeTab === 'symbols' && (
                <SymbolsTab
                  result={result}
                  symbols={displayedSymbols}
                  callStack={displayedStack}
                  debugMode={debugMode}
                />
              )}
              {activeTab === 'grammar' && <GrammarTab />}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

// ==================== TOKENS TAB ====================
function TokensTab({ result }: { result: ExecutionResult | null }) {
  if (!result) return <EmptyPanel message="Run code to see lexical tokens generated by the scanner" />;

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

  const meaningfulCount = result.tokens.filter((t) => t.type !== 'NEWLINE' && t.type !== 'EOF').length;

  return (
    <div className="p-4 flex flex-col gap-3">
      <div
        className="px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}
      >
        <p style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>How Phase 1 works:</strong> Scans raw characters from left to right and groups them into typed tokens.
        </p>
        <span className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
          {meaningfulCount} tokens ({result.tokens.length} incl. newlines)
        </span>
      </div>

      <div className="rounded-lg overflow-hidden" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
        <table className="w-full text-xs font-mono">
          <thead>
            <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th className="text-left p-2 font-medium">#</th>
              <th className="text-left p-2 font-medium">Token Type</th>
              <th className="text-left p-2 font-medium">Text (Lexeme)</th>
              <th className="text-right p-2 font-medium">Line</th>
              <th className="text-right p-2 font-medium">Col</th>
            </tr>
          </thead>
          <tbody>
            {result.tokens.map((tok, i) => (
              <tr key={i} className="row-hover" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td className="p-2" style={{ color: 'var(--text-muted)' }}>{tok.index}</td>
                <td className="p-2">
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
                <td className="p-2" style={{ color: 'var(--text-primary)' }}>
                  {tok.lexeme === '\\n' ? (
                    <span style={{ color: 'var(--text-muted)' }}>↵ newline</span>
                  ) : tok.lexeme === '' ? (
                    <span style={{ color: 'var(--text-muted)' }}>end-of-file</span>
                  ) : (
                    tok.lexeme
                  )}
                </td>
                <td className="p-2 text-right" style={{ color: 'var(--text-muted)' }}>{tok.line}</td>
                <td className="p-2 text-right" style={{ color: 'var(--text-muted)' }}>{tok.col}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ==================== AST TAB (VISUAL SVG GRAPH + TREE) ====================
function ASTTab({ result }: { result: ExecutionResult | null }) {
  const [viewMode, setViewMode] = useState<'graph' | 'tree'>('graph');
  if (!result || !result.ast) return <EmptyPanel message="Run code to build and explore the Abstract Syntax Tree" />;

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 h-full w-full">
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 shrink-0 text-xs"
        style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}
      >
        <p style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>How Phase 2 works:</strong> Organizes tokens into a grammar tree showing order of operations and nested blocks.
        </p>

        <div className="flex items-center gap-1 p-0.5 rounded-md" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className="btn-tactile px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer"
            style={{
              background: viewMode === 'graph' ? 'var(--accent-dim)' : 'transparent',
              color: viewMode === 'graph' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            Visual Tree
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className="btn-tactile px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer"
            style={{
              background: viewMode === 'tree' ? 'var(--accent-dim)' : 'transparent',
              color: viewMode === 'tree' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            Outline View
          </button>
        </div>
      </div>

      {viewMode === 'graph' ? (
        <ASTGraph ast={result.ast} />
      ) : (
        <div className="flex-1 min-h-0 overflow-auto p-4 font-mono text-xs">
          <ASTNodeView node={result.ast} depth={0} />
        </div>
      )}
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
    Program: '#38bdf8', FuncDef: '#fb7185', Assign: '#2dd4bf', IndexAssign: '#14b8a6',
    Print: '#34d399', If: '#fbbf24', Elif: '#f59e0b', While: '#f59e0b', For: '#fb923c',
    Return: '#fb7185', Break: '#f87171', Continue: '#fb7185', CallExpr: '#22d3ee',
    ArrayLiteral: '#2dd4bf', IndexExpr: '#14b8a6', BinaryExpr: '#fb923c',
    UnaryExpr: '#fbbf24', Literal: '#34d399', Variable: '#93c5fd',
  };

  const childKeys = Object.keys(node).filter(
    (k) =>
      k !== 'type' && k !== 'line' && k !== 'col' && k !== 'valueType' &&
      (typeof node[k] === 'object' || k === 'name' || k === 'op' || k === 'value')
  );

  return (
    <div style={{ marginLeft: depth > 0 ? 16 : 0 }}>
      <div className="flex items-center gap-1.5 py-0.5 cursor-pointer select-none row-hover rounded px-1" onClick={() => setExpanded(!expanded)}>
        <span style={{ color: 'var(--text-muted)', width: '12px', fontSize: '10px' }}>
          {childKeys.length > 0 ? (expanded ? '▼' : '▶') : ' '}
        </span>
        <span
          className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
          style={{
            background: `${nodeColors[nodeType] || '#7b8ba3'}20`,
            color: nodeColors[nodeType] || '#7b8ba3',
          }}
        >
          {nodeType}
        </span>
        {typeof node.name === 'string' && node.name && (
          <span style={{ color: 'var(--text-primary)' }}>{node.name}</span>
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
  if (!result) return <EmptyPanel message="Run code to see active variables and the function Call Stack" />;

  return (
    <div className="p-4 flex flex-col gap-3 text-xs">
      {/* Plain-English Summary */}
      <div
        className="px-3 py-2 rounded-lg flex flex-wrap items-center justify-between gap-2"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}
      >
        <p style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>How Phase 5 works:</strong> Tracks every variable's current value, type, and scope along with active function call frames.
        </p>
        <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Peak Call Depth: <strong style={{ color: 'var(--accent)' }}>{result.maxCallDepth}</strong>
        </span>
      </div>

      {/* Call Stack Card */}
      <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg font-mono" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
        <span className="text-[11px] font-sans font-semibold mr-1" style={{ color: 'var(--text-muted)' }}>
          {debugMode ? 'Live Call Stack:' : 'Call Stack:'}
        </span>
        {callStack.map((frame, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span style={{ color: 'var(--text-muted)' }}>→</span>}
            <span
              className="px-2 py-0.5 rounded text-[11px] font-semibold"
              style={{
                background: i === callStack.length - 1 ? 'rgba(251, 113, 133, 0.16)' : 'var(--bg-tertiary)',
                color: i === callStack.length - 1 ? 'var(--macro)' : 'var(--text-secondary)',
              }}
            >
              {frame}
            </span>
          </span>
        ))}
      </div>

      {/* Scoped Symbol Table */}
      {symbols.length === 0 ? (
        <div className="text-center py-6" style={{ color: 'var(--text-muted)' }}>No variables currently in scope</div>
      ) : (
        <div className="rounded-lg overflow-hidden" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <table className="w-full text-xs font-mono">
            <thead>
              <tr style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th className="text-left p-2 font-medium font-sans">Variable</th>
                <th className="text-left p-2 font-medium font-sans">Type</th>
                <th className="text-left p-2 font-medium font-sans">Value</th>
                <th className="text-left p-2 font-medium font-sans">Scope</th>
              </tr>
            </thead>
            <tbody>
              {symbols.map((sym, i) => (
                <tr key={i} className="row-hover" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="p-2 font-semibold" style={{ color: 'var(--text-primary)' }}>{sym.name}</td>
                  <td className="p-2">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                      style={{
                        background:
                          sym.type === 'func'
                            ? 'rgba(251,113,133,0.15)'
                            : sym.type === 'array'
                            ? 'rgba(45,212,191,0.15)'
                            : 'rgba(56,189,248,0.12)',
                        color: sym.type === 'func' ? 'var(--macro)' : sym.type === 'array' ? '#2dd4bf' : 'var(--accent)',
                      }}
                    >
                      {sym.type}
                    </span>
                  </td>
                  <td className="p-2" style={{ color: 'var(--token-string)' }}>{sym.value}</td>
                  <td className="p-2">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px]"
                      style={{
                        background: sym.scope === 'global' ? 'var(--bg-tertiary)' : 'rgba(56,189,248,0.14)',
                        color: sym.scope === 'global' ? 'var(--text-muted)' : 'var(--accent)',
                      }}
                    >
                      {sym.scope}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  if (!result) return <EmptyPanel message="Run code to run static semantic & syntax checks" />;

  const errors = result.errors || [];
  const warnings = result.warnings || [];

  if (errors.length === 0 && warnings.length === 0) {
    return (
      <div className="p-4">
        <div
          className="p-4 rounded-lg flex items-center gap-3 text-xs"
          style={{ background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.25)', color: 'var(--success)' }}
        >
          <CheckCircle2 size={18} className="shrink-0" />
          <div>
            <div className="font-semibold">All static and runtime checks passed</div>
            <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Zero lexical, syntax, semantic, or runtime issues found.
            </div>
          </div>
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
    <div className="p-4 flex flex-col gap-4 text-xs">
      <div
        className="px-3 py-2 rounded-lg"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
      >
        <strong style={{ color: 'var(--text-primary)' }}>How Phase 3 works:</strong> Checks for undeclared variables, type mismatches, unused variables, and unreachable code. Click any item to jump to that line.
      </div>

      {Object.entries(groupedErrors).map(([phase, list]) => (
        <div key={phase} className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid rgba(248,113,113,0.25)' }}>
          <div className="flex items-center gap-2 mb-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase"
              style={{ background: 'rgba(248,113,113,0.14)', color: 'var(--error)' }}
            >
              {phase} error
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {list.length} blocking issue{list.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {list.map((err, i) => (
              <button
                type="button"
                key={i}
                className="btn-tactile w-full text-left flex items-start gap-2.5 py-2 px-2.5 rounded-md cursor-pointer hover:bg-red-500/10"
                style={{ color: 'var(--text-primary)' }}
                onClick={() => jumpToLine(err.line)}
              >
                <XCircle size={14} style={{ color: 'var(--error)', marginTop: '1px', flexShrink: 0 }} />
                <div className="flex flex-col gap-0.5 flex-1">
                  <span>{err.message}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                    {err.type} — Click to jump to Line {err.line}, Col {err.col}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}

      {warnings.length > 0 && (
        <div className="rounded-lg p-3" style={{ background: 'var(--bg-secondary)', border: '1px solid rgba(251,191,36,0.25)' }}>
          <div className="flex items-center gap-2 mb-2">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase"
              style={{ background: 'rgba(251,191,36,0.14)', color: 'var(--warning)' }}
            >
              semantic warning
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {warnings.length} non-blocking suggestion{warnings.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {warnings.map((w, i) => (
              <button
                type="button"
                key={i}
                className="btn-tactile w-full text-left flex items-start gap-2.5 py-2 px-2.5 rounded-md cursor-pointer hover:bg-amber-500/10"
                style={{ color: 'var(--text-primary)' }}
                onClick={() => jumpToLine(w.line)}
              >
                <AlertTriangle size={14} style={{ color: 'var(--warning)', marginTop: '1px', flexShrink: 0 }} />
                <div className="flex flex-col gap-0.5 flex-1">
                  <span>{w.message}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                    {w.type} — Click to jump to Line {w.line}, Col {w.col}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== GRAMMAR & LEXER DFA TAB ====================
function GrammarTab() {
  return (
    <div className="p-4 overflow-auto text-xs flex flex-col gap-4">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-lg p-3.5 font-mono" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
          <h3 className="font-sans text-xs font-semibold mb-2.5" style={{ color: 'var(--accent)' }}>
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
            <div className="my-1.5" style={{ borderTop: '1px solid var(--border-subtle)' }} />
            <GrammarRule rule="expr" def="or → and → not → comparison → arith → term → unary → postfix" />
            <GrammarRule rule="postfix" def="factor ('[' expr ']')*" />
            <GrammarRule rule="factor" def="INT | FLOAT | STRING | TRUE | FALSE | '[' args? ']' | ID '(' args? ')' | ID" />
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-lg p-3.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="text-xs font-semibold mb-2.5" style={{ color: '#2dd4bf' }}>
              6 Built-in Functions
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
              {[
                { name: 'LEN(x)', desc: 'Length of list/str' },
                { name: 'TYPE(x)', desc: 'Type name string' },
                { name: 'STR(x)', desc: 'Convert to string' },
                { name: 'INT(x)', desc: 'Convert to int' },
                { name: 'PUSH(a,v)', desc: 'Append to array' },
                { name: 'POP(a)', desc: 'Remove last item' },
              ].map((b) => (
                <div key={b.name} className="p-2 rounded-md" style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <div className="text-[11px] font-semibold" style={{ color: '#2dd4bf' }}>{b.name}</div>
                  <div className="font-sans text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>{b.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg p-3.5" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
            <h3 className="text-xs font-semibold mb-2.5" style={{ color: 'var(--accent)' }}>
              Lexer Token Regex Patterns
            </h3>
            <div className="flex flex-col gap-1.5 font-mono" style={{ color: 'var(--text-secondary)' }}>
              {[
                { token: 'IDENTIFIER', regex: '[A-Za-z_][A-Za-z0-9_]*' },
                { token: 'INTEGER', regex: '[0-9]+' },
                { token: 'FLOAT', regex: '[0-9]+\\.[0-9]+' },
                { token: 'STRING', regex: '"([^"\\\\\\n]|\\\\.)*"' },
                { token: 'COMMENT', regex: '#.*' },
              ].map((spec) => (
                <div key={spec.token} className="flex gap-3 items-center">
                  <span className="w-24 text-[11px]" style={{ color: 'var(--text-muted)' }}>{spec.token}</span>
                  <code className="text-[11px]" style={{ color: 'var(--accent)' }}>{spec.regex}</code>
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
    <div className="flex items-center justify-center h-full p-6 text-center">
      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{message}</span>
    </div>
  );
}

export default App;

export interface Token {
  index: number;
  type: string;
  lexeme: string;
  line: number;
  col: number;
}

export interface ASTNode {
  type: string;
  line: number;
  col: number;
  [key: string]: unknown;
}

export interface SymbolEntry {
  name: string;
  type: string;
  value: string;
  scope: string;
}

export interface ErrorEntry {
  phase: string;
  type: string;
  message: string;
  line: number;
  col: number;
}

export interface MNTEntry {
  index: number;
  name: string;
  mdtIndex: number;
  line: number;
  params: string[];
}

export interface MDTEntry {
  index: number;
  line: string;
}

export interface ALAMapping {
  index: number;
  formal: string;
  actual: string;
}

export interface ALAEntry {
  macroName: string;
  line: number;
  mappings: ALAMapping[];
}

export interface MacroResult {
  expandedSource: string;
  expansionCount: number;
  mnt: MNTEntry[];
  mdt: MDTEntry[];
  ala: ALAEntry[];
}

export interface TACInstr {
  id: number;
  op: string;
  arg1: string;
  arg2: string;
  result: string;
  text: string;
  line: number;
}

export interface OptimizationLog {
  pass: string;
  description: string;
  before: string;
  after: string;
}

export interface IRResult {
  reductionPercent: number;
  unoptimized: TACInstr[];
  optimized: TACInstr[];
  optimizations: OptimizationLog[];
}

export interface TraceStep {
  step: number;
  line: number;
  action: string;
  detail: string;
  callStack: string[];
  symbols: SymbolEntry[];
  output: string[];
}

export type PhaseStatus = 'ok' | 'error' | 'skipped';

export interface Phases {
  macro: PhaseStatus;
  lexer: PhaseStatus;
  parser: PhaseStatus;
  semantic: PhaseStatus;
  ir: PhaseStatus;
  runtime: PhaseStatus;
}

export interface ExecutionResult {
  success: boolean;
  output: string[];
  macros: MacroResult | null;
  tokens: Token[];
  ast: ASTNode | null;
  ir: IRResult | null;
  symbols: SymbolEntry[];
  trace: TraceStep[];
  traceTruncated: boolean;
  maxCallDepth: number;
  errors: ErrorEntry[];
  warnings: ErrorEntry[];
  phases: Phases;
  executionTimeMs: number;
}

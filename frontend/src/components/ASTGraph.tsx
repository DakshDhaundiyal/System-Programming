import { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Download } from 'lucide-react';
import { ASTNode } from '../types';

interface LayoutNode {
  id: number;
  label: string;
  sublabel: string;
  nodeType: string;
  x: number;
  y: number;
  children: LayoutNode[];
  edgeLabel?: string;
}

const NODE_W = 124;
const NODE_H = 42;
const X_GAP = 18;
const Y_GAP = 72;

const NODE_COLORS: Record<string, string> = {
  Program: '#818cf8',
  FuncDef: '#f472b6',
  Assign: '#c084fc',
  IndexAssign: '#a855f7',
  Print: '#34d399',
  If: '#fbbf24',
  Elif: '#f59e0b',
  While: '#f59e0b',
  For: '#fb923c',
  Return: '#ec4899',
  Break: '#f87171',
  Continue: '#fb7185',
  CallExpr: '#22d3ee',
  ExprStmt: '#38bdf8',
  ArrayLiteral: '#2dd4bf',
  IndexExpr: '#14b8a6',
  BinaryExpr: '#f87171',
  UnaryExpr: '#fb923c',
  Literal: '#60a5fa',
  Variable: '#93c5fd',
};

function buildTree(raw: Record<string, unknown>, idRef: { n: number }, edgeLabel?: string): LayoutNode | null {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return null;
  const nodeType = raw.type;
  let sublabel = '';
  if (typeof raw.name === 'string') sublabel = raw.name;
  else if (typeof raw.op === 'string') sublabel = raw.op;
  else if (nodeType === 'Literal') sublabel = String(raw.value);

  if (nodeType === 'FuncDef' && Array.isArray(raw.params)) {
    sublabel = `${raw.name}(${(raw.params as string[]).join(', ')})`;
  }

  const children: LayoutNode[] = [];
  const skip = new Set(['type', 'line', 'col', 'valueType', 'name', 'op', 'value', 'params']);

  for (const key of Object.keys(raw)) {
    if (skip.has(key)) continue;
    const val = raw[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === 'object' && 'type' in (item as Record<string, unknown>)) {
          const child = buildTree(item as Record<string, unknown>, idRef, key);
          if (child) children.push(child);
        }
      }
    } else if (val && typeof val === 'object' && 'type' in (val as Record<string, unknown>)) {
      const child = buildTree(val as Record<string, unknown>, idRef, key);
      if (child) children.push(child);
    }
  }

  return {
    id: idRef.n++,
    label: nodeType,
    sublabel: sublabel.length > 16 ? sublabel.slice(0, 15) + '…' : sublabel,
    nodeType,
    x: 0,
    y: 0,
    children,
    edgeLabel,
  };
}

function layoutTree(node: LayoutNode, depth: number, nextX: { val: number }): number {
  node.y = depth * Y_GAP + 36;
  if (node.children.length === 0) {
    node.x = nextX.val;
    nextX.val += NODE_W + X_GAP;
    return node.x;
  }
  const childXs: number[] = [];
  for (const ch of node.children) {
    childXs.push(layoutTree(ch, depth + 1, nextX));
  }
  node.x = (childXs[0] + childXs[childXs.length - 1]) / 2;
  return node.x;
}

function collectNodesAndEdges(root: LayoutNode) {
  const nodes: LayoutNode[] = [];
  const edges: { from: LayoutNode; to: LayoutNode; label?: string }[] = [];
  let maxX = 0;
  let maxY = 0;

  function dfs(n: LayoutNode) {
    nodes.push(n);
    if (n.x + NODE_W > maxX) maxX = n.x + NODE_W;
    if (n.y + NODE_H > maxY) maxY = n.y + NODE_H;
    for (const c of n.children) {
      edges.push({ from: n, to: c, label: c.edgeLabel });
      dfs(c);
    }
  }
  dfs(root);
  return { nodes, edges, width: Math.max(400, maxX + 40), height: Math.max(220, maxY + 40) };
}

export function ASTGraph({ ast }: { ast: ASTNode }) {
  const [zoom, setZoom] = useState(0.9);
  const svgRef = useRef<SVGSVGElement>(null);

  const graph = useMemo(() => {
    const root = buildTree(ast as Record<string, unknown>, { n: 1 });
    if (!root) return null;
    layoutTree(root, 0, { val: 24 });
    return collectNodesAndEdges(root);
  }, [ast]);

  const exportSVG = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'minilang-ast.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!graph) return null;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-1.5 px-3 py-1.5 shrink-0" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {graph.nodes.length} AST nodes
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-white/10"
            title="Zoom Out"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ZoomOut size={13} />
          </button>
          <span className="text-[11px] w-10 text-center" style={{ color: 'var(--text-muted)' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-white/10"
            title="Zoom In"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ZoomIn size={13} />
          </button>
          <button
            onClick={() => setZoom(0.9)}
            className="p-1 rounded hover:bg-white/10"
            title="Reset Zoom"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw size={12} />
          </button>
          <button
            onClick={exportSVG}
            className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] ml-1"
            style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
          >
            <Download size={11} />
            Export SVG
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-2" style={{ background: 'var(--bg-primary)' }}>
        <svg
          ref={svgRef}
          width={graph.width * zoom}
          height={graph.height * zoom}
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          xmlns="http://www.w3.org/2000/svg"
          style={{ fontFamily: "'JetBrains Mono', monospace" }}
        >
          {/* Edges */}
          {graph.edges.map((e, i) => {
            const x1 = e.from.x + NODE_W / 2;
            const y1 = e.from.y + NODE_H;
            const x2 = e.to.x + NODE_W / 2;
            const y2 = e.to.y;
            const midY = (y1 + y2) / 2;
            return (
              <g key={i}>
                <path
                  d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                  fill="none"
                  stroke="#3b3b54"
                  strokeWidth="1.5"
                />
                {e.label && (
                  <text
                    x={(x1 + x2) / 2}
                    y={midY - 3}
                    textAnchor="middle"
                    fill="#6b6b80"
                    fontSize="8.5"
                  >
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {graph.nodes.map((n) => {
            const color = NODE_COLORS[n.nodeType] || '#818cf8';
            return (
              <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx="8"
                  fill="#12121a"
                  stroke={color}
                  strokeWidth="1.5"
                />
                <text
                  x={NODE_W / 2}
                  y={n.sublabel ? 16 : 25}
                  textAnchor="middle"
                  fill={color}
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {n.label}
                </text>
                {n.sublabel && (
                  <text
                    x={NODE_W / 2}
                    y={32}
                    textAnchor="middle"
                    fill="#e4e4ef"
                    fontSize="10"
                  >
                    {n.sublabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

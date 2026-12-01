import { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { ASTNode } from '../types';

interface LayoutNode {
  id: number;
  label: string;
  sublabel: string;
  nodeType: string;
  line: number;
  x: number;
  y: number;
  children: LayoutNode[];
  edgeLabel?: string;
}

const NODE_W = 132;
const NODE_H = 44;
const X_GAP = 20;
const Y_GAP = 74;

const NODE_COLORS: Record<string, string> = {
  Program: '#38bdf8',
  FuncDef: '#fb7185',
  Assign: '#2dd4bf',
  IndexAssign: '#14b8a6',
  Print: '#34d399',
  If: '#fbbf24',
  Elif: '#f59e0b',
  While: '#f59e0b',
  For: '#fb923c',
  Return: '#fb7185',
  Break: '#f87171',
  Continue: '#fb7185',
  CallExpr: '#22d3ee',
  ExprStmt: '#38bdf8',
  ArrayLiteral: '#2dd4bf',
  IndexExpr: '#14b8a6',
  BinaryExpr: '#fb923c',
  UnaryExpr: '#fbbf24',
  Literal: '#34d399',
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
    line: typeof raw.line === 'number' ? raw.line : 0,
    x: 0,
    y: 0,
    children,
    edgeLabel,
  };
}

function layoutTree(node: LayoutNode, depth: number, nextX: { val: number }): number {
  node.y = depth * Y_GAP + 28;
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
  return { nodes, edges, width: Math.max(400, maxX + 36), height: Math.max(220, maxY + 36) };
}

export function ASTGraph({ ast }: { ast: ASTNode }) {
  const [zoom, setZoom] = useState(0.95);
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollContainerRef.current) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: scrollContainerRef.current.scrollLeft,
      scrollTop: scrollContainerRef.current.scrollTop,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.active || !scrollContainerRef.current) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      d.moved = true;
    }
    scrollContainerRef.current.scrollLeft = d.scrollLeft - dx;
    scrollContainerRef.current.scrollTop = d.scrollTop - dy;
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const graph = useMemo(() => {
    const root = buildTree(ast as Record<string, unknown>, { n: 1 });
    if (!root) return null;
    layoutTree(root, 0, { val: 24 });
    return collectNodesAndEdges(root);
  }, [ast]);

  const selectedNode = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph, selectedNodeId]
  );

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

  const panHorizontal = (delta: number) => {
    scrollContainerRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const canScrollX = el.scrollWidth > el.clientWidth;
    const canScrollY = el.scrollHeight > el.clientHeight;
    if (canScrollX && (!canScrollY || e.shiftKey) && e.deltaX === 0 && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
    }
  };

  if (!graph) return null;

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 h-full w-full">
      <div
        className="flex flex-wrap items-center gap-2 px-3 py-1.5 shrink-0"
        style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}
      >
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {graph.nodes.length} nodes · Scroll/drag to move left-right &amp; up-down · Click node
        </span>

        {selectedNode && (
          <span
            className="px-2 py-0.5 rounded text-[11px] font-mono"
            style={{ background: 'var(--accent-dim)', color: 'var(--text-primary)' }}
          >
            <strong style={{ color: NODE_COLORS[selectedNode.nodeType] || 'var(--accent)' }}>{selectedNode.label}</strong>
            {selectedNode.sublabel ? ` (${selectedNode.sublabel})` : ''}
            {selectedNode.line > 0 ? ` · Line ${selectedNode.line}` : ''}
            {` · ${selectedNode.children.length} child${selectedNode.children.length === 1 ? '' : 'ren'}`}
          </span>
        )}

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => panHorizontal(-220)}
            className="btn-tactile p-1 rounded cursor-pointer"
            title="Scroll Left"
            aria-label="Scroll tree left"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-tertiary)' }}
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            onClick={() => panHorizontal(220)}
            className="btn-tactile p-1 rounded cursor-pointer mr-1"
            title="Scroll Right"
            aria-label="Scroll tree right"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-tertiary)' }}
          >
            <ChevronRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
            className="btn-tactile p-1 rounded cursor-pointer"
            title="Zoom Out"
            aria-label="Zoom out"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-tertiary)' }}
          >
            <ZoomOut size={13} />
          </button>
          <span className="text-[11px] w-10 text-center tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
            className="btn-tactile p-1 rounded cursor-pointer"
            title="Zoom In"
            aria-label="Zoom in"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-tertiary)' }}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            onClick={() => setZoom(0.95)}
            className="btn-tactile p-1 rounded cursor-pointer"
            title="Reset Zoom"
            aria-label="Reset zoom"
            style={{ color: 'var(--text-secondary)', background: 'var(--bg-tertiary)' }}
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            onClick={exportSVG}
            className="btn-tactile flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium ml-1 cursor-pointer"
            style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
          >
            <Download size={11} />
            <span>Export SVG</span>
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="flex-1 min-h-0 min-w-0 w-full overflow-x-auto overflow-y-auto p-4 select-none"
        style={{
          background: 'var(--bg-primary)',
          cursor: isDragging ? 'grabbing' : 'grab',
        }}
      >
        <svg
          ref={svgRef}
          width={graph.width * zoom}
          height={graph.height * zoom}
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          xmlns="http://www.w3.org/2000/svg"
          className="block max-w-none shrink-0"
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            minWidth: `${graph.width * zoom}px`,
            minHeight: `${graph.height * zoom}px`,
          }}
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
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                {e.label && (
                  <text
                    x={(x1 + x2) / 2}
                    y={midY - 3}
                    textAnchor="middle"
                    fill="#7b8ba3"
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
            const color = NODE_COLORS[n.nodeType] || '#38bdf8';
            const isSelected = n.id === selectedNodeId;
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                onClick={() => {
                  if (!dragStateRef.current.moved) setSelectedNodeId(n.id);
                }}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx="8"
                  fill={isSelected ? '#1c2638' : '#111722'}
                  stroke={isSelected ? color : '#253147'}
                  strokeWidth={isSelected ? '2' : '1.25'}
                />
                <rect width={NODE_W} height="3" rx="1.5" fill={color} />
                <text
                  x={NODE_W / 2}
                  y={n.sublabel ? 19 : 27}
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
                    y={35}
                    textAnchor="middle"
                    fill="#eef2f7"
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

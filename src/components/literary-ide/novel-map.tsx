'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { charactersApi, locationsApi, plotLinesApi, conflictsApi } from '@/lib/api';
import type { Character, Location, PlotLine, Conflict } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { X, Users, MapPin, GitBranch, Swords, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NovelMapProps {
  projectId: string;
  open: boolean;
  onClose: () => void;
}

interface MapNode {
  id: string;
  label: string;
  type: 'character' | 'location' | 'plotline' | 'conflict';
  x: number;
  y: number;
  color: string;
  detail: string;
  status?: string;
}

interface MapEdge {
  from: string;
  to: string;
  label: string;
  type: 'appears_in' | 'involved_in' | 'located_at' | 'part_of';
}

// Force-directed layout algorithm
function runForceLayout(nodes: MapNode[], edges: MapEdge[], iterations = 100) {
  if (nodes.length === 0) return;

  const repulsionStrength = 5000;
  const attractionStrength = 0.01;
  const damping = 0.9;

  // Initialize velocities
  const velocities = new Map<string, { vx: number; vy: number }>();
  nodes.forEach((n) => velocities.set(n.id, { vx: 0, vy: 0 }));

  for (let iter = 0; iter < iterations; iter++) {
    // Repulsion between all pairs
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
        const force = repulsionStrength / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        velocities.get(nodes[i].id)!.vx -= fx;
        velocities.get(nodes[i].id)!.vy -= fy;
        velocities.get(nodes[j].id)!.vx += fx;
        velocities.get(nodes[j].id)!.vy += fy;
      }
    }

    // Attraction along edges
    for (const edge of edges) {
      const from = nodes.find((n) => n.id === edge.from);
      const to = nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const force = attractionStrength * dist;
      const fx = (dx / Math.max(dist, 1)) * force;
      const fy = (dy / Math.max(dist, 1)) * force;
      velocities.get(from.id)!.vx += fx;
      velocities.get(from.id)!.vy += fy;
      velocities.get(to.id)!.vx -= fx;
      velocities.get(to.id)!.vy -= fy;
    }

    // Apply velocities with damping
    for (const node of nodes) {
      const v = velocities.get(node.id)!;
      v.vx *= damping;
      v.vy *= damping;
      node.x += v.vx;
      node.y += v.vy;
      // Keep in bounds
      node.x = Math.max(50, Math.min(950, node.x));
      node.y = Math.max(50, Math.min(750, node.y));
    }
  }
}

export function NovelMap({ projectId, open, onClose }: NovelMapProps) {
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [edges, setEdges] = useState<MapEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [scale, setScale] = useState(1);
  const [selectedNode, setSelectedNode] = useState<MapNode | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [draggedNode, setDraggedNode] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [chars, locs, plots, confs] = await Promise.all([
        charactersApi.list(projectId),
        locationsApi.list(projectId),
        plotLinesApi.list(projectId),
        conflictsApi.list(projectId),
      ]);

      const newNodes: MapNode[] = [];
      const newEdges: MapEdge[] = [];

      // Characters - spread randomly in center area
      chars.forEach((c: Character, i: number) => {
        const angle = (2 * Math.PI * i) / Math.max(chars.length, 1) - Math.PI / 2;
        const radius = 180 + Math.random() * 60;
        newNodes.push({
          id: `char-${c.id}`,
          label: c.name,
          type: 'character',
          x: 500 + radius * Math.cos(angle),
          y: 400 + radius * Math.sin(angle),
          color: c.color || '#f59e0b',
          detail: `${c.role ? `Роль: ${c.role}\n` : ''}${c.motivation ? `Мотивация: ${c.motivation}\n` : ''}${c.traits ? `Черты: ${c.traits}` : ''}`,
        });
      });

      // Locations - spread in outer area
      locs.forEach((l: Location, i: number) => {
        const angle = (2 * Math.PI * i) / Math.max(locs.length, 1) + Math.PI / 6;
        const radius = 300 + Math.random() * 60;
        newNodes.push({
          id: `loc-${l.id}`,
          label: l.name,
          type: 'location',
          x: 500 + radius * Math.cos(angle),
          y: 400 + radius * Math.sin(angle),
          color: '#14b8a6',
          detail: l.description,
        });
      });

      // Plot lines
      plots.forEach((p: PlotLine, i: number) => {
        const angle = (2 * Math.PI * i) / Math.max(plots.length, 1) + Math.PI / 3;
        const radius = 250 + Math.random() * 50;
        newNodes.push({
          id: `plot-${p.id}`,
          label: p.name,
          type: 'plotline',
          x: 500 + radius * Math.cos(angle),
          y: 400 + radius * Math.sin(angle),
          color: p.color || '#8b5cf6',
          detail: p.description,
          status: p.status,
        });
      });

      // Conflicts
      confs.forEach((c: Conflict, i: number) => {
        const angle = (2 * Math.PI * i) / Math.max(confs.length, 1) - Math.PI / 3;
        const radius = 220 + Math.random() * 50;
        newNodes.push({
          id: `conf-${c.id}`,
          label:
            c.type === 'internal'
              ? '⬡ Внутренний'
              : c.type === 'interpersonal'
                ? '⬡ Межличностный'
                : '⬡ Внешний',
          type: 'conflict',
          x: 500 + radius * Math.cos(angle),
          y: 400 + radius * Math.sin(angle),
          color: '#ef4444',
          detail: c.description,
          status: c.status,
        });
      });

      // Smart entity connections from conflicts
      // Connect characters to conflicts they're mentioned in
      for (const conf of confs) {
        const confDesc = conf.description.toLowerCase();
        for (const char of chars) {
          if (confDesc.includes(char.name.toLowerCase())) {
            newEdges.push({
              from: `char-${char.id}`,
              to: `conf-${conf.id}`,
              label: 'участвует',
              type: 'involved_in',
            });
          }
        }
        // Connect locations to conflicts they're mentioned in
        for (const loc of locs) {
          if (confDesc.includes(loc.name.toLowerCase())) {
            newEdges.push({
              from: `loc-${loc.id}`,
              to: `conf-${conf.id}`,
              label: 'место',
              type: 'located_at',
            });
          }
        }
      }

      // Connect characters to plotlines they're mentioned in
      for (const plot of plots) {
        const plotDesc = (plot.name + ' ' + plot.description).toLowerCase();
        for (const char of chars) {
          if (plotDesc.includes(char.name.toLowerCase())) {
            newEdges.push({
              from: `char-${char.id}`,
              to: `plot-${plot.id}`,
              label: '',
              type: 'part_of',
            });
          }
        }
      }

      // Run force-directed layout
      runForceLayout(newNodes, newEdges, 100);

      setNodes(newNodes);
      setEdges(newEdges);
    } catch (err) {
      console.error('Failed to load map data:', err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (open) loadData();
  }, [open, loadData]);

  const typeIcons: Record<string, typeof Users> = {
    character: Users,
    location: MapPin,
    plotline: GitBranch,
    conflict: Swords,
  };

  const statusColors: Record<string, string> = {
    active: 'text-emerald-600',
    resolved: 'text-amber-600',
    abandoned: 'text-muted-foreground',
    unresolved: 'text-red-600',
  };

  // Canvas panning — only when not dragging a node
  const handleMouseDown = (e: React.MouseEvent) => {
    if (draggedNode) return;
    setIsPanning(true);
    setPanStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning && !draggedNode) {
      setOffset({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  // Node drag handlers
  const handleNodeMouseDown = (nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDraggedNode(nodeId);
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!draggedNode) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const scaleX = 1000 / rect.width;
    const scaleY = 800 / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    setNodes((prev) =>
      prev.map((n) =>
        n.id === draggedNode
          ? { ...n, x: Math.max(50, Math.min(950, x)), y: Math.max(50, Math.min(750, y)) }
          : n,
      ),
    );
  };

  const handleSvgMouseUp = () => {
    setDraggedNode(null);
  };

  // Edge style helpers
  const getEdgeColor = (type: MapEdge['type']) => {
    switch (type) {
      case 'involved_in':
        return '#ef4444'; // warm red for conflict connections
      case 'located_at':
        return '#14b8a6'; // cool teal for location connections
      case 'part_of':
        return '#8b5cf6'; // purple for plotline connections
      case 'appears_in':
        return '#6b7280'; // gray for generic
      default:
        return '#6b7280';
    }
  };

  const getEdgeDashArray = (type: MapEdge['type']) => {
    switch (type) {
      case 'involved_in':
        return 'none'; // solid for character-conflict
      case 'located_at':
        return '6,4'; // dashed for location connections
      case 'part_of':
        return '3,3'; // dotted for plotline connections
      case 'appears_in':
        return 'none';
      default:
        return 'none';
    }
  };

  // Update selected node when nodes move (during drag)
  const currentSelectedNode = selectedNode
    ? nodes.find((n) => n.id === selectedNode.id) || selectedNode
    : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[90vw] w-full h-[85vh] p-0 gap-0">
        <DialogHeader className="px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-amber-600" />
              Карта романа
            </DialogTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setScale((s) => Math.min(s + 0.2, 2))}
              >
                <ZoomIn className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setScale((s) => Math.max(s - 0.2, 0.4))}
              >
                <ZoomOut className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setScale(1);
                  setOffset({ x: 0, y: 0 });
                }}
              >
                Сбросить
              </Button>
            </div>
          </div>
        </DialogHeader>
        <div
          className="flex-1 overflow-hidden bg-muted/30 relative cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">Загрузка карты...</p>
            </div>
          ) : (
            <svg
              ref={svgRef}
              width="100%"
              height="100%"
              viewBox="0 0 1000 800"
              style={{
                transform: `scale(${scale}) translate(${offset.x / scale}px, ${offset.y / scale}px)`,
                transformOrigin: 'center center',
              }}
              onMouseMove={handleSvgMouseMove}
              onMouseUp={handleSvgMouseUp}
              onMouseLeave={handleSvgMouseUp}
            >
              <defs>
                <filter id="glow">
                  <feGaussianBlur stdDeviation="3" result="coloredBlur" />
                  <feMerge>
                    <feMergeNode in="coloredBlur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Curved Edges */}
              {edges.map((edge, i) => {
                const fromNode = nodes.find((n) => n.id === edge.from);
                const toNode = nodes.find((n) => n.id === edge.to);
                if (!fromNode || !toNode) return null;

                const midX = (fromNode.x + toNode.x) / 2;
                const midY = (fromNode.y + toNode.y) / 2;
                // Offset the control point perpendicular to the line
                const dx = toNode.x - fromNode.x;
                const dy = toNode.y - fromNode.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                const curveOffset = 25;
                const cx = midX + (-dy / Math.max(len, 1)) * curveOffset;
                const cy = midY + (dx / Math.max(len, 1)) * curveOffset;

                const edgeColor = getEdgeColor(edge.type);
                const dashArray = getEdgeDashArray(edge.type);

                return (
                  <g key={`edge-${i}`}>
                    <path
                      d={`M ${fromNode.x} ${fromNode.y} Q ${cx} ${cy} ${toNode.x} ${toNode.y}`}
                      fill="none"
                      stroke={edgeColor}
                      strokeWidth="1.5"
                      strokeDasharray={dashArray}
                      opacity={0.45}
                    />
                    {edge.label && (
                      <text
                        x={cx}
                        y={cy - 5}
                        textAnchor="middle"
                        fill={edgeColor}
                        fontSize="9"
                        opacity={0.7}
                        fontWeight="500"
                      >
                        {edge.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {nodes.map((node) => {
                const isSelected = currentSelectedNode?.id === node.id;
                const isDragged = draggedNode === node.id;
                const size =
                  node.type === 'character' ? 30 : node.type === 'location' ? 25 : 22;

                return (
                  <g
                    key={node.id}
                    onMouseDown={(e) => handleNodeMouseDown(node.id, e)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedNode(isSelected ? null : node);
                    }}
                    className={isDragged ? 'cursor-grabbing' : 'cursor-grab'}
                  >
                    {/* Glow effect for selected */}
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={size + 8}
                        fill="none"
                        stroke={node.color}
                        strokeWidth="2"
                        opacity={0.4}
                        filter="url(#glow)"
                      />
                    )}

                    {/* Drag highlight ring */}
                    {isDragged && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={size + 5}
                        fill="none"
                        stroke={node.color}
                        strokeWidth="2"
                        opacity={0.3}
                        strokeDasharray="4,2"
                      />
                    )}

                    {/* Node shape */}
                    {node.type === 'character' ? (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={size}
                        fill={node.color}
                        opacity={0.9}
                        stroke="white"
                        strokeWidth="2"
                      />
                    ) : node.type === 'location' ? (
                      <rect
                        x={node.x - size}
                        y={node.y - size}
                        width={size * 2}
                        height={size * 2}
                        rx={6}
                        fill={node.color}
                        opacity={0.9}
                        stroke="white"
                        strokeWidth="2"
                      />
                    ) : node.type === 'plotline' ? (
                      <polygon
                        points={`${node.x},${node.y - size} ${node.x + size},${node.y} ${node.x},${node.y + size} ${node.x - size},${node.y}`}
                        fill={node.color}
                        opacity={0.9}
                        stroke="white"
                        strokeWidth="2"
                      />
                    ) : (
                      <polygon
                        points={`${node.x},${node.y - size} ${node.x + size},${node.y + size * 0.6} ${node.x - size},${node.y + size * 0.6}`}
                        fill={node.color}
                        opacity={0.9}
                        stroke="white"
                        strokeWidth="2"
                      />
                    )}

                    {/* Node icon/initial for characters */}
                    {node.type === 'character' && (
                      <text
                        x={node.x}
                        y={node.y + 5}
                        textAnchor="middle"
                        fill="white"
                        fontSize="16"
                        fontWeight="bold"
                      >
                        {node.label.charAt(0)}
                      </text>
                    )}

                    {/* Label */}
                    <text
                      x={node.x}
                      y={node.y + size + 18}
                      textAnchor="middle"
                      fill="currentColor"
                      className="text-foreground"
                      fontSize="12"
                      fontWeight="500"
                    >
                      {node.label}
                    </text>

                    {/* Status indicator */}
                    {node.status && (
                      <circle
                        cx={node.x + size - 4}
                        cy={node.y - size + 4}
                        r={5}
                        fill={
                          node.status === 'active'
                            ? '#10b981'
                            : node.status === 'resolved'
                              ? '#f59e0b'
                              : node.status === 'unresolved'
                                ? '#ef4444'
                                : '#6b7280'
                        }
                        stroke="white"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                );
              })}

              {/* Legend */}
              <g transform="translate(20, 20)">
                <rect
                  x="0"
                  y="0"
                  width="180"
                  height="170"
                  rx="8"
                  fill="var(--background)"
                  stroke="var(--border)"
                  opacity="0.92"
                />
                <text x="10" y="22" fill="currentColor" fontSize="12" fontWeight="600">
                  Легенда
                </text>

                {/* Node types */}
                <circle cx="20" cy="40" r="8" fill="#f59e0b" />
                <text x="35" y="44" fill="currentColor" fontSize="11">
                  Персонаж
                </text>
                <rect x="12" y="55" width="16" height="16" rx="3" fill="#14b8a6" />
                <text x="35" y="67" fill="currentColor" fontSize="11">
                  Локация
                </text>
                <polygon
                  points="20,78 28,88 20,98 12,88"
                  fill="#8b5cf6"
                />
                <text x="35" y="92" fill="currentColor" fontSize="11">
                  Сюжетная линия
                </text>
                <polygon
                  points="20,106 28,118 12,118"
                  fill="#ef4444"
                />
                <text x="35" y="115" fill="currentColor" fontSize="11">
                  Конфликт
                </text>

                {/* Edge types */}
                <line
                  x1="10"
                  y1="133"
                  x2="30"
                  y2="133"
                  stroke="#ef4444"
                  strokeWidth="1.5"
                  opacity="0.7"
                />
                <text x="35" y="137" fill="currentColor" fontSize="10">
                  Персонаж → Конфликт
                </text>
                <line
                  x1="10"
                  y1="148"
                  x2="30"
                  y2="148"
                  stroke="#14b8a6"
                  strokeWidth="1.5"
                  strokeDasharray="6,4"
                  opacity="0.7"
                />
                <text x="35" y="152" fill="currentColor" fontSize="10">
                  Локация → Конфликт
                </text>
                <line
                  x1="10"
                  y1="163"
                  x2="30"
                  y2="163"
                  stroke="#8b5cf6"
                  strokeWidth="1.5"
                  strokeDasharray="3,3"
                  opacity="0.7"
                />
                <text x="35" y="167" fill="currentColor" fontSize="10">
                  Персонаж → Сюжет
                </text>
              </g>

              {/* Hint text */}
              <text x="990" y="790" textAnchor="end" fill="currentColor" fontSize="10" opacity="0.4">
                Перетаскивайте узлы • Панорамирование фоном
              </text>
            </svg>
          )}

          {/* Selected node detail */}
          {currentSelectedNode && (
            <div className="absolute bottom-4 left-4 right-4 max-w-md bg-card border border-border rounded-xl p-4 shadow-lg">
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0"
                  style={{ backgroundColor: currentSelectedNode.color }}
                >
                  {currentSelectedNode.label.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm">{currentSelectedNode.label}</h3>
                    <Badge variant="outline" className="text-[10px] px-1.5">
                      {currentSelectedNode.type === 'character'
                        ? 'Персонаж'
                        : currentSelectedNode.type === 'location'
                          ? 'Локация'
                          : currentSelectedNode.type === 'plotline'
                            ? 'Сюжет'
                            : 'Конфликт'}
                    </Badge>
                    {currentSelectedNode.status && (
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] px-1.5',
                          statusColors[currentSelectedNode.status],
                        )}
                      >
                        {currentSelectedNode.status}
                      </Badge>
                    )}
                  </div>
                  {currentSelectedNode.detail && (
                    <p className="text-xs text-muted-foreground mt-1 whitespace-pre-line">
                      {currentSelectedNode.detail}
                    </p>
                  )}
                  {/* Connected nodes */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {edges
                      .filter(
                        (e) =>
                          e.from === currentSelectedNode.id ||
                          e.to === currentSelectedNode.id,
                      )
                      .map((e, i) => {
                        const connectedId =
                          e.from === currentSelectedNode.id ? e.to : e.from;
                        const connectedNode = nodes.find((n) => n.id === connectedId);
                        if (!connectedNode) return null;
                        return (
                          <Badge
                            key={i}
                            variant="secondary"
                            className="text-[10px] px-1.5 cursor-pointer hover:bg-muted"
                            style={{ borderColor: getEdgeColor(e.type), borderWidth: 1 }}
                            onClick={() => setSelectedNode(connectedNode)}
                          >
                            {connectedNode.label}
                            {e.label && (
                              <span className="ml-1 opacity-60">({e.label})</span>
                            )}
                          </Badge>
                        );
                      })}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 shrink-0"
                  onClick={() => setSelectedNode(null)}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

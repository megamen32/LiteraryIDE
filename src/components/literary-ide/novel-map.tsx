'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { charactersApi, locationsApi, plotLinesApi, conflictsApi, relationsApi } from '@/lib/api';
import type { Character, Location, PlotLine, Conflict, EntityRelation } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { X, GitBranch, ZoomIn, ZoomOut, RotateCcw, Filter, Maximize2, Pin, PinOff } from 'lucide-react';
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
  source?: string;
  pinned?: boolean;
}

interface MapEdge {
  from: string;
  to: string;
  label: string;
  type: string;
  description: string;
}

// Relaxation layout algorithm — positions related entities closer based on shared connections
function runRelaxationLayout(nodes: MapNode[], edges: MapEdge[], iterations = 150) {
  if (nodes.length === 0) return;

  const repulsionStrength = 4500;
  const attractionStrength = 0.018;
  const damping = 0.86;
  const idealEdgeLength = 180;

  // Build adjacency for similarity-based attraction boost
  const adjacency = new Map<string, Set<string>>();
  nodes.forEach((n) => adjacency.set(n.id, new Set()));
  edges.forEach((e) => {
    adjacency.get(e.from)?.add(e.to);
    adjacency.get(e.to)?.add(e.from);
  });

  const velocities = new Map<string, { vx: number; vy: number }>();
  nodes.forEach((n) => velocities.set(n.id, { vx: 0, vy: 0 }));

  for (let iter = 0; iter < iterations; iter++) {
    // Cooling schedule — reduce forces over time
    const cooling = 1 - (iter / iterations) * 0.5;

    // Repulsion between all pairs — stronger for same-type nodes
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);

        // Same type = more repulsion (spread out characters, etc.)
        const typeMultiplier = nodes[i].type === nodes[j].type ? 1.8 : 1;
        const force = (repulsionStrength * typeMultiplier * cooling) / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (!nodes[i].pinned) {
          velocities.get(nodes[i].id)!.vx -= fx;
          velocities.get(nodes[i].id)!.vy -= fy;
        }
        if (!nodes[j].pinned) {
          velocities.get(nodes[j].id)!.vx += fx;
          velocities.get(nodes[j].id)!.vy += fy;
        }
      }
    }

    // Attraction along edges — spring-like with ideal length
    for (const edge of edges) {
      const from = nodes.find((n) => n.id === edge.from);
      const to = nodes.find((n) => n.id === edge.to);
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Spring force: pulls toward ideal length
      const displacement = dist - idealEdgeLength;
      const force = attractionStrength * displacement * cooling;
      const fx = (dx / Math.max(dist, 1)) * force;
      const fy = (dy / Math.max(dist, 1)) * force;
      if (!from.pinned) {
        velocities.get(from.id)!.vx += fx;
        velocities.get(from.id)!.vy += fy;
      }
      if (!to.pinned) {
        velocities.get(to.id)!.vx -= fx;
        velocities.get(to.id)!.vy -= fy;
      }
    }

    // Extra attraction for nodes that share connections (text similarity proxy)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const neighbors_i = adjacency.get(nodes[i].id);
        const neighbors_j = adjacency.get(nodes[j].id);
        if (!neighbors_i || !neighbors_j) continue;

        let shared = 0;
        neighbors_i.forEach((n) => { if (neighbors_j.has(n)) shared++; });

        if (shared > 0) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
          const force = 0.004 * shared * cooling;
          const fx = (dx / dist) * force * dist * 0.1;
          const fy = (dy / dist) * force * dist * 0.1;
          if (!nodes[i].pinned) {
            velocities.get(nodes[i].id)!.vx += fx;
            velocities.get(nodes[i].id)!.vy += fy;
          }
          if (!nodes[j].pinned) {
            velocities.get(nodes[j].id)!.vx -= fx;
            velocities.get(nodes[j].id)!.vy -= fy;
          }
        }
      }
    }

    // Apply velocities with damping
    for (const node of nodes) {
      if (node.pinned) continue;
      const v = velocities.get(node.id)!;
      v.vx *= damping;
      v.vy *= damping;
      // Limit max velocity
      const maxV = 15;
      v.vx = Math.max(-maxV, Math.min(maxV, v.vx));
      v.vy = Math.max(-maxV, Math.min(maxV, v.vy));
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
  const [relaxing, setRelaxing] = useState(false);
  const [visibleTypes, setVisibleTypes] = useState<Set<string>>(new Set(['character', 'location', 'plotline', 'conflict']));
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [chars, locs, plots, confs, relations] = await Promise.all([
        charactersApi.list(projectId),
        locationsApi.list(projectId),
        plotLinesApi.list(projectId),
        conflictsApi.list(projectId),
        relationsApi.list(projectId),
      ]);

      const newNodes: MapNode[] = [];
      const newEdges: MapEdge[] = [];

      // Characters - spread in center area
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
          source: c.source,
        });
      });

      // Locations - outer area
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
          source: l.source,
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
          source: p.source,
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
          source: c.source,
        });
      });

      // Build edges from LLM-generated relationships in DB
      for (const rel of relations) {
        const fromNodeId = `${rel.fromType === 'plotline' ? 'plot' : rel.fromType.slice(0, 4)}-${rel.fromId}`;
        const toNodeId = `${rel.toType === 'plotline' ? 'plot' : rel.toType.slice(0, 4)}-${rel.toId}`;

        const fromExists = newNodes.some((n) => n.id === fromNodeId);
        const toExists = newNodes.some((n) => n.id === toNodeId);

        if (fromExists && toExists) {
          newEdges.push({
            from: fromNodeId,
            to: toNodeId,
            label: rel.relationType,
            type: rel.relationType,
            description: rel.description,
          });
        }
      }

      // Run relaxation layout
      runRelaxationLayout(newNodes, newEdges, 150);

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

  const statusColors: Record<string, string> = {
    active: 'text-emerald-600',
    resolved: 'text-amber-600',
    abandoned: 'text-muted-foreground',
    unresolved: 'text-red-600',
  };

  // Re-run relaxation layout on current node positions
  const handleRelayout = useCallback(() => {
    setRelaxing(true);
    // Use requestAnimationFrame to not block UI
    requestAnimationFrame(() => {
      setNodes((prev) => {
        const newNodes = prev.map((n) => ({ ...n }));
        const visibleEdges = edges.filter((e) => {
          const fromNode = newNodes.find((n) => n.id === e.from);
          const toNode = newNodes.find((n) => n.id === e.to);
          return fromNode && toNode && visibleTypes.has(fromNode.type) && visibleTypes.has(toNode.type);
        });
        runRelaxationLayout(newNodes, visibleEdges, 200);
        return newNodes;
      });
      setTimeout(() => setRelaxing(false), 300);
    });
  }, [edges, visibleTypes]);

  // Fit all nodes in view
  const handleFitView = useCallback(() => {
    const visibleNodes = nodes.filter((n) => visibleTypes.has(n.type));
    if (visibleNodes.length === 0) return;

    const minX = Math.min(...visibleNodes.map((n) => n.x));
    const maxX = Math.max(...visibleNodes.map((n) => n.x));
    const minY = Math.min(...visibleNodes.map((n) => n.y));
    const maxY = Math.max(...visibleNodes.map((n) => n.y));

    const padding = 80;
    const contentW = maxX - minX + padding * 2;
    const contentH = maxY - minY + padding * 2;

    const container = containerRef.current;
    if (!container) return;
    const containerW = container.clientWidth;
    const containerH = container.clientHeight;

    const newScale = Math.min(containerW / contentW, containerH / contentH, 2);
    setScale(Math.max(0.4, Math.min(newScale, 2)));

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const offsetX = (containerW / 2 - centerX * newScale);
    const offsetY = (containerH / 2 - centerY * newScale);
    setOffset({ x: offsetX, y: offsetY });
  }, [nodes, visibleTypes]);

  // Toggle pin on a node
  const togglePin = useCallback((nodeId: string) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, pinned: !n.pinned } : n))
    );
  }, []);

  // Toggle entity type visibility
  const toggleTypeVisibility = useCallback((type: string) => {
    setVisibleTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size > 1) next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  }, []);

  // SVG coordinate conversion helper
  const screenToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = 1000 / rect.width;
    const scaleY = 800 / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }, []);

  // Canvas panning — mouse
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

  // Node drag handlers — mouse
  const handleNodeMouseDown = (nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDraggedNode(nodeId);
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!draggedNode) return;
    const { x, y } = screenToSvg(e.clientX, e.clientY);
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

  // Touch event handlers
  const touchStateRef = useRef<{
    touchId: number | null;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    dragNodeId: string | null;
    lastTouchX: number;
    lastTouchY: number;
  }>({
    touchId: null,
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    dragNodeId: null,
    lastTouchX: 0,
    lastTouchY: 0,
  });

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const state = touchStateRef.current;
      state.touchId = touch.identifier;
      state.startX = touch.clientX;
      state.startY = touch.clientY;
      state.startOffsetX = offset.x;
      state.startOffsetY = offset.y;
      state.lastTouchX = touch.clientX;
      state.lastTouchY = touch.clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const state = touchStateRef.current;

      if (state.dragNodeId) {
        // Node dragging
        e.preventDefault();
        const { x, y } = screenToSvg(touch.clientX, touch.clientY);
        setNodes((prev) =>
          prev.map((n) =>
            n.id === state.dragNodeId
              ? { ...n, x: Math.max(50, Math.min(950, x)), y: Math.max(50, Math.min(750, y)) }
              : n,
          ),
        );
      } else {
        // Panning
        const dx = touch.clientX - state.startX;
        const dy = touch.clientY - state.startY;
        setOffset({
          x: state.startOffsetX + dx,
          y: state.startOffsetY + dy,
        });
      }
      state.lastTouchX = touch.clientX;
      state.lastTouchY = touch.clientY;
    }
  };

  const handleTouchEnd = () => {
    const state = touchStateRef.current;
    state.dragNodeId = null;
    state.touchId = null;
  };

  const handleNodeTouchStart = (nodeId: string, e: React.TouchEvent) => {
    e.stopPropagation();
    const touch = e.touches[0];
    const state = touchStateRef.current;
    state.dragNodeId = nodeId;
    state.touchId = touch.identifier;
    setDraggedNode(nodeId);
  };

  // Edge style helpers
  const getEdgeColor = (type: string) => {
    const colors: Record<string, string> = {
      involved_in: '#ef4444',
      opposes: '#dc2626',
      hates: '#b91c1c',
      located_at: '#14b8a6',
      appears_in: '#14b8a6',
      part_of: '#8b5cf6',
      allied_with: '#10b981',
      loves: '#ec4899',
      mentors: '#f59e0b',
      related_to: '#6366f1',
      other: '#6b7280',
    };
    return colors[type] || '#6b7280';
  };

  const getEdgeDashArray = (type: string) => {
    const dash: Record<string, string> = {
      involved_in: 'none',
      opposes: '8,4',
      located_at: '6,4',
      appears_in: '6,4',
      part_of: '3,3',
      allied_with: 'none',
      loves: '2,4',
      hates: '8,4',
      mentors: '4,4',
      related_to: '2,2',
      other: '4,2',
    };
    return dash[type] || '4,2';
  };

  const relationTypeLabels: Record<string, string> = {
    involved_in: 'участвует',
    located_at: 'место',
    appears_in: 'появляется',
    part_of: 'часть',
    opposes: 'противостоит',
    allied_with: 'союзник',
    loves: 'любит',
    hates: 'ненавидит',
    mentors: 'наставляет',
    related_to: 'родство',
    other: 'связь',
  };

  const currentSelectedNode = selectedNode
    ? nodes.find((n) => n.id === selectedNode.id) || selectedNode
    : null;

  // Filtered nodes/edges
  const filteredNodes = nodes.filter((n) => visibleTypes.has(n.type));
  const filteredEdges = edges.filter((e) => {
    const fromNode = nodes.find((n) => n.id === e.from);
    const toNode = nodes.find((n) => n.id === e.to);
    return fromNode && toNode && visibleTypes.has(fromNode.type) && visibleTypes.has(toNode.type);
  });

  // Type filter config
  const typeFilterConfig = [
    { type: 'character', label: 'Персонажи', color: '#f59e0b', icon: '●' },
    { type: 'location', label: 'Локации', color: '#14b8a6', icon: '■' },
    { type: 'plotline', label: 'Сюжеты', color: '#8b5cf6', icon: '◆' },
    { type: 'conflict', label: 'Конфликты', color: '#ef4444', icon: '▲' },
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[90vw] w-full h-[85vh] p-0 gap-0">
        <DialogHeader className="px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <DialogTitle className="flex items-center gap-2">
              <GitBranch className="w-5 h-5 text-amber-600" />
              Карта романа
              <Badge variant="outline" className="text-[10px] ml-2">
                {filteredNodes.length} узлов · {filteredEdges.length} связей
              </Badge>
              {relaxing && (
                <Badge variant="outline" className="text-[10px] ml-1 text-amber-600 border-amber-500/30">
                  Перерасчёт...
                </Badge>
              )}
            </DialogTitle>
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Type Filters */}
              {typeFilterConfig.map((tc) => (
                <Button
                  key={tc.type}
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-7 px-2 text-xs gap-1',
                    visibleTypes.has(tc.type) ? 'opacity-100' : 'opacity-40 line-through'
                  )}
                  onClick={() => toggleTypeVisibility(tc.type)}
                >
                  <span style={{ color: tc.color }}>{tc.icon}</span>
                  {tc.label}
                </Button>
              ))}

              <div className="w-px h-5 bg-border mx-1" />

              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setScale((s) => Math.min(s + 0.2, 2))}
                title="Приблизить"
              >
                <ZoomIn className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setScale((s) => Math.max(s - 0.2, 0.4))}
                title="Отдалить"
              >
                <ZoomOut className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs"
                onClick={handleFitView}
                title="Вместить всё"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Вместить</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs border-amber-500/30 text-amber-600 hover:bg-amber-500/10"
                onClick={handleRelayout}
                disabled={relaxing}
                title="Пересчитать расположение"
              >
                <RotateCcw className={cn('w-3.5 h-3.5', relaxing && 'animate-spin')} />
                <span className="hidden sm:inline">Перерасчёт</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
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
          ref={containerRef}
          className="flex-1 overflow-hidden bg-muted/30 relative cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground">Загрузка карты...</p>
            </div>
          ) : filteredNodes.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <GitBranch className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-muted-foreground">Карта пуста</p>
                <p className="text-sm text-muted-foreground/60">Используйте «Извлечь карту» в редакторе</p>
              </div>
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
                <filter id="shadow">
                  <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.3" />
                </filter>
              </defs>

              {/* Curved Edges */}
              {filteredEdges.map((edge, i) => {
                const fromNode = nodes.find((n) => n.id === edge.from);
                const toNode = nodes.find((n) => n.id === edge.to);
                if (!fromNode || !toNode) return null;

                const midX = (fromNode.x + toNode.x) / 2;
                const midY = (fromNode.y + toNode.y) / 2;
                const dx = toNode.x - fromNode.x;
                const dy = toNode.y - fromNode.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                const curveOffset = 25;
                const cx = midX + (-dy / Math.max(len, 1)) * curveOffset;
                const cy = midY + (dx / Math.max(len, 1)) * curveOffset;

                const edgeColor = getEdgeColor(edge.type);
                const dashArray = getEdgeDashArray(edge.type);
                const label = relationTypeLabels[edge.type] || edge.type;

                const isHighlighted = currentSelectedNode && (
                  edge.from === currentSelectedNode.id || edge.to === currentSelectedNode.id
                );

                return (
                  <g key={`edge-${i}`}>
                    <path
                      d={`M ${fromNode.x} ${fromNode.y} Q ${cx} ${cy} ${toNode.x} ${toNode.y}`}
                      fill="none"
                      stroke={edgeColor}
                      strokeWidth={isHighlighted ? '2.5' : '1.5'}
                      strokeDasharray={dashArray}
                      opacity={isHighlighted ? 0.8 : 0.4}
                    />
                    <text
                      x={cx}
                      y={cy - 5}
                      textAnchor="middle"
                      fill={edgeColor}
                      fontSize="9"
                      opacity={isHighlighted ? 1 : 0.6}
                      fontWeight="500"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Nodes */}
              {filteredNodes.map((node) => {
                const isSelected = currentSelectedNode?.id === node.id;
                const isDragged = draggedNode === node.id;
                const isPinned = node.pinned;
                const size =
                  node.type === 'character' ? 30 : node.type === 'location' ? 25 : 22;

                return (
                  <g
                    key={node.id}
                    onMouseDown={(e) => handleNodeMouseDown(node.id, e)}
                    onTouchStart={(e) => handleNodeTouchStart(node.id, e)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isDragged) setSelectedNode(isSelected ? null : node);
                    }}
                    className={isDragged ? 'cursor-grabbing' : 'cursor-grab'}
                    filter={isDragged ? 'url(#shadow)' : undefined}
                  >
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

                    {/* Pin indicator */}
                    {isPinned && (
                      <g transform={`translate(${node.x + size - 2}, ${node.y - size - 2})`}>
                        <circle r={6} fill="white" stroke={node.color} strokeWidth="1.5" />
                        <text textAnchor="middle" y={4} fontSize="8" fill={node.color}>📌</text>
                      </g>
                    )}

                    {/* Author source indicator */}
                    {node.source === 'author' && !isPinned && (
                      <circle
                        cx={node.x + size - 2}
                        cy={node.y - size + 2}
                        r={4}
                        fill="#f59e0b"
                        stroke="white"
                        strokeWidth="1.5"
                      />
                    )}

                    {node.type === 'character' ? (
                      <circle cx={node.x} cy={node.y} r={size} fill={node.color} opacity={0.9} stroke="white" strokeWidth="2" />
                    ) : node.type === 'location' ? (
                      <rect x={node.x - size} y={node.y - size} width={size * 2} height={size * 2} rx={6} fill={node.color} opacity={0.9} stroke="white" strokeWidth="2" />
                    ) : node.type === 'plotline' ? (
                      <polygon points={`${node.x},${node.y - size} ${node.x + size},${node.y} ${node.x},${node.y + size} ${node.x - size},${node.y}`} fill={node.color} opacity={0.9} stroke="white" strokeWidth="2" />
                    ) : (
                      <polygon points={`${node.x},${node.y - size} ${node.x + size},${node.y + size * 0.6} ${node.x - size},${node.y + size * 0.6}`} fill={node.color} opacity={0.9} stroke="white" strokeWidth="2" />
                    )}

                    {node.type === 'character' && (
                      <text x={node.x} y={node.y + 5} textAnchor="middle" fill="white" fontSize="16" fontWeight="bold">
                        {node.label.charAt(0)}
                      </text>
                    )}

                    <text x={node.x} y={node.y + size + 18} textAnchor="middle" fill="currentColor" className="text-foreground" fontSize="12" fontWeight="500">
                      {node.label}
                    </text>

                    {node.status && (
                      <circle
                        cx={node.x + size - 4}
                        cy={node.y - size + 4}
                        r={5}
                        fill={
                          node.status === 'active' ? '#10b981' :
                          node.status === 'resolved' ? '#f59e0b' :
                          node.status === 'unresolved' ? '#ef4444' : '#6b7280'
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
                <rect x="0" y="0" width="190" height="215" rx="8" fill="var(--background)" stroke="var(--border)" opacity="0.92" />
                <text x="10" y="22" fill="currentColor" fontSize="12" fontWeight="600">Легенда</text>

                <circle cx="20" cy="40" r="8" fill="#f59e0b" />
                <text x="35" y="44" fill="currentColor" fontSize="11">Персонаж</text>
                <rect x="12" y="55" width="16" height="16" rx="3" fill="#14b8a6" />
                <text x="35" y="67" fill="currentColor" fontSize="11">Локация</text>
                <polygon points="20,78 28,88 20,98 12,88" fill="#8b5cf6" />
                <text x="35" y="92" fill="currentColor" fontSize="11">Сюжетная линия</text>
                <polygon points="20,106 28,118 12,118" fill="#ef4444" />
                <text x="35" y="115" fill="currentColor" fontSize="11">Конфликт</text>

                {/* Source indicator */}
                <circle cx="20" cy="133" r="4" fill="#f59e0b" stroke="white" strokeWidth="1.5" />
                <text x="35" y="137" fill="currentColor" fontSize="10">Отредактировано автором</text>

                {/* Pin indicator */}
                <text x="16" y="155" fontSize="10">📌</text>
                <text x="35" y="155" fill="currentColor" fontSize="10">Закреплённый узел</text>

                {/* Edge types */}
                <line x1="10" y1="173" x2="30" y2="173" stroke="#ef4444" strokeWidth="1.5" opacity="0.7" />
                <text x="35" y="177" fill="currentColor" fontSize="10">Конфликт/Участие</text>
                <line x1="10" y1="190" x2="30" y2="190" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="6,4" opacity="0.7" />
                <text x="35" y="194" fill="currentColor" fontSize="10">Локация/Появление</text>
                <line x1="10" y1="205" x2="30" y2="205" stroke="#8b5cf6" strokeWidth="1.5" strokeDasharray="3,3" opacity="0.7" />
                <text x="35" y="209" fill="currentColor" fontSize="10">Сюжет/Часть</text>
              </g>

              <text x="990" y="790" textAnchor="end" fill="currentColor" fontSize="10" opacity="0.4">
                Перетаскивайте узлы • Панорамирование фоном • Связи построены AI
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
                    {currentSelectedNode.source === 'author' && (
                      <Badge variant="outline" className="text-[10px] px-1.5 text-amber-600 border-amber-500/30">
                        автор
                      </Badge>
                    )}
                    {currentSelectedNode.status && (
                      <Badge variant="outline" className={cn('text-[10px] px-1.5', statusColors[currentSelectedNode.status])}>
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
                    {filteredEdges
                      .filter(
                        (e) =>
                          e.from === currentSelectedNode.id ||
                          e.to === currentSelectedNode.id,
                      )
                      .map((e, i) => {
                        const connectedId =
                          e.from === currentSelectedNode.id ? e.to : e.from;
                        const connectedNode = nodes.find((n) => n.id === connectedId);
                        if (!connectedNode || !visibleTypes.has(connectedNode.type)) return null;
                        return (
                          <Badge
                            key={i}
                            variant="secondary"
                            className="text-[10px] px-1.5 cursor-pointer hover:bg-muted"
                            style={{ borderColor: getEdgeColor(e.type), borderWidth: 1 }}
                            onClick={() => setSelectedNode(connectedNode)}
                          >
                            {connectedNode.label}
                            <span className="ml-1 opacity-60">
                              ({relationTypeLabels[e.type] || e.type})
                            </span>
                          </Badge>
                        );
                      })}
                  </div>
                  {/* Pin button */}
                  <div className="mt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] gap-1"
                      onClick={() => togglePin(currentSelectedNode.id)}
                    >
                      {currentSelectedNode.pinned ? (
                        <>
                          <PinOff className="w-3 h-3" />
                          Открепить
                        </>
                      ) : (
                        <>
                          <Pin className="w-3 h-3" />
                          Закрепить
                        </>
                      )}
                    </Button>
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

'use client';

import { useState, useEffect, useCallback } from 'react';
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

export function NovelMap({ projectId, open, onClose }: NovelMapProps) {
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [edges, setEdges] = useState<MapEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [scale, setScale] = useState(1);
  const [selectedNode, setSelectedNode] = useState<MapNode | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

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
      const centerX = 500;
      const centerY = 400;

      // Characters - inner circle
      chars.forEach((c: Character, i: number) => {
        const angle = (2 * Math.PI * i) / Math.max(chars.length, 1) - Math.PI / 2;
        const radius = 180;
        newNodes.push({
          id: `char-${c.id}`,
          label: c.name,
          type: 'character',
          x: centerX + radius * Math.cos(angle),
          y: centerY + radius * Math.sin(angle),
          color: c.color || '#f59e0b',
          detail: `${c.role ? `Роль: ${c.role}\n` : ''}${c.motivation ? `Мотивация: ${c.motivation}\n` : ''}${c.traits ? `Черты: ${c.traits}` : ''}`,
        });
      });

      // Locations - outer ring
      locs.forEach((l: Location, i: number) => {
        const angle = (2 * Math.PI * i) / Math.max(locs.length, 1) - Math.PI / 4;
        const radius = 340;
        newNodes.push({
          id: `loc-${l.id}`,
          label: l.name,
          type: 'location',
          x: centerX + radius * Math.cos(angle),
          y: centerY + radius * Math.sin(angle),
          color: '#14b8a6',
          detail: l.description,
        });
      });

      // Plot lines - top area
      plots.forEach((p: PlotLine, i: number) => {
        newNodes.push({
          id: `plot-${p.id}`,
          label: p.name,
          type: 'plotline',
          x: centerX - 300 + i * 200,
          y: 80,
          color: p.color || '#8b5cf6',
          detail: p.description,
          status: p.status,
        });
        // Connect plot lines to center
        newEdges.push({
          from: `plot-${p.id}`,
          to: 'center',
          label: '',
          type: 'part_of',
        });
      });

      // Conflicts - bottom area
      confs.forEach((c: Conflict, i: number) => {
        newNodes.push({
          id: `conf-${c.id}`,
          label: c.type === 'internal' ? '⬡ Внутренний' : c.type === 'interpersonal' ? '⬡ Межличностный' : '⬡ Внешний',
          type: 'conflict',
          x: centerX - 250 + i * 200,
          y: 720,
          color: '#ef4444',
          detail: c.description,
          status: c.status,
        });
        // Connect conflicts to center
        newEdges.push({
          from: `conf-${c.id}`,
          to: 'center',
          label: '',
          type: 'involved_in',
        });
      });

      // Add center node (the novel)
      newNodes.push({
        id: 'center',
        label: '📖 Роман',
        type: 'plotline',
        x: centerX,
        y: centerY,
        color: '#f59e0b',
        detail: 'Центральная точка — роман',
      });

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

  const handleMouseDown = (e: React.MouseEvent) => {
    setDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragging) {
      setOffset({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    }
  };

  const handleMouseUp = () => {
    setDragging(false);
  };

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
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setScale((s) => Math.min(s + 0.2, 2))}>
                <ZoomIn className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setScale((s) => Math.max(s - 0.2, 0.4))}>
                <ZoomOut className="w-4 h-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => { setScale(1); setOffset({ x: 0, y: 0 }); }}>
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
              width="100%"
              height="100%"
              viewBox="0 0 1000 800"
              style={{ transform: `scale(${scale}) translate(${offset.x / scale}px, ${offset.y / scale}px)`, transformOrigin: 'center center' }}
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

              {/* Edges */}
              {edges.map((edge, i) => {
                const fromNode = nodes.find((n) => n.id === edge.from);
                const toNode = nodes.find((n) => n.id === edge.to);
                if (!fromNode || !toNode) return null;
                return (
                  <line
                    key={i}
                    x1={fromNode.x}
                    y1={fromNode.y}
                    x2={toNode.x}
                    y2={toNode.y}
                    stroke="currentColor"
                    className="text-border"
                    strokeWidth="1.5"
                    strokeDasharray={edge.type === 'part_of' ? '6,4' : 'none'}
                    opacity={0.5}
                  />
                );
              })}

              {/* Nodes */}
              {nodes.map((node) => {
                const isSelected = selectedNode?.id === node.id;
                const size = node.type === 'character' ? 30 : node.type === 'location' ? 25 : 22;
                return (
                  <g
                    key={node.id}
                    onClick={(e) => { e.stopPropagation(); setSelectedNode(isSelected ? null : node); }}
                    className="cursor-pointer"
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

                    {/* Node icon/initial */}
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
                        fill={node.status === 'active' ? '#10b981' : node.status === 'resolved' ? '#f59e0b' : node.status === 'unresolved' ? '#ef4444' : '#6b7280'}
                        stroke="white"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                );
              })}

              {/* Legend */}
              <g transform="translate(20, 20)">
                <rect x="0" y="0" width="160" height="110" rx="8" fill="var(--background)" stroke="var(--border)" opacity="0.9" />
                <text x="10" y="22" fill="currentColor" fontSize="12" fontWeight="600">Легенда</text>
                <circle cx="20" cy="40" r="8" fill="#f59e0b" />
                <text x="35" y="44" fill="currentColor" fontSize="11">Персонаж</text>
                <rect x="12" y="55" width="16" height="16" rx="3" fill="#14b8a6" />
                <text x="35" y="67" fill="currentColor" fontSize="11">Локация</text>
                <polygon points="20,78 28,88 20,98 12,88" fill="#8b5cf6" />
                <text x="35" y="92" fill="currentColor" fontSize="11">Сюжетная линия</text>
              </g>
            </svg>
          )}

          {/* Selected node detail */}
          {selectedNode && (
            <div className="absolute bottom-4 left-4 right-4 max-w-md bg-card border border-border rounded-xl p-4 shadow-lg">
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0"
                  style={{ backgroundColor: selectedNode.color }}
                >
                  {selectedNode.label.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm">{selectedNode.label}</h3>
                    <Badge variant="outline" className="text-[10px] px-1.5">
                      {selectedNode.type === 'character' ? 'Персонаж' : selectedNode.type === 'location' ? 'Локация' : selectedNode.type === 'plotline' ? 'Сюжет' : 'Конфликт'}
                    </Badge>
                    {selectedNode.status && (
                      <Badge variant="outline" className={cn('text-[10px] px-1.5', statusColors[selectedNode.status])}>
                        {selectedNode.status}
                      </Badge>
                    )}
                  </div>
                  {selectedNode.detail && (
                    <p className="text-xs text-muted-foreground mt-1 whitespace-pre-line">{selectedNode.detail}</p>
                  )}
                </div>
                <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => setSelectedNode(null)}>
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

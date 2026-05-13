'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAppStore } from '@/lib/store';
import { chaptersApi, charactersApi, locationsApi, plotLinesApi, conflictsApi, scenesApi, contradictionsApi, aiApi } from '@/lib/api';
import type { Chapter, Character, Location, PlotLine, Conflict, Scene, Contradiction, SidebarView } from '@/lib/types';
import {
  BookOpen,
  Users,
  MapPin,
  GitBranch,
  Swords,
  Clapperboard,
  AlertTriangle,
  Plus,
  FileText,
  ChevronRight,
  Loader2,
  Trash2,
  Pencil,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const viewConfig: Record<SidebarView, { icon: typeof BookOpen; label: string; color: string }> = {
  chapters: { icon: BookOpen, label: 'Главы', color: 'text-amber-600' },
  characters: { icon: Users, label: 'Персонажи', color: 'text-emerald-600' },
  locations: { icon: MapPin, label: 'Локации', color: 'text-teal-600' },
  plotlines: { icon: GitBranch, label: 'Сюжетные линии', color: 'text-violet-600' },
  conflicts: { icon: Swords, label: 'Конфликты', color: 'text-red-600' },
  scenes: { icon: Clapperboard, label: 'Сцены', color: 'text-sky-600' },
  contradictions: { icon: AlertTriangle, label: 'Противоречия', color: 'text-orange-600' },
};

interface SidebarProps {
  projectId: string;
  onAddEntity: (type: SidebarView) => void;
  onEditEntity: (type: SidebarView, entity: Character | Location | PlotLine | Conflict) => void;
}

export function Sidebar({ projectId, onAddEntity, onEditEntity }: SidebarProps) {
  const {
    sidebarView,
    setSidebarView,
    currentChapterId,
    setCurrentChapterId,
    sidebarOpen,
    setSidebarOpen,
  } = useAppStore();

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [plotLines, setPlotLines] = useState<PlotLine[]>([]);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [contradictions, setContradictions] = useState<Contradiction[]>([]);
  const [loading, setLoading] = useState(true);
  const [findingContradictions, setFindingContradictions] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ch, chars, locs, plots, con, sc, contra] = await Promise.all([
        chaptersApi.list(projectId),
        charactersApi.list(projectId),
        locationsApi.list(projectId),
        plotLinesApi.list(projectId),
        conflictsApi.list(projectId),
        scenesApi.list(projectId),
        contradictionsApi.list(projectId),
      ]);
      setChapters(ch);
      setCharacters(chars);
      setLocations(locs);
      setPlotLines(plots);
      setConflicts(con);
      setScenes(sc);
      setContradictions(contra);
    } catch (err) {
      console.error('Failed to load sidebar data:', err);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDeleteChapter = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await chaptersApi.delete(id);
      setChapters((prev) => prev.filter((c) => c.id !== id));
      if (currentChapterId === id) setCurrentChapterId(null);
    } catch (err) {
      console.error('Failed to delete chapter:', err);
    }
  };

  const handleDeleteCharacter = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await charactersApi.delete(id);
      setCharacters((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete character:', err);
    }
  };

  const handleDeleteLocation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await locationsApi.delete(id);
      setLocations((prev) => prev.filter((l) => l.id !== id));
    } catch (err) {
      console.error('Failed to delete location:', err);
    }
  };

  const handleDeletePlotLine = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await plotLinesApi.delete(id);
      setPlotLines((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error('Failed to delete plot line:', err);
    }
  };

  const handleDeleteConflict = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await conflictsApi.delete(id);
      setConflicts((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete conflict:', err);
    }
  };

  const handleDeleteContradiction = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await contradictionsApi.delete(id);
      setContradictions((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete contradiction:', err);
    }
  };

  const handleContradictionStatus = async (id: string, currentStatus: string) => {
    const statusOrder = ['open', 'acknowledged', 'resolved', 'ignored'];
    const nextIndex = (statusOrder.indexOf(currentStatus) + 1) % statusOrder.length;
    const nextStatus = statusOrder[nextIndex];
    try {
      await contradictionsApi.update(id, { status: nextStatus });
      setContradictions(prev => prev.map(c => c.id === id ? { ...c, status: nextStatus } : c));
    } catch (err) {
      console.error('Failed to update contradiction status:', err);
    }
  };

  const handleFindContradictions = async () => {
    setFindingContradictions(true);
    try {
      await aiApi.findContradictions({ projectId });
      const updated = await contradictionsApi.list(projectId);
      setContradictions(updated);
    } catch (err) {
      console.error('Failed to find contradictions:', err);
    } finally {
      setFindingContradictions(false);
    }
  };

  const roleLabels: Record<string, string> = {
    protagonist: 'Протагонист',
    antagonist: 'Антагонист',
    supporting: 'Второстепенный',
    minor: 'Эпизодический',
  };

  const statusColors: Record<string, string> = {
    active: 'bg-emerald-500/10 text-emerald-600',
    resolved: 'bg-amber-500/10 text-amber-600',
    abandoned: 'bg-muted text-muted-foreground',
    unresolved: 'bg-red-500/10 text-red-600',
  };

  const statusLabels: Record<string, string> = {
    active: 'Активна',
    resolved: 'Разрешён',
    abandoned: 'Заброшен',
    unresolved: 'Не разрешён',
  };

  const typeLabels: Record<string, string> = {
    internal: 'Внутренний',
    external: 'Внешний',
    interpersonal: 'Межличностный',
  };

  const contradictionTypeLabels: Record<string, string> = {
    factual: 'Фактическое',
    chronological: 'Хронологическое',
    motivational: 'Мотивационное',
    psychological: 'Психологическое',
    world: 'Мироустройство',
    plot: 'Сюжетное',
    style: 'Стилистическое',
    editorial: 'Редакционное',
  };

  const contradictionTypeColors: Record<string, string> = {
    factual: 'bg-red-500/10 text-red-700 dark:text-red-400',
    chronological: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    motivational: 'bg-purple-500/10 text-purple-700 dark:text-purple-400',
    psychological: 'bg-pink-500/10 text-pink-700 dark:text-pink-400',
    world: 'bg-teal-500/10 text-teal-700 dark:text-teal-400',
    plot: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
    style: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    editorial: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  };

  const severityColors: Record<string, string> = {
    critical: 'bg-red-500/15 text-red-600 border-red-500/20',
    warning: 'bg-amber-500/15 text-amber-600 border-amber-500/20',
    info: 'bg-sky-500/15 text-sky-600 border-sky-500/20',
  };

  const severityLabels: Record<string, string> = {
    critical: 'Критичное',
    warning: 'Предупреждение',
    info: 'Информация',
  };

  const contradictionStatusColors: Record<string, string> = {
    open: 'bg-red-500/10 text-red-600',
    acknowledged: 'bg-amber-500/10 text-amber-600',
    resolved: 'bg-emerald-500/10 text-emerald-600',
    ignored: 'bg-muted text-muted-foreground',
  };

  const contradictionStatusLabels: Record<string, string> = {
    open: 'Открыто',
    acknowledged: 'Признано',
    resolved: 'Решено',
    ignored: 'Игнор',
  };

  const sceneFunctionLabels: Record<string, string> = {
    exposition: 'Экспозиция',
    rising_action: 'Нарастание',
    climax: 'Кульминация',
    falling_action: 'Спад',
    resolution: 'Развязка',
    transition: 'Переход',
    revelation: 'Открытие',
    conflict_intro: 'Введение конфликта',
    character_dev: 'Развитие персонажа',
    foreshadowing: 'Предзнаменование',
  };

  if (!sidebarOpen) {
    return (
      <div className="w-12 border-r border-border bg-card flex flex-col items-center py-3 gap-1">
        {Object.entries(viewConfig).map(([key, config]) => {
          const Icon = config.icon;
          return (
            <Button
              key={key}
              variant="ghost"
              size="icon"
              className={cn('h-9 w-9', sidebarView === key && 'bg-amber-500/10 text-amber-600')}
              onClick={() => {
                setSidebarView(key as SidebarView);
                setSidebarOpen(true);
              }}
            >
              <Icon className="w-4 h-4" />
            </Button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="w-64 md:w-72 border-r border-border bg-card flex flex-col h-full shrink-0
      max-md:absolute max-md:left-0 max-md:top-0 max-md:bottom-0 max-md:z-30 max-md:shadow-2xl">
      {/* Backdrop for mobile overlay */}
      <div
        className="hidden max-md:block fixed inset-0 bg-black/40 z-[-1]"
        onClick={() => setSidebarOpen(false)}
      />
      {/* View Tabs */}
      <div className="flex items-center border-b border-border px-2 py-1.5">
        <div className="flex gap-0.5 flex-1 overflow-x-auto">
          {Object.entries(viewConfig).map(([key, config]) => {
            const Icon = config.icon;
            return (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                className={cn(
                  'h-8 px-2.5 text-xs gap-1.5 shrink-0',
                  sidebarView === key && 'bg-amber-500/10 text-amber-600 hover:bg-amber-500/15'
                )}
                onClick={() => setSidebarView(key as SidebarView)}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{config.label}</span>
              </Button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-3">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : sidebarView === 'chapters' ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Главы ({chapters.length})
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onAddEntity('chapters')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              {chapters.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Нет глав. Добавьте первую.
                </p>
              ) : (
                chapters.map((chapter) => (
                  <div
                    key={chapter.id}
                    onClick={() => setCurrentChapterId(chapter.id)}
                    className={cn(
                      'group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors',
                      currentChapterId === chapter.id
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        : 'hover:bg-muted'
                    )}
                  >
                    <FileText className="w-4 h-4 shrink-0 opacity-50" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{chapter.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {chapter.wordCount} слов
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0"
                      onClick={(e) => handleDeleteChapter(chapter.id, e)}
                    >
                      <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                    </Button>
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-30" />
                  </div>
                ))
              )}
            </div>
          ) : sidebarView === 'characters' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Персонажи ({characters.length})
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onAddEntity('characters')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              {characters.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Персонажи появятся после AI-анализа текста
                </p>
              ) : (
                characters.map((char) => (
                  <div
                    key={char.id}
                    className="group p-3 rounded-lg border border-border hover:border-amber-500/30 transition-colors"
                  >
                    <div className="flex items-start gap-2">
                      <div
                        className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold"
                        style={{ backgroundColor: char.color || '#f59e0b' }}
                      >
                        {char.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{char.name}</span>
                          <div className="ml-auto flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                              onClick={(e) => { e.stopPropagation(); onEditEntity('characters', char); }}
                            >
                              <Pencil className="w-3 h-3 text-muted-foreground" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                              onClick={(e) => handleDeleteCharacter(char.id, e)}
                            >
                              <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                            </Button>
                          </div>
                        </div>
                        {char.role && (
                          <Badge variant="outline" className="text-[10px] mt-1 px-1.5 py-0">
                            {roleLabels[char.role] || char.role}
                          </Badge>
                        )}
                        {char.motivation && (
                          <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">
                            <span className="font-medium">Мотивация:</span> {char.motivation}
                          </p>
                        )}
                        {char.traits && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                            {char.traits}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : sidebarView === 'locations' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Локации ({locations.length})
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onAddEntity('locations')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              {locations.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Локации появятся после AI-анализа
                </p>
              ) : (
                locations.map((loc) => (
                  <div
                    key={loc.id}
                    className="group flex items-center gap-2 p-2.5 rounded-lg border border-border hover:border-amber-500/30 transition-colors"
                  >
                    <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{loc.name}</p>
                      {loc.description && (
                        <p className="text-xs text-muted-foreground line-clamp-1">{loc.description}</p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                      onClick={(e) => { e.stopPropagation(); onEditEntity('locations', loc); }}
                    >
                      <Pencil className="w-3 h-3 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                      onClick={(e) => handleDeleteLocation(loc.id, e)}
                    >
                      <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          ) : sidebarView === 'plotlines' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Сюжетные линии ({plotLines.length})
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onAddEntity('plotlines')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              {plotLines.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Сюжетные линии появятся после AI-анализа
                </p>
              ) : (
                plotLines.map((pl) => (
                  <div
                    key={pl.id}
                    className="group p-3 rounded-lg border border-border hover:border-amber-500/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: pl.color || '#10b981' }}
                      />
                      <span className="text-sm font-medium truncate flex-1">{pl.name}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                        onClick={(e) => { e.stopPropagation(); onEditEntity('plotlines', pl); }}
                      >
                        <Pencil className="w-3 h-3 text-muted-foreground" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                        onClick={(e) => handleDeletePlotLine(pl.id, e)}
                      >
                        <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                    {pl.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2 ml-[18px]">{pl.description}</p>
                    )}
                    <Badge
                      variant="outline"
                      className={`text-[10px] mt-1.5 ml-[18px] px-1.5 py-0 ${statusColors[pl.status] || ''}`}
                    >
                      {statusLabels[pl.status] || pl.status}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          ) : sidebarView === 'conflicts' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Конфликты ({conflicts.length})
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => onAddEntity('conflicts')}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              {conflicts.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Конфликты появятся после AI-анализа
                </p>
              ) : (
                conflicts.map((conf) => (
                  <div
                    key={conf.id}
                    className="group p-3 rounded-lg border border-border hover:border-amber-500/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Swords className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm line-clamp-3">{conf.description}</p>
                        <div className="flex gap-1.5 mt-1.5">
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {typeLabels[conf.type] || conf.type}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 ${statusColors[conf.status] || ''}`}
                          >
                            {statusLabels[conf.status] || conf.status}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                          onClick={(e) => { e.stopPropagation(); onEditEntity('conflicts', conf); }}
                        >
                          <Pencil className="w-3 h-3 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                          onClick={(e) => handleDeleteConflict(conf.id, e)}
                        >
                          <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : sidebarView === 'scenes' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Сцены ({scenes.length})
                </span>
              </div>
              {scenes.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  Сцены появятся после AI-анализа текста
                </p>
              ) : (
                scenes.map((scene) => {
                  const sceneChapterId = (scene as Scene & { chapter?: { id: string; title: string; order: number } }).chapter?.id || scene.chapterId;
                  const chapterTitle = (scene as Scene & { chapter?: { id: string; title: string; order: number } }).chapter?.title;
                  const isCurrentChapter = currentChapterId === sceneChapterId;

                  return (
                    <div
                      key={scene.id}
                      className={cn(
                        'p-3 rounded-lg border transition-colors cursor-default',
                        isCurrentChapter
                          ? 'border-sky-500/30 bg-sky-500/5'
                          : 'border-border hover:border-sky-500/20'
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <Clapperboard className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium line-clamp-1">{scene.title || 'Без названия'}</p>
                          {scene.summary && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                              {scene.summary}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {scene.participants && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-500/10 text-emerald-600">
                                {scene.participants}
                              </Badge>
                            )}
                            {scene.location && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-teal-500/10 text-teal-600">
                                {scene.location}
                              </Badge>
                            )}
                            {scene.conflict && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-red-500/10 text-red-600">
                                {scene.conflict}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {scene.whatChanged && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-amber-500/10 text-amber-600">
                                Изменение: {scene.whatChanged}
                              </Badge>
                            )}
                            {scene.sceneFunction && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-violet-500/10 text-violet-600">
                                {sceneFunctionLabels[scene.sceneFunction] || scene.sceneFunction}
                              </Badge>
                            )}
                          </div>
                          {chapterTitle && (
                            <p className={cn(
                              'text-[10px] mt-1.5',
                              isCurrentChapter ? 'text-sky-600 font-medium' : 'text-muted-foreground'
                            )}>
                              Глава: {chapterTitle}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : sidebarView === 'contradictions' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Противоречия ({contradictions.length})
                </span>
              </div>
              {/* Find Contradictions Button */}
              <Button
                onClick={handleFindContradictions}
                disabled={findingContradictions}
                className="w-full bg-amber-500 hover:bg-amber-600 text-white gap-2 mb-2"
                size="sm"
              >
                {findingContradictions ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                {findingContradictions ? 'Ищем противоречия...' : 'Найти противоречия'}
              </Button>
              {contradictions.length === 0 ? (
                <div className="text-center py-6">
                  <AlertTriangle className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-xs text-muted-foreground">
                    Противоречий не найдено
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Нажмите кнопку выше, чтобы AI проанализировал текст
                  </p>
                </div>
              ) : (
                contradictions.map((contra) => {
                  const chapterIdList = contra.chapterIds
                    ? contra.chapterIds.split(',').map(s => s.trim()).filter(Boolean)
                    : [];
                  const isCurrentChapter = currentChapterId && chapterIdList.includes(currentChapterId);
                  const matchingChapters = chapters.filter(ch => chapterIdList.includes(ch.id));

                  return (
                    <div
                      key={contra.id}
                      className={cn(
                        'group p-3 rounded-lg border transition-colors',
                        isCurrentChapter
                          ? 'border-orange-500/40 bg-orange-500/5'
                          : 'border-border hover:border-orange-500/25'
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className={cn(
                          'w-4 h-4 shrink-0 mt-0.5',
                          contra.severity === 'critical' ? 'text-red-500' :
                          contra.severity === 'warning' ? 'text-amber-500' : 'text-sky-500'
                        )} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm line-clamp-3">{contra.description}</p>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 ${contradictionTypeColors[contra.type] || ''}`}
                            >
                              {contradictionTypeLabels[contra.type] || contra.type}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 ${severityColors[contra.severity] || ''}`}
                            >
                              {severityLabels[contra.severity] || contra.severity}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-1.5">
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[10px] px-1.5 py-0 cursor-pointer hover:opacity-80 transition-opacity',
                                contradictionStatusColors[contra.status] || ''
                              )}
                              onClick={() => handleContradictionStatus(contra.id, contra.status)}
                            >
                              {contradictionStatusLabels[contra.status] || contra.status}
                            </Badge>
                            {matchingChapters.length > 0 && matchingChapters.map(ch => (
                              <Badge
                                key={ch.id}
                                variant="outline"
                                className={cn(
                                  'text-[10px] px-1.5 py-0',
                                  currentChapterId === ch.id
                                    ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                                    : 'bg-muted/50 text-muted-foreground'
                                )}
                              >
                                {ch.title}
                              </Badge>
                            ))}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 opacity-0 group-hover:opacity-100 shrink-0"
                          onClick={(e) => handleDeleteContradiction(contra.id, e)}
                        >
                          <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </div>
  );
}

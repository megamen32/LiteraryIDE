'use client';

import { useState, useCallback } from 'react';
import { useAppStore } from '@/lib/store';
import { aiApi } from '@/lib/api';
import type { EditorialMode, AnalysisResult } from '@/lib/types';
import {
  Sparkles,
  Swords,
  Theater,
  Scissors,
  Flame,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  MessageSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';

const editorialModes: Record<EditorialMode, {
  icon: typeof Sparkles;
  label: string;
  description: string;
  color: string;
  bgClass: string;
}> = {
  beauty: {
    icon: Sparkles,
    label: 'Красота',
    description: 'Находит сильные и красивые места',
    color: 'text-amber-600',
    bgClass: 'bg-amber-500/10',
  },
  conflict: {
    icon: Swords,
    label: 'Конфликт',
    description: 'Находит, где провисает драма',
    color: 'text-red-600',
    bgClass: 'bg-red-500/10',
  },
  motivation: {
    icon: Theater,
    label: 'Мотивация',
    description: 'Следит за достоверностью персонажей',
    color: 'text-violet-600',
    bgClass: 'bg-violet-500/10',
  },
  value: {
    icon: Scissors,
    label: 'Ценность',
    description: 'Находит бесполезные сцены',
    color: 'text-teal-600',
    bgClass: 'bg-teal-500/10',
  },
  devil_advocate: {
    icon: Flame,
    label: 'Адвокат дьявола',
    description: 'Спорит со всеми, собирает итог',
    color: 'text-orange-600',
    bgClass: 'bg-orange-500/10',
  },
};

interface EditorialBoardProps {
  projectId: string;
  chapterId: string | null;
}

export function EditorialBoard({ projectId, chapterId }: EditorialBoardProps) {
  const {
    rightPanelOpen,
    setRightPanelOpen,
    activeEditorialMode,
    setActiveEditorialMode,
    isAnalyzing,
    setIsAnalyzing,
  } = useAppStore();

  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<AnalysisResult[]>([]);

  const runAnalysis = useCallback(async (mode: EditorialMode) => {
    if (!chapterId) {
      toast.error('Сначала выберите главу для анализа');
      return;
    }
    setIsAnalyzing(true);
    setActiveEditorialMode(mode);
    try {
      const result = await aiApi.analyze({
        projectId,
        chapterId,
        mode,
      });
      setAnalysis(result);
      setHistory((prev) => [result, ...prev.slice(0, 19)]);
    } catch (err) {
      console.error('Analysis failed:', err);
      const message = err instanceof Error ? err.message : 'Ошибка анализа';
      toast.error(message);
    } finally {
      setIsAnalyzing(false);
    }
  }, [chapterId, projectId, setActiveEditorialMode, setIsAnalyzing]);

  const runDevilAdvocate = useCallback(async () => {
    setIsAnalyzing(true);
    setActiveEditorialMode('devil_advocate');
    try {
      const result = await aiApi.analyze({
        projectId,
        chapterId: chapterId || undefined,
        mode: 'devil_advocate',
      });
      setAnalysis(result);
      setHistory((prev) => [result, ...prev.slice(0, 19)]);
    } catch (err) {
      console.error('Devil advocate failed:', err);
      const message = err instanceof Error ? err.message : 'Ошибка анализа';
      toast.error(message);
    } finally {
      setIsAnalyzing(false);
    }
  }, [chapterId, projectId, setActiveEditorialMode, setIsAnalyzing]);

  if (!rightPanelOpen) {
    return (
      <div className="w-12 border-l border-border bg-card flex flex-col items-center py-3 gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          onClick={() => setRightPanelOpen(true)}
        >
          <PanelRightOpen className="w-4 h-4" />
        </Button>
        {Object.entries(editorialModes).map(([key, config]) => {
          const Icon = config.icon;
          return (
            <Button
              key={key}
              variant="ghost"
              size="icon"
              className={cn('h-9 w-9', activeEditorialMode === key && config.bgClass)}
              onClick={() => {
                setActiveEditorialMode(key as EditorialMode);
                setRightPanelOpen(true);
              }}
              disabled={isAnalyzing}
            >
              <Icon className={cn('w-4 h-4', config.color)} />
            </Button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="w-80 lg:w-96 border-l border-border bg-card flex flex-col h-full shrink-0
      max-lg:absolute max-lg:right-0 max-lg:top-0 max-lg:bottom-0 max-lg:z-30 max-lg:shadow-2xl max-lg:border-l max-lg:border-border">
      {/* Backdrop for mobile overlay */}
      <div
        className="hidden max-lg:block fixed inset-0 bg-black/40 z-[-1]"
        onClick={() => setRightPanelOpen(false)}
      />
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-amber-600" />
          <h2 className="text-sm font-semibold">Редакционная коллегия</h2>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => setRightPanelOpen(false)}
        >
          <PanelRightClose className="w-4 h-4" />
        </Button>
      </div>

      {/* Mode Selection */}
      <div className="px-3 py-2 border-b border-border">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(editorialModes).map(([key, config]) => {
            const Icon = config.icon;
            const isActive = activeEditorialMode === key;
            return (
              <Button
                key={key}
                variant="outline"
                size="sm"
                className={cn(
                  'h-7 px-2.5 text-xs gap-1.5',
                  isActive && `${config.bgClass} border-current ${config.color}`
                )}
                onClick={() => setActiveEditorialMode(key as EditorialMode)}
                disabled={isAnalyzing}
              >
                <Icon className="w-3 h-3" />
                {config.label}
              </Button>
            );
          })}
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          {editorialModes[activeEditorialMode].description}
        </p>
      </div>

      {/* Analysis Content */}
      <ScrollArea className="flex-1">
        <div className="p-4">
          {!chapterId ? (
            <div className="text-center py-8">
              <MessageSquare className="w-8 h-8 mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">Выберите главу для анализа</p>
            </div>
          ) : (
            <>
              {/* Run Button */}
              <Button
                className={cn(
                  'w-full mb-4 gap-2',
                  activeEditorialMode === 'devil_advocate'
                    ? 'bg-orange-600 hover:bg-orange-700 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                )}
                onClick={() => {
                  if (activeEditorialMode === 'devil_advocate') {
                    runDevilAdvocate();
                  } else {
                    runAnalysis(activeEditorialMode);
                  }
                }}
                disabled={isAnalyzing}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Анализирую...
                  </>
                ) : (
                  <>
                    {(() => {
                      const Icon = editorialModes[activeEditorialMode].icon;
                      return <Icon className="w-4 h-4" />;
                    })()}
                    Запустить анализ
                  </>
                )}
              </Button>

              {/* Result */}
              {analysis && (
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <div className="flex items-center gap-2 mb-3">
                    <Badge variant="outline" className={cn('text-[10px] px-1.5', editorialModes[activeEditorialMode].color)}>
                      {editorialModes[activeEditorialMode].label}
                    </Badge>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(analysis.createdAt).toLocaleTimeString('ru-RU')}
                    </span>
                  </div>
                  <div className="text-sm leading-relaxed">
                    <ReactMarkdown>{analysis.content}</ReactMarkdown>
                  </div>
                </div>
              )}

              {!analysis && !isAnalyzing && (
                <div className="text-center py-4">
                  <p className="text-sm text-muted-foreground">
                    Нажмите «Запустить анализ», чтобы получить отзыв редактора
                  </p>
                </div>
              )}

              {/* History */}
              {history.length > 1 && (
                <div className="mt-6 pt-4 border-t border-border">
                  <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
                    Предыдущие анализы
                  </h3>
                  <div className="space-y-2">
                    {history.slice(1).map((item) => {
                      const modeConfig = editorialModes[item.mode as EditorialMode];
                      return (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-lg border border-border hover:border-amber-500/30 cursor-pointer transition-colors"
                          onClick={() => setAnalysis(item)}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            {modeConfig && (
                              <Badge variant="outline" className={cn('text-[10px] px-1.5', modeConfig.color)}>
                                {modeConfig.label}
                              </Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground">
                              {new Date(item.createdAt).toLocaleTimeString('ru-RU')}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {item.content.slice(0, 100)}...
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

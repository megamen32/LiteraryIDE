'use client';

import { useState, useCallback, useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { aiApi, editorialModesApi } from '@/lib/api';
import type { EditorialModeConfig } from '@/lib/types';
import {
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  MessageSquare,
  Plus,
  Pencil,
  Trash2,
  Settings2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import * as LucideIcons from 'lucide-react';

// Icon picker options
const ICON_OPTIONS = [
  'Sparkles', 'Swords', 'Theater', 'Scissors', 'Flame',
  'Eye', 'Heart', 'Brain', 'Shield', 'Zap',
  'BookOpen', 'Pen', 'Target', 'Compass', 'Search',
  'MessageCircle', 'Feather', 'Star', 'Lightbulb', 'Crosshair',
];

const COLOR_OPTIONS = [
  { label: 'Янтарный', color: 'text-amber-600', bg: 'bg-amber-500/10' },
  { label: 'Красный', color: 'text-red-600', bg: 'bg-red-500/10' },
  { label: 'Фиолетовый', color: 'text-violet-600', bg: 'bg-violet-500/10' },
  { label: 'Бирюзовый', color: 'text-teal-600', bg: 'bg-teal-500/10' },
  { label: 'Оранжевый', color: 'text-orange-600', bg: 'bg-orange-500/10' },
  { label: 'Розовый', color: 'text-pink-600', bg: 'bg-pink-500/10' },
  { label: 'Синий', color: 'text-blue-600', bg: 'bg-blue-500/10' },
  { label: 'Зелёный', color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
];

function DynamicIcon({ name, className }: { name: string; className?: string }) {
  const IconComponent = (LucideIcons as Record<string, React.ComponentType<{ className?: string }>>)[name] || LucideIcons.Sparkles;
  return <IconComponent className={className} />;
}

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

  const [modes, setModes] = useState<EditorialModeConfig[]>([]);
  const [modesLoading, setModesLoading] = useState(true);
  const [analysis, setAnalysis] = useState<{ content: string; createdAt: string; mode: string } | null>(null);
  const [history, setHistory] = useState<Array<{ content: string; createdAt: string; mode: string }>>([]);

  // Edit/Create dialog state
  const [editingMode, setEditingMode] = useState<EditorialModeConfig | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    icon: 'Sparkles',
    description: '',
    systemPrompt: '',
    color: 'text-amber-600',
    bgClass: 'bg-amber-500/10',
  });
  const [saving, setSaving] = useState(false);

  // Load editorial modes from DB
  const loadModes = useCallback(async () => {
    setModesLoading(true);
    try {
      const data = await editorialModesApi.list(projectId);
      setModes(data);
      // Set active mode to first if not set
      if (data.length > 0 && !activeEditorialMode) {
        setActiveEditorialMode(data[0].id);
      } else if (activeEditorialMode && !data.find((m) => m.id === activeEditorialMode)) {
        setActiveEditorialMode(data[0]?.id || '');
      }
    } catch (err) {
      console.error('Failed to load editorial modes:', err);
    } finally {
      setModesLoading(false);
    }
  }, [projectId, activeEditorialMode, setActiveEditorialMode]);

  useEffect(() => {
    loadModes();
  }, [loadModes]);

  const activeMode = modes.find((m) => m.id === activeEditorialMode) || modes[0];

  const runAnalysis = useCallback(async (mode: EditorialModeConfig) => {
    if (!chapterId) {
      toast.error('Сначала выберите главу для анализа');
      return;
    }
    setIsAnalyzing(true);
    setActiveEditorialMode(mode.id);
    try {
      const result = await aiApi.analyze({
        projectId,
        chapterId,
        mode: mode.id,
        systemPrompt: mode.systemPrompt,
      });
      setAnalysis({ content: result.content, createdAt: result.createdAt, mode: mode.id });
      setHistory((prev) => [{ content: result.content, createdAt: result.createdAt, mode: mode.id }, ...prev.slice(0, 19)]);
    } catch (err) {
      console.error('Analysis failed:', err);
      const message = err instanceof Error ? err.message : 'Ошибка анализа';
      toast.error(message);
    } finally {
      setIsAnalyzing(false);
    }
  }, [chapterId, projectId, setActiveEditorialMode, setIsAnalyzing]);

  const handleCreateMode = async () => {
    if (!editForm.name.trim() || !editForm.systemPrompt.trim()) {
      toast.error('Название и системный промт обязательны');
      return;
    }
    setSaving(true);
    try {
      await editorialModesApi.create(projectId, {
        name: editForm.name.trim(),
        icon: editForm.icon,
        description: editForm.description.trim(),
        systemPrompt: editForm.systemPrompt.trim(),
        color: editForm.color,
        bgClass: editForm.bgClass,
      });
      toast.success(`Режим "${editForm.name}" создан`);
      setShowCreateDialog(false);
      resetEditForm();
      loadModes();
    } catch (err) {
      console.error('Failed to create mode:', err);
      toast.error('Ошибка создания режима');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateMode = async () => {
    if (!editingMode || !editForm.name.trim() || !editForm.systemPrompt.trim()) return;
    setSaving(true);
    try {
      await editorialModesApi.update(editingMode.id, {
        name: editForm.name.trim(),
        icon: editForm.icon,
        description: editForm.description.trim(),
        systemPrompt: editForm.systemPrompt.trim(),
        color: editForm.color,
        bgClass: editForm.bgClass,
      });
      toast.success(`Режим "${editForm.name}" обновлён`);
      setEditingMode(null);
      resetEditForm();
      loadModes();
    } catch (err) {
      console.error('Failed to update mode:', err);
      toast.error('Ошибка обновления режима');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMode = async (mode: EditorialModeConfig) => {
    if (mode.isBuiltIn) {
      toast.error('Нельзя удалить встроенный режим');
      return;
    }
    try {
      await editorialModesApi.delete(mode.id);
      toast.success(`Режим "${mode.name}" удалён`);
      loadModes();
    } catch (err) {
      console.error('Failed to delete mode:', err);
      toast.error('Ошибка удаления режима');
    }
  };

  const resetEditForm = () => {
    setEditForm({
      name: '',
      icon: 'Sparkles',
      description: '',
      systemPrompt: '',
      color: 'text-amber-600',
      bgClass: 'bg-amber-500/10',
    });
  };

  const openEditDialog = (mode: EditorialModeConfig) => {
    setEditingMode(mode);
    setEditForm({
      name: mode.name,
      icon: mode.icon,
      description: mode.description,
      systemPrompt: mode.systemPrompt,
      color: mode.color,
      bgClass: mode.bgClass,
    });
  };

  const openCreateDialog = () => {
    resetEditForm();
    setShowCreateDialog(true);
  };

  if (!rightPanelOpen) {
    return (
      <div className="w-12 border-l border-border bg-card flex flex-col items-center py-3 gap-1 shrink-0">
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          onClick={() => setRightPanelOpen(true)}
        >
          <PanelRightOpen className="w-4 h-4" />
        </Button>
        {modes.map((mode) => (
          <Button
            key={mode.id}
            variant="ghost"
            size="icon"
            className={cn('h-9 w-9', activeEditorialMode === mode.id && mode.bgClass)}
            onClick={() => {
              setActiveEditorialMode(mode.id);
              setRightPanelOpen(true);
            }}
            disabled={isAnalyzing}
            title={mode.name}
          >
            <DynamicIcon name={mode.icon} className={cn('w-4 h-4', mode.color)} />
          </Button>
        ))}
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
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={openCreateDialog}
            title="Создать режим"
          >
            <Plus className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setRightPanelOpen(false)}
          >
            <PanelRightClose className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Mode Selection */}
      <div className="px-3 py-2 border-b border-border">
        <div className="flex flex-wrap gap-1.5">
          {modes.map((mode) => {
            const isActive = activeEditorialMode === mode.id;
            return (
              <div key={mode.id} className="group relative">
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    'h-7 px-2.5 text-xs gap-1.5 pr-7',
                    isActive && `${mode.bgClass} border-current ${mode.color}`
                  )}
                  onClick={() => setActiveEditorialMode(mode.id)}
                  disabled={isAnalyzing}
                >
                  <DynamicIcon name={mode.icon} className="w-3 h-3" />
                  {mode.name}
                </Button>
                {/* Edit/Delete buttons on hover */}
                <div className="absolute -right-0.5 -top-0.5 flex gap-0 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                  <button
                    className="h-4 w-4 rounded-full bg-muted flex items-center justify-center hover:bg-amber-500/20"
                    onClick={(e) => { e.stopPropagation(); openEditDialog(mode); }}
                    title="Редактировать"
                  >
                    <Pencil className="w-2 h-2" />
                  </button>
                  {!mode.isBuiltIn && (
                    <button
                      className="h-4 w-4 rounded-full bg-muted flex items-center justify-center hover:bg-red-500/20"
                      onClick={(e) => { e.stopPropagation(); handleDeleteMode(mode); }}
                      title="Удалить"
                    >
                      <Trash2 className="w-2 h-2" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {activeMode && (
          <p className="text-[11px] text-muted-foreground mt-2 flex items-center gap-1">
            <DynamicIcon name={activeMode.icon} className={cn('w-3 h-3', activeMode.color)} />
            {activeMode.description}
          </p>
        )}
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
                  activeMode
                    ? `${activeMode.bgClass} ${activeMode.color} border-current hover:opacity-80`
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                )}
                variant="outline"
                onClick={() => activeMode && runAnalysis(activeMode)}
                disabled={isAnalyzing || !activeMode}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Анализирую...
                  </>
                ) : (
                  <>
                    {activeMode && <DynamicIcon name={activeMode.icon} className="w-4 h-4" />}
                    Запустить анализ
                  </>
                )}
              </Button>

              {/* Result */}
              {analysis && activeMode && (
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <div className="flex items-center gap-2 mb-3">
                    <Badge variant="outline" className={cn('text-[10px] px-1.5', activeMode.color)}>
                      {activeMode.name}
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
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {history.slice(1).map((item, i) => {
                      const modeConfig = modes.find((m) => m.id === item.mode);
                      return (
                        <div
                          key={i}
                          className="p-2.5 rounded-lg border border-border hover:border-amber-500/30 cursor-pointer transition-colors"
                          onClick={() => setAnalysis(item)}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            {modeConfig && (
                              <Badge variant="outline" className={cn('text-[10px] px-1.5', modeConfig.color)}>
                                {modeConfig.name}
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

      {/* Create Mode Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={(open) => { if (!open) setShowCreateDialog(false); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-amber-600" />
              Новый редактор
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <ModeForm editForm={editForm} setEditForm={setEditForm} />
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setShowCreateDialog(false); resetEditForm(); }}
              >
                Отмена
              </Button>
              <Button
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                onClick={handleCreateMode}
                disabled={saving || !editForm.name.trim() || !editForm.systemPrompt.trim()}
              >
                {saving ? 'Создание...' : 'Создать'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Mode Dialog */}
      <Dialog open={!!editingMode} onOpenChange={(open) => { if (!open) setEditingMode(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-amber-600" />
              Редактировать: {editingMode?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            {editingMode?.isBuiltIn && (
              <p className="text-xs text-amber-600 bg-amber-500/10 p-2 rounded">
                Встроенный режим — можно изменить промт и описание, но нельзя удалить
              </p>
            )}
            <ModeForm editForm={editForm} setEditForm={setEditForm} />
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setEditingMode(null); resetEditForm(); }}
              >
                Отмена
              </Button>
              <Button
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                onClick={handleUpdateMode}
                disabled={saving || !editForm.name.trim() || !editForm.systemPrompt.trim()}
              >
                {saving ? 'Сохранение...' : 'Сохранить'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Shared form for creating/editing editorial modes */
function ModeForm({
  editForm,
  setEditForm,
}: {
  editForm: { name: string; icon: string; description: string; systemPrompt: string; color: string; bgClass: string };
  setEditForm: React.Dispatch<React.SetStateAction<typeof editForm>>;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Название</Label>
          <Input
            placeholder="Название режима"
            value={editForm.name}
            onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>
        <div>
          <Label>Иконка</Label>
          <Select value={editForm.icon} onValueChange={(v) => setEditForm((f) => ({ ...f, icon: v }))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ICON_OPTIONS.map((icon) => (
                <SelectItem key={icon} value={icon}>
                  <span className="flex items-center gap-2">
                    <DynamicIcon name={icon} className="w-3.5 h-3.5" />
                    {icon}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label>Описание</Label>
        <Input
          placeholder="Краткое описание роли редактора"
          value={editForm.description}
          onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
        />
      </div>

      <div>
        <Label>Цвет</Label>
        <div className="flex flex-wrap gap-1.5">
          {COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.color}
              className={cn(
                'px-2.5 py-1 rounded text-xs border transition-colors',
                editForm.color === opt.color
                  ? `${opt.bg} ${opt.color} border-current`
                  : 'border-border hover:border-amber-500/30'
              )}
              onClick={() => setEditForm((f) => ({ ...f, color: opt.color, bgClass: opt.bg }))}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Системный промт</Label>
        <Textarea
          placeholder="Ты — редактор, который..."
          value={editForm.systemPrompt}
          onChange={(e) => setEditForm((f) => ({ ...f, systemPrompt: e.target.value }))}
          rows={8}
          className="text-sm"
        />
        <p className="text-[10px] text-muted-foreground mt-1">
          Этот промт определяет поведение AI-редактора. Чем точнее описана роль, тем качественнее анализ.
        </p>
      </div>
    </>
  );
}

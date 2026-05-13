'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { aiApi, editorialModesApi, critiquesApi, councilAgentsApi } from '@/lib/api';
import type { EditorialModeConfig, CouncilResult, Critique, CouncilAgent } from '@/lib/types';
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
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Flame,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  DialogDescription,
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
  { label: 'Небесный', color: 'text-sky-600', bg: 'bg-sky-500/10' },
];

const MODEL_OPTIONS = [
  { value: 'default', label: 'По умолчанию' },
  { value: 'creative', label: 'Креативный' },
  { value: 'precise', label: 'Точный' },
  { value: 'fast', label: 'Быстрый' },
];

const COUNCIL_STAGES = [
  { label: 'Агенты анализируют...', progress: 33 },
  { label: 'Агенты спорят...', progress: 66 },
  { label: 'Арбитр выносит решение...', progress: 95 },
];

function DynamicIcon({ name, className }: { name: string; className?: string }) {
  const IconComponent = (LucideIcons as Record<string, React.ComponentType<{ className?: string }>>)[name] || LucideIcons.Sparkles;
  return <IconComponent className={className} />;
}

// Severity badge config
const SEVERITY_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  critical: { label: 'Критично', color: 'text-red-700 dark:text-red-400', bg: 'bg-red-500/15 border-red-500/30' },
  warning: { label: 'Внимание', color: 'text-amber-700 dark:text-amber-400', bg: 'bg-amber-500/15 border-amber-500/30' },
  suggestion: { label: 'Совет', color: 'text-sky-700 dark:text-sky-400', bg: 'bg-sky-500/15 border-sky-500/30' },
};

// Category label map
const CATEGORY_LABELS: Record<string, string> = {
  beauty: 'Красота',
  conflict: 'Конфликт',
  motivation: 'Мотивация',
  value: 'Ценность',
  consistency: 'Согласованность',
  other: 'Другое',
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

  const [modes, setModes] = useState<EditorialModeConfig[]>([]);
  const [modesLoading, setModesLoading] = useState(true);
  const [analysis, setAnalysis] = useState<{ content: string; createdAt: string; mode: string } | null>(null);
  const [history, setHistory] = useState<Array<{ content: string; createdAt: string; mode: string }>>([]);

  // Edit/Create dialog state for editorial modes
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

  // Council agent state (loaded from DB)
  const [agents, setAgents] = useState<CouncilAgent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);

  // Council state
  const [showCouncilDialog, setShowCouncilDialog] = useState(false);
  const [councilAgentIds, setCouncilAgentIds] = useState<string[]>([]);
  const [councilRounds, setCouncilRounds] = useState(2);
  const [councilRunning, setCouncilRunning] = useState(false);
  const [councilStage, setCouncilStage] = useState(0);
  const [councilResult, setCouncilResult] = useState<CouncilResult | null>(null);
  const [councilCritiques, setCouncilCritiques] = useState<Critique[]>([]);
  const [councilTab, setCouncilTab] = useState('debate');
  const stageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Agent edit/create dialog state
  const [showAgentDialog, setShowAgentDialog] = useState(false);
  const [editingAgent, setEditingAgent] = useState<CouncilAgent | null>(null);
  const [agentForm, setAgentForm] = useState({
    name: '',
    icon: 'Sparkles',
    systemPrompt: '',
    color: 'text-amber-600',
    bgClass: 'bg-amber-500/10',
    model: 'default',
  });
  const [agentSaving, setAgentSaving] = useState(false);

  // Load editorial modes from DB
  const loadModes = useCallback(async () => {
    setModesLoading(true);
    try {
      const data = await editorialModesApi.list(projectId);
      setModes(data);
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

  // Load council agents from DB
  const loadAgents = useCallback(async () => {
    setAgentsLoading(true);
    try {
      const data = await councilAgentsApi.list(projectId);
      setAgents(data);
      // Set default selected agents (first 3) if none selected yet
      if (councilAgentIds.length === 0 && data.length > 0) {
        setCouncilAgentIds(data.slice(0, 3).map((a) => a.id));
      }
    } catch (err) {
      console.error('Failed to load council agents:', err);
    } finally {
      setAgentsLoading(false);
    }
  }, [projectId, councilAgentIds.length]);

  useEffect(() => {
    loadModes();
  }, [loadModes]);

  useEffect(() => {
    loadAgents();
  }, [projectId]);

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

  // Council launch — now passes agent IDs to the backend
  const launchCouncil = useCallback(async () => {
    if (!chapterId) {
      toast.error('Сначала выберите главу для анализа');
      return;
    }
    if (councilAgentIds.length < 2) {
      toast.error('Выберите минимум 2 агента для совета');
      return;
    }
    setShowCouncilDialog(false);
    setCouncilRunning(true);
    setCouncilResult(null);
    setCouncilCritiques([]);
    setCouncilStage(0);
    setCouncilTab('debate');
    setIsAnalyzing(true);

    const advanceStage = (stage: number) => {
      if (stage < COUNCIL_STAGES.length - 1) {
        stageTimerRef.current = setTimeout(() => {
          setCouncilStage(stage + 1);
          advanceStage(stage + 1);
        }, 5000 + Math.random() * 4000);
      }
    };
    advanceStage(0);

    try {
      const result = await aiApi.councilAnalysis({
        projectId,
        chapterId,
        agents: councilAgentIds,
        rounds: councilRounds,
      });
      setCouncilResult(result);
      setCouncilStage(2);

      try {
        const dbCritiques = await critiquesApi.list(projectId, chapterId);
        setCouncilCritiques(dbCritiques);
      } catch {
        // Critiques may not load, that's ok
      }

      toast.success('Совет завершён! Решение готово.');
    } catch (err) {
      console.error('Council failed:', err);
      const message = err instanceof Error ? err.message : 'Ошибка совета';
      toast.error(message);
    } finally {
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
      setCouncilRunning(false);
      setIsAnalyzing(false);
    }
  }, [chapterId, projectId, councilAgentIds, councilRounds, setIsAnalyzing]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    };
  }, []);

  // Toggle agent selection
  const toggleAgent = (agentId: string) => {
    setCouncilAgentIds((prev) =>
      prev.includes(agentId) ? prev.filter((a) => a !== agentId) : [...prev, agentId]
    );
  };

  // Handle critique decision
  const handleCritiqueDecision = async (critiqueId: string, decision: 'accepted' | 'rejected' | 'postponed') => {
    try {
      await critiquesApi.update(critiqueId, { authorDecision: decision });
      setCouncilCritiques((prev) =>
        prev.map((c) => (c.id === critiqueId ? { ...c, authorDecision: decision } : c))
      );
      const labels: Record<string, string> = { accepted: 'принято', rejected: 'отклонено', postponed: 'отложено' };
      toast.success(`Замечание ${labels[decision]}`);
    } catch (err) {
      console.error('Failed to update critique:', err);
      toast.error('Не удалось обновить замечание');
    }
  };

  // ---------- Editorial mode CRUD ----------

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

  // ---------- Council agent CRUD ----------

  const handleCreateAgent = async () => {
    if (!agentForm.name.trim() || !agentForm.systemPrompt.trim()) {
      toast.error('Название и системный промт обязательны');
      return;
    }
    setAgentSaving(true);
    try {
      await councilAgentsApi.create(projectId, {
        name: agentForm.name.trim(),
        icon: agentForm.icon,
        systemPrompt: agentForm.systemPrompt.trim(),
        color: agentForm.color,
        bgClass: agentForm.bgClass,
        model: agentForm.model,
      });
      toast.success(`Агент "${agentForm.name}" создан`);
      setShowAgentDialog(false);
      resetAgentForm();
      loadAgents();
    } catch (err) {
      console.error('Failed to create agent:', err);
      toast.error('Ошибка создания агента');
    } finally {
      setAgentSaving(false);
    }
  };

  const handleUpdateAgent = async () => {
    if (!editingAgent || !agentForm.name.trim() || !agentForm.systemPrompt.trim()) return;
    setAgentSaving(true);
    try {
      await councilAgentsApi.update(editingAgent.id, {
        name: agentForm.name.trim(),
        icon: agentForm.icon,
        systemPrompt: agentForm.systemPrompt.trim(),
        color: agentForm.color,
        bgClass: agentForm.bgClass,
        model: agentForm.model,
      });
      toast.success(`Агент "${agentForm.name}" обновлён`);
      setEditingAgent(null);
      resetAgentForm();
      setShowAgentDialog(false);
      loadAgents();
    } catch (err) {
      console.error('Failed to update agent:', err);
      toast.error('Ошибка обновления агента');
    } finally {
      setAgentSaving(false);
    }
  };

  const handleDeleteAgent = async (agent: CouncilAgent) => {
    if (agent.isBuiltIn) {
      toast.error('Нельзя удалить встроенного агента');
      return;
    }
    try {
      await councilAgentsApi.delete(agent.id);
      toast.success(`Агент "${agent.name}" удалён`);
      // Remove from selection if selected
      setCouncilAgentIds((prev) => prev.filter((id) => id !== agent.id));
      loadAgents();
    } catch (err) {
      console.error('Failed to delete agent:', err);
      toast.error('Ошибка удаления агента');
    }
  };

  const resetAgentForm = () => {
    setAgentForm({
      name: '',
      icon: 'Sparkles',
      systemPrompt: '',
      color: 'text-amber-600',
      bgClass: 'bg-amber-500/10',
      model: 'default',
    });
  };

  const openEditAgentDialog = (agent: CouncilAgent) => {
    setEditingAgent(agent);
    setAgentForm({
      name: agent.name,
      icon: agent.icon,
      systemPrompt: agent.systemPrompt,
      color: agent.color,
      bgClass: agent.bgClass,
      model: agent.model,
    });
    setShowAgentDialog(true);
  };

  const openCreateAgentDialog = () => {
    setEditingAgent(null);
    resetAgentForm();
    setShowAgentDialog(true);
  };

  // Clear council results when chapter changes
  useEffect(() => {
    setCouncilResult(null);
    setCouncilCritiques([]);
    setCouncilRunning(false);
  }, [chapterId]);

  // Helper: find agent config for a debate role
  const findAgentForRole = (role: string): CouncilAgent | undefined => {
    // First try by ID
    let found = agents.find((a) => a.id === role);
    if (found) return found;
    // Then try by name
    found = agents.find((a) => a.name === role);
    return found;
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
        {/* Council icon in collapsed sidebar */}
        <Button
          variant="ghost"
          size="icon"
          className={cn('h-9 w-9', councilResult && 'bg-violet-500/10')}
          onClick={() => {
            setRightPanelOpen(true);
          }}
          disabled={isAnalyzing && !councilRunning}
          title="Совет"
        >
          <Users className={cn('w-4 h-4', councilResult ? 'text-violet-600' : 'text-muted-foreground')} />
        </Button>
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

      {/* Council Launch Button */}
      <div className="px-3 py-2 border-b border-border bg-gradient-to-r from-violet-500/5 to-amber-500/5">
        <Button
          className="w-full gap-2 bg-gradient-to-r from-violet-600 to-amber-600 hover:from-violet-700 hover:to-amber-700 text-white border-0 shadow-md"
          onClick={() => setShowCouncilDialog(true)}
          disabled={isAnalyzing}
        >
          <Users className="w-4 h-4" />
          Запустить совет
        </Button>
        <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
          Мультиагентный анализ с дебатами и арбитражем
        </p>
      </div>

      {/* Analysis Content */}
      <ScrollArea className="flex-1">
        <div className="p-4">
          {/* Council Running Progress */}
          {councilRunning && (
            <div className="mb-4 p-4 rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-500/5 to-amber-500/5">
              <div className="flex items-center gap-2 mb-3">
                <div className="relative">
                  <Flame className="w-5 h-5 text-violet-600 animate-pulse" />
                </div>
                <h3 className="text-sm font-semibold text-violet-700 dark:text-violet-400">
                  Совет работает
                </h3>
              </div>
              <Progress value={COUNCIL_STAGES[councilStage].progress} className="h-2 mb-2" />
              <div className="space-y-1.5">
                {COUNCIL_STAGES.map((stage, i) => (
                  <div
                    key={i}
                    className={cn(
                      'flex items-center gap-2 text-xs transition-all duration-500',
                      i < councilStage && 'text-muted-foreground',
                      i === councilStage && 'text-violet-700 dark:text-violet-400 font-medium',
                      i > councilStage && 'text-muted-foreground/50'
                    )}
                  >
                    {i < councilStage ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : i === councilStage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                    {stage.label}
                  </div>
                ))}
              </div>
              {/* Agent avatars */}
              <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-violet-500/20">
                {councilAgentIds.map((agentId) => {
                  const agent = agents.find((a) => a.id === agentId);
                  if (!agent) return null;
                  return (
                    <div key={agentId} className={cn('p-1 rounded-md', agent.bgClass)} title={agent.name}>
                      <DynamicIcon name={agent.icon} className={cn('w-3.5 h-3.5', agent.color)} />
                    </div>
                  );
                })}
                <span className="text-[10px] text-muted-foreground ml-1">
                  {councilRounds} {councilRounds === 1 ? 'раунд' : 'раунда'}
                </span>
              </div>
            </div>
          )}

          {/* Council Results */}
          {councilResult && !councilRunning && (
            <div className="mb-4">
              <Tabs value={councilTab} onValueChange={setCouncilTab}>
                <TabsList className="w-full">
                  <TabsTrigger value="debate" className="flex-1 text-xs">
                    <Flame className="w-3 h-3" />
                    Спор
                  </TabsTrigger>
                  <TabsTrigger value="arbiter" className="flex-1 text-xs">
                    <MessageSquare className="w-3 h-3" />
                    Решение
                  </TabsTrigger>
                  <TabsTrigger value="critiques" className="flex-1 text-xs">
                    <CheckCircle2 className="w-3 h-3" />
                    Замечания
                    {councilCritiques.length > 0 && (
                      <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                        {councilCritiques.length}
                      </Badge>
                    )}
                  </TabsTrigger>
                </TabsList>

                {/* Tab 1: Debate */}
                <TabsContent value="debate" className="mt-3">
                  <div className="space-y-3">
                    {councilResult.debate.map((entry, i) => {
                      const agentConfig = findAgentForRole(entry.role);
                      return (
                        <Card key={i} className={cn('border-l-4 py-0', agentConfig?.color?.replace('text-', 'border-') || 'border-l-amber-500')}>
                          <CardHeader className="py-3 px-3">
                            <CardTitle className="flex items-center gap-2 text-sm">
                              <div className={cn('p-1 rounded-md', agentConfig?.bgClass || 'bg-amber-500/10')}>
                                <DynamicIcon name={agentConfig?.icon || 'Sparkles'} className={cn('w-4 h-4', agentConfig?.color || 'text-amber-600')} />
                              </div>
                              <span className={agentConfig?.color}>{agentConfig?.name || entry.role}</span>
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="px-3 pb-3 pt-0">
                            <div className="text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none">
                              <ReactMarkdown>{entry.stance}</ReactMarkdown>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </TabsContent>

                {/* Tab 2: Arbiter Decision */}
                <TabsContent value="arbiter" className="mt-3">
                  <Card className="border-amber-500/30 py-0">
                    <CardHeader className="py-3 px-3 bg-gradient-to-r from-amber-500/5 to-violet-500/5">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <Flame className="w-4 h-4 text-amber-600" />
                        <span className="text-amber-700 dark:text-amber-400">Решение арбитра</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="px-3 pb-3 pt-3">
                      <div className="text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none">
                        <ReactMarkdown>{councilResult.arbiterDecision}</ReactMarkdown>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* Tab 3: Critiques */}
                <TabsContent value="critiques" className="mt-3">
                  {councilCritiques.length === 0 ? (
                    <div className="text-center py-6">
                      <MessageSquare className="w-8 h-8 mx-auto mb-2 text-muted-foreground/30" />
                      <p className="text-sm text-muted-foreground">Замечаний пока нет</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {councilCritiques.map((critique) => {
                        const severity = SEVERITY_CONFIG[critique.severity] || SEVERITY_CONFIG.suggestion;
                        const categoryLabel = CATEGORY_LABELS[critique.category] || critique.category;
                        const isDecided = critique.authorDecision !== 'open';

                        return (
                          <Card key={critique.id} className={cn('py-0', isDecided && 'opacity-60')}>
                            <CardHeader className="py-2.5 px-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Badge variant="outline" className={cn('text-[10px] px-1.5 border', severity.bg, severity.color)}>
                                  {severity.label}
                                </Badge>
                                <Badge variant="outline" className="text-[10px] px-1.5">
                                  {categoryLabel}
                                </Badge>
                                {isDecided && (
                                  <Badge variant="secondary" className={cn(
                                    'text-[10px] px-1.5',
                                    critique.authorDecision === 'accepted' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                                    critique.authorDecision === 'rejected' && 'bg-red-500/15 text-red-700 dark:text-red-400',
                                    critique.authorDecision === 'postponed' && 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
                                  )}>
                                    {critique.authorDecision === 'accepted' && '✅ Принято'}
                                    {critique.authorDecision === 'rejected' && '❌ Отклонено'}
                                    {critique.authorDecision === 'postponed' && '⏳ Отложено'}
                                  </Badge>
                                )}
                              </div>
                            </CardHeader>
                            <CardContent className="px-3 pb-3 pt-0">
                              <p className="text-sm leading-relaxed mb-3">{critique.content}</p>
                              {!isDecided && (
                                <div className="flex gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1 border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
                                    onClick={() => handleCritiqueDecision(critique.id, 'accepted')}
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    Принять
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1 border-red-500/30 text-red-600 hover:bg-red-500/10"
                                    onClick={() => handleCritiqueDecision(critique.id, 'rejected')}
                                  >
                                    <XCircle className="w-3 h-3" />
                                    Отклонить
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-[11px] gap-1 border-amber-500/30 text-amber-600 hover:bg-amber-500/10"
                                    onClick={() => handleCritiqueDecision(critique.id, 'postponed')}
                                  >
                                    <Clock className="w-3 h-3" />
                                    Отложить
                                  </Button>
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          )}

          {/* Regular Analysis Section (hidden when council is running or showing results) */}
          {!councilRunning && !councilResult && (
            <>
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
            </>
          )}

          {/* Dismiss council results button */}
          {councilResult && !councilRunning && (
            <div className="mt-4 pt-3 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => {
                  setCouncilResult(null);
                  setCouncilCritiques([]);
                }}
              >
                <X className="w-3 h-3 mr-1.5" />
                Закрыть результаты совета
              </Button>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Council Configuration Dialog */}
      <Dialog open={showCouncilDialog} onOpenChange={(open) => { if (!open) setShowCouncilDialog(false); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-violet-600" />
              Настроить совет
            </DialogTitle>
            <DialogDescription>
              Выберите агентов и количество раундов дебатов для мультиагентного анализа
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 mt-4">
            {/* Agent Selection */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <Label className="text-sm font-medium">Участники совета</Label>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={openCreateAgentDialog}
                >
                  <Plus className="w-3 h-3" />
                  Новый агент
                </Button>
              </div>
              {agentsLoading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div className="space-y-2">
                  {agents.map((agent) => {
                    const isSelected = councilAgentIds.includes(agent.id);
                    return (
                      <div
                        key={agent.id}
                        className={cn(
                          'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all group',
                          isSelected
                            ? cn(agent.bgClass, 'border-current', agent.color.replace('text-', 'border-'))
                            : 'border-border hover:border-violet-500/30'
                        )}
                        onClick={() => toggleAgent(agent.id)}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleAgent(agent.id)}
                        />
                        <div className={cn('p-1.5 rounded-md', agent.bgClass)}>
                          <DynamicIcon name={agent.icon} className={cn('w-4 h-4', agent.color)} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={cn('text-sm font-medium truncate', isSelected ? agent.color : '')}>{agent.name}</p>
                          {agent.model !== 'default' && (
                            <p className="text-[10px] text-muted-foreground">
                              Модель: {MODEL_OPTIONS.find((m) => m.value === agent.model)?.label || agent.model}
                            </p>
                          )}
                        </div>
                        {/* Edit/Delete buttons on hover */}
                        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <button
                            className="h-5 w-5 rounded-full bg-muted/80 flex items-center justify-center hover:bg-amber-500/20"
                            onClick={(e) => { e.stopPropagation(); openEditAgentDialog(agent); }}
                            title="Редактировать"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                          {!agent.isBuiltIn && (
                            <button
                              className="h-5 w-5 rounded-full bg-muted/80 flex items-center justify-center hover:bg-red-500/20"
                              onClick={(e) => { e.stopPropagation(); handleDeleteAgent(agent); }}
                              title="Удалить"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {councilAgentIds.length < 2 && (
                <p className="text-xs text-amber-600 mt-2">Выберите минимум 2 агента</p>
              )}
            </div>

            {/* Rounds Selection */}
            <div>
              <Label className="text-sm font-medium mb-2 block">Раунды дебатов</Label>
              <Select value={String(councilRounds)} onValueChange={(v) => setCouncilRounds(Number(v))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 раунд — быстро</SelectItem>
                  <SelectItem value="2">2 раунда — сбалансированно</SelectItem>
                  <SelectItem value="3">3 раунда — глубоко</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground mt-1">
                Больше раундов — глубже анализ, но дольше ожидание
              </p>
            </div>

            {/* Launch Button */}
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowCouncilDialog(false)}
              >
                Отмена
              </Button>
              <Button
                className="flex-1 bg-gradient-to-r from-violet-600 to-amber-600 hover:from-violet-700 hover:to-amber-700 text-white border-0"
                onClick={launchCouncil}
                disabled={councilAgentIds.length < 2 || !chapterId}
              >
                <Flame className="w-4 h-4 mr-1.5" />
                Запустить
              </Button>
            </div>

            {!chapterId && (
              <p className="text-xs text-amber-600 text-center">Сначала выберите главу для анализа</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Council Agent Edit/Create Dialog */}
      <Dialog open={showAgentDialog} onOpenChange={(open) => { if (!open) { setShowAgentDialog(false); setEditingAgent(null); resetAgentForm(); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingAgent ? (
                <>
                  <Settings2 className="w-5 h-5 text-violet-600" />
                  Редактировать: {editingAgent.name}
                </>
              ) : (
                <>
                  <Plus className="w-5 h-5 text-violet-600" />
                  Новый агент совета
                </>
              )}
            </DialogTitle>
            {editingAgent?.isBuiltIn && (
              <DialogDescription>
                Встроенный агент — можно изменить промт и параметры, но нельзя удалить
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <AgentForm agentForm={agentForm} setAgentForm={setAgentForm} />
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => { setShowAgentDialog(false); setEditingAgent(null); resetAgentForm(); }}
              >
                Отмена
              </Button>
              <Button
                className="flex-1 bg-violet-600 hover:bg-violet-700 text-white"
                onClick={editingAgent ? handleUpdateAgent : handleCreateAgent}
                disabled={agentSaving || !agentForm.name.trim() || !agentForm.systemPrompt.trim()}
              >
                {agentSaving ? 'Сохранение...' : editingAgent ? 'Сохранить' : 'Создать'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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

/** Shared form for creating/editing council agents */
function AgentForm({
  agentForm,
  setAgentForm,
}: {
  agentForm: { name: string; icon: string; systemPrompt: string; color: string; bgClass: string; model: string };
  setAgentForm: React.Dispatch<React.SetStateAction<typeof agentForm>>;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Название</Label>
          <Input
            placeholder="Название агента"
            value={agentForm.name}
            onChange={(e) => setAgentForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>
        <div>
          <Label>Иконка</Label>
          <Select value={agentForm.icon} onValueChange={(v) => setAgentForm((f) => ({ ...f, icon: v }))}>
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
        <Label>Цвет</Label>
        <div className="flex flex-wrap gap-1.5">
          {COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.color}
              className={cn(
                'px-2.5 py-1 rounded text-xs border transition-colors',
                agentForm.color === opt.color
                  ? `${opt.bg} ${opt.color} border-current`
                  : 'border-border hover:border-violet-500/30'
              )}
              onClick={() => setAgentForm((f) => ({ ...f, color: opt.color, bgClass: opt.bg }))}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label>Модель</Label>
        <Select value={agentForm.model} onValueChange={(v) => setAgentForm((f) => ({ ...f, model: v }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODEL_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[10px] text-muted-foreground mt-1">
              Определяет стиль ответов агента
        </p>
      </div>

      <div>
        <Label>Системный промт</Label>
        <Textarea
          placeholder="Ты — агент совета, который..."
          value={agentForm.systemPrompt}
          onChange={(e) => setAgentForm((f) => ({ ...f, systemPrompt: e.target.value }))}
          rows={8}
          className="text-sm"
        />
        <p className="text-[10px] text-muted-foreground mt-1">
          Этот промт определяет поведение агента в совете. Чем точнее описана роль, тем точнее анализ.
        </p>
      </div>
    </>
  );
}

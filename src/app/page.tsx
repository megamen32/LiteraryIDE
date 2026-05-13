'use client';

import { useState, useCallback, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { projectsApi, importExportApi, aiApi } from '@/lib/api';
import type { Project, SidebarView, Character, Location, PlotLine, Conflict } from '@/lib/types';
import { ProjectSelector } from '@/components/literary-ide/project-selector';
import { Sidebar } from '@/components/literary-ide/sidebar';
import { Editor } from '@/components/literary-ide/editor';
import { EditorialBoard } from '@/components/literary-ide/editorial-board';
import { NewEntityDialogs } from '@/components/literary-ide/new-entity-dialogs';
import { EntityEditDialogs } from '@/components/literary-ide/entity-edit-dialogs';
import { NovelMap } from '@/components/literary-ide/novel-map';
import { LlmSettingsDialog } from '@/components/literary-ide/llm-settings-dialog';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Pen,
  PanelLeft,
  PanelLeftClose,
  GitBranch,
  BookOpen,
  Users,
  MapPin,
  Swords,
  Download,
  Upload,
  Loader2,
  Settings,
  AlertTriangle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

export default function HomePage() {
  const {
    currentProjectId,
    setCurrentProjectId,
    currentChapterId,
    sidebarOpen,
    setSidebarOpen,
  } = useAppStore();

  const [project, setProject] = useState<Project | null>(null);
  const [sidebarKey, setSidebarKey] = useState(0);
  const [entityDialogType, setEntityDialogType] = useState<SidebarView | null>(null);
  const [editEntityType, setEditEntityType] = useState<SidebarView | null>(null);
  const [editEntity, setEditEntity] = useState<Character | Location | PlotLine | Conflict | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showLlmSettings, setShowLlmSettings] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [findingContradictions, setFindingContradictions] = useState(false);
  const [contradictionsCount, setContradictionsCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const prevProjectIdRef = useRef<string | null>(null);

  const loadProject = useCallback(async (projectId: string) => {
    setLoadingProject(true);
    try {
      const data = await projectsApi.get(projectId);
      setProject(data);
      setContradictionsCount(data.contradictions?.length ?? 0);
    } catch (err) {
      console.error('Failed to load project:', err);
      setCurrentProjectId(null);
    } finally {
      setLoadingProject(false);
    }
  }, [setCurrentProjectId]);

  // Load project when currentProjectId changes
  if (currentProjectId !== prevProjectIdRef.current) {
    prevProjectIdRef.current = currentProjectId;
    if (currentProjectId) {
      loadProject(currentProjectId);
    } else {
      setProject(null);
      setContradictionsCount(0);
    }
  }

  const refreshSidebar = () => {
    setSidebarKey((prev) => prev + 1);
    if (currentProjectId) loadProject(currentProjectId);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentProjectId) return;

    setImporting(true);
    try {
      const result = await importExportApi.importDocx(currentProjectId, file);
      toast.success(result.message || 'Файл импортирован');
      refreshSidebar();
      // Select the first imported chapter
      if (result.chapters?.[0]?.id) {
        useAppStore.getState().setCurrentChapterId(result.chapters[0].id);
      }
    } catch (err) {
      console.error('Import failed:', err);
      toast.error(err instanceof Error ? err.message : 'Ошибка импорта');
    } finally {
      setImporting(false);
      // Reset file input
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = async () => {
    if (!currentProjectId) return;

    setExporting(true);
    try {
      const response = await importExportApi.exportDocx(currentProjectId);
      const blob = await response.blob();

      // Extract filename from Content-Disposition header
      const disposition = response.headers.get('Content-Disposition');
      let filename = 'export.docx';
      if (disposition) {
        const match = disposition.match(/filename\*=UTF-8''(.+)/);
        if (match) filename = decodeURIComponent(match[1]);
      }

      // Download the file
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success('Проект экспортирован в .docx');
    } catch (err) {
      console.error('Export failed:', err);
      toast.error(err instanceof Error ? err.message : 'Ошибка экспорта');
    } finally {
      setExporting(false);
    }
  };

  const handleFindContradictions = async () => {
    if (!currentProjectId) return;

    setFindingContradictions(true);
    try {
      const result = await aiApi.findContradictions({ projectId: currentProjectId });
      const count = result.contradictions?.length ?? 0;
      setContradictionsCount(count);
      if (count > 0) {
        toast.success(`Найдено противоречий: ${count}`, {
          description: 'Проверьте раздел противоречий на боковой панели',
        });
      } else {
        toast.success('Противоречий не найдено!', {
          description: 'Ваш текст выглядит согласованным',
        });
      }
      refreshSidebar();
    } catch (err) {
      console.error('Find contradictions failed:', err);
      toast.error(err instanceof Error ? err.message : 'Ошибка поиска противоречий');
    } finally {
      setFindingContradictions(false);
    }
  };

  // No project selected - show project selector
  if (!currentProjectId) {
    return <ProjectSelector />;
  }

  const totalChapters = project?.chapters?.length ?? 0;
  const totalCharacters = project?.characters?.length ?? 0;
  const totalLocations = project?.locations?.length ?? 0;
  const totalConflicts = project?.conflicts?.length ?? 0;

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx"
        className="hidden"
        onChange={handleImport}
      />

      {/* Top Bar */}
      <header className="h-12 border-b border-border flex items-center px-4 gap-3 shrink-0 bg-card">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => setCurrentProjectId(null)}
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-[#0b1120] border border-cyan-400/20 flex items-center justify-center shadow-[0_0_14px_rgba(34,211,238,0.35)] overflow-hidden">
            <svg viewBox="0 0 64 64" className="w-4 h-4"><defs><linearGradient id="writegrad1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#22d3ee" /><stop offset="50%" stopColor="#a78bfa" /><stop offset="100%" stopColor="#f472b6" /></linearGradient></defs><path d="M18 12h22l8 9v31a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V17a5 5 0 0 1 5-5z" fill="none" stroke="url(#writegrad1)" strokeWidth="3" opacity="0.8" /><path d="M40 13v9h9" fill="none" stroke="url(#writegrad1)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><path d="M21 42c10-2 18-9 24-23 2 12-3 25-16 30" fill="none" stroke="url(#writegrad1)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /><path d="M28 50l-9 3 3-9" fill="url(#writegrad1)" /></svg>
          </div>
          <span className="text-sm font-semibold truncate max-w-[200px]">
            {project?.title || 'Загрузка...'}
          </span>
          {project?.genre && (
            <Badge variant="outline" className="text-[10px] px-1.5 border-amber-500/30 text-amber-600">
              {project.genre}
            </Badge>
          )}
        </div>

        {/* Stats */}
        <div className="hidden md:flex items-center gap-3 ml-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><BookOpen className="w-3 h-3" />{totalChapters}</span>
          <span className="flex items-center gap-1"><Users className="w-3 h-3" />{totalCharacters}</span>
          <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{totalLocations}</span>
          <span className="flex items-center gap-1"><Swords className="w-3 h-3" />{totalConflicts}</span>
          {contradictionsCount > 0 && (
            <span className="flex items-center gap-1 text-orange-600"><AlertTriangle className="w-3 h-3" />{contradictionsCount}</span>
          )}
        </div>

        <div className="flex-1" />
        <div className="flex items-center gap-1.5">
          {/* Find Contradictions */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs border-orange-500/30 text-orange-600 hover:bg-orange-500/10 hover:text-orange-700"
            onClick={handleFindContradictions}
            disabled={findingContradictions}
          >
            {findingContradictions ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Найти противоречия</span>
          </Button>

          {/* LLM Settings */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setShowLlmSettings(true)}
            title="Настройки LLM"
          >
            <Settings className="w-4 h-4" />
          </Button>

          {/* Import */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            {importing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Импорт</span>
          </Button>

          {/* Export */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Экспорт</span>
          </Button>

          {/* Map */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs border-amber-500/30 text-amber-600 hover:bg-amber-500/10"
            onClick={() => setShowMap(true)}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Карта</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeft className="w-4 h-4" />
            )}
          </Button>
        </div>
      </header>

      {/* Main Content - 3 Panel Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Sidebar */}
        <Sidebar
          key={sidebarKey}
          projectId={currentProjectId}
          onAddEntity={(type) => setEntityDialogType(type)}
          onEditEntity={(type, entity) => { setEditEntityType(type); setEditEntity(entity); }}
        />

        {/* Center Editor */}
        <Editor
          projectId={currentProjectId}
          chapterId={currentChapterId}
          onChapterUpdate={refreshSidebar}
        />

        {/* Right Panel - Editorial Board */}
        <EditorialBoard
          projectId={currentProjectId}
          chapterId={currentChapterId}
        />
      </div>

      {/* Entity Creation Dialogs */}
      <NewEntityDialogs
        projectId={currentProjectId}
        onEntityCreated={refreshSidebar}
        dialogType={entityDialogType}
        onClose={() => setEntityDialogType(null)}
      />

      {/* Entity Edit Dialogs */}
      <EntityEditDialogs
        editType={editEntityType}
        editEntity={editEntity}
        onClose={() => { setEditEntityType(null); setEditEntity(null); }}
        onEntityUpdated={refreshSidebar}
      />

      {/* Novel Map Dialog */}
      <NovelMap
        projectId={currentProjectId}
        open={showMap}
        onClose={() => setShowMap(false)}
      />

      {/* LLM Settings Dialog */}
      <LlmSettingsDialog
        projectId={currentProjectId}
        project={project}
        open={showLlmSettings}
        onOpenChange={setShowLlmSettings}
        onSaved={refreshSidebar}
      />
    </div>
  );
}

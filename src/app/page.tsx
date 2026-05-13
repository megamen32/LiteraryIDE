'use client';

import { useState, useCallback, useRef } from 'react';
import { useAppStore } from '@/lib/store';
import { projectsApi } from '@/lib/api';
import type { Project, SidebarView } from '@/lib/types';
import { ProjectSelector } from '@/components/literary-ide/project-selector';
import { Sidebar } from '@/components/literary-ide/sidebar';
import { Editor } from '@/components/literary-ide/editor';
import { EditorialBoard } from '@/components/literary-ide/editorial-board';
import { NewEntityDialogs } from '@/components/literary-ide/new-entity-dialogs';
import { NovelMap } from '@/components/literary-ide/novel-map';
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
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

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
  const [loadingProject, setLoadingProject] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const prevProjectIdRef = useRef<string | null>(null);

  const loadProject = useCallback(async (projectId: string) => {
    setLoadingProject(true);
    try {
      const data = await projectsApi.get(projectId);
      setProject(data);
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
    }
  }

  const refreshSidebar = () => {
    setSidebarKey((prev) => prev + 1);
    if (currentProjectId) loadProject(currentProjectId);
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
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
            <Pen className="w-3 h-3 text-white" />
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
        </div>

        <div className="flex-1" />
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs border-amber-500/30 text-amber-600 hover:bg-amber-500/10"
            onClick={() => setShowMap(true)}
          >
            <GitBranch className="w-3.5 h-3.5" />
            Карта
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
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <Sidebar
          key={sidebarKey}
          projectId={currentProjectId}
          onAddEntity={(type) => setEntityDialogType(type)}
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

      {/* Novel Map Dialog */}
      <NovelMap
        projectId={currentProjectId}
        open={showMap}
        onClose={() => setShowMap(false)}
      />
    </div>
  );
}

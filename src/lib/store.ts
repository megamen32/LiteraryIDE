import { create } from 'zustand';
import type { SidebarView, EditorialMode } from './types';

interface AppState {
  // Current project
  currentProjectId: string | null;
  setCurrentProjectId: (id: string | null) => void;

  // Current chapter being edited
  currentChapterId: string | null;
  setCurrentChapterId: (id: string | null) => void;

  // Sidebar
  sidebarView: SidebarView;
  setSidebarView: (view: SidebarView) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  // Right panel - editorial board
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  activeEditorialMode: EditorialMode;
  setActiveEditorialMode: (mode: EditorialMode) => void;

  // AI analysis state
  isAnalyzing: boolean;
  setIsAnalyzing: (analyzing: boolean) => void;
  isExtracting: boolean;
  setIsExtracting: (extracting: boolean) => void;

  // Modal state
  showNewProject: boolean;
  setShowNewProject: (show: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  currentProjectId: null,
  setCurrentProjectId: (id) => set({ currentProjectId: id }),

  currentChapterId: null,
  setCurrentChapterId: (id) => set({ currentChapterId: id }),

  sidebarView: 'chapters',
  setSidebarView: (view) => set({ sidebarView: view }),
  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  rightPanelOpen: true,
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  activeEditorialMode: 'beauty',
  setActiveEditorialMode: (mode) => set({ activeEditorialMode: mode }),

  isAnalyzing: false,
  setIsAnalyzing: (analyzing) => set({ isAnalyzing: analyzing }),
  isExtracting: false,
  setIsExtracting: (extracting) => set({ isExtracting: extracting }),

  showNewProject: false,
  setShowNewProject: (show) => set({ showNewProject: show }),
}));

export interface Project {
  id: string;
  title: string;
  description: string;
  genre: string;
  createdAt: string;
  updatedAt: string;
  chapters?: Chapter[];
  characters?: Character[];
  locations?: Location[];
  plotLines?: PlotLine[];
  conflicts?: Conflict[];
  analyses?: AnalysisResult[];
}

export interface Chapter {
  id: string;
  projectId: string;
  title: string;
  content: string;
  order: number;
  wordCount: number;
  createdAt: string;
  updatedAt: string;
  scenes?: Scene[];
}

export interface Character {
  id: string;
  projectId: string;
  name: string;
  description: string;
  motivation: string;
  traits: string;
  role: string; // protagonist, antagonist, supporting, minor
  firstAppearanceChId: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface Location {
  id: string;
  projectId: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlotLine {
  id: string;
  projectId: string;
  name: string;
  description: string;
  status: string; // active, resolved, abandoned
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface Scene {
  id: string;
  chapterId: string;
  title: string;
  summary: string;
  order: number;
}

export interface Conflict {
  id: string;
  projectId: string;
  description: string;
  type: string; // internal, external, interpersonal
  status: string; // unresolved, resolved, abandoned
  chapterId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type EditorialMode = 'beauty' | 'conflict' | 'motivation' | 'value' | 'devil_advocate';

export interface AnalysisResult {
  id: string;
  projectId: string;
  chapterId: string | null;
  mode: string;
  content: string;
  createdAt: string;
}

export interface ExtractedData {
  characters: Array<{
    name: string;
    description: string;
    motivation: string;
    traits: string;
    role: string;
  }>;
  locations: Array<{
    name: string;
    description: string;
  }>;
  plotLines: Array<{
    name: string;
    description: string;
    status: string;
  }>;
  conflicts: Array<{
    description: string;
    type: string;
    status: string;
  }>;
  truncated?: boolean;
  merged?: number;
}

export type SidebarView = 'chapters' | 'characters' | 'locations' | 'plotlines' | 'conflicts';

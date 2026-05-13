export interface Project {
  id: string;
  title: string;
  description: string;
  genre: string;
  llmApiBase: string;
  llmApiToken: string;
  llmModel: string;
  createdAt: string;
  updatedAt: string;
  chapters?: Chapter[];
  characters?: Character[];
  locations?: Location[];
  plotLines?: PlotLine[];
  conflicts?: Conflict[];
  analyses?: AnalysisResult[];
  editorialModes?: EditorialModeConfig[];
  entityRelations?: EntityRelation[];
  facts?: Fact[];
  contradictions?: Contradiction[];
  critiques?: Critique[];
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
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
}

export interface Location {
  id: string;
  projectId: string;
  name: string;
  description: string;
  source: "author" | "ai";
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
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
}

export interface Scene {
  id: string;
  chapterId: string;
  title: string;
  summary: string;
  order: number;
  participants: string;
  location: string;
  conflict: string;
  sceneFunction: string;
  whatChanged: string;
  pov: string;
  source: "author" | "ai";
}

export interface Conflict {
  id: string;
  projectId: string;
  description: string;
  type: string; // internal, external, interpersonal
  status: string; // unresolved, resolved, abandoned
  chapterId: string | null;
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
}

export type EditorialMode = string; // Now supports any mode id (built-in or custom)

export interface EditorialModeConfig {
  id: string;
  projectId: string;
  name: string;
  icon: string; // Lucide icon name
  description: string;
  systemPrompt: string;
  color: string; // Tailwind text color class
  bgClass: string; // Tailwind bg class
  isBuiltIn: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface AnalysisResult {
  id: string;
  projectId: string;
  chapterId: string | null;
  mode: string;
  content: string;
  createdAt: string;
}

export interface EntityRelation {
  id: string;
  projectId: string;
  fromType: string; // "character", "location", "plotline", "conflict"
  fromId: string;
  toType: string;
  toId: string;
  relationType: string; // involved_in, located_at, part_of, opposes, etc.
  description: string;
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
}

export interface Fact {
  id: string;
  projectId: string;
  content: string;
  factType: string; // literal, inferred, metaphorical, uncertain, author_confirmed
  sourceEntityId: string;
  sourceEntityType: string;
  confidence: number;
  chapterId: string | null;
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
}

export interface Contradiction {
  id: string;
  projectId: string;
  description: string;
  type: string; // factual, chronological, motivational, psychological, world, plot, style, editorial
  severity: string; // critical, warning, info
  status: string; // open, acknowledged, resolved, ignored
  entityIds: string;
  chapterIds: string;
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
}

export interface Critique {
  id: string;
  projectId: string;
  chapterId: string | null;
  content: string;
  severity: string; // critical, warning, suggestion
  category: string; // beauty, conflict, motivation, value, consistency, other
  agentMode: string;
  authorDecision: string; // open, accepted, rejected, postponed
  authorComment: string;
  source: "author" | "ai";
  createdAt: string;
  updatedAt: string;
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
  scenes?: Array<{
    title: string;
    summary: string;
    participants: string;
    location: string;
    conflict: string;
    sceneFunction: string;
    whatChanged: string;
    pov: string;
  }>;
  facts?: Array<{
    content: string;
    factType: string;
    sourceEntityId: string;
    sourceEntityType: string;
    confidence: number;
  }>;
  truncated?: boolean;
  merged?: number;
}

export interface CouncilAgent {
  id: string;
  projectId: string;
  name: string;
  icon: string;
  systemPrompt: string;
  color: string;
  bgClass: string;
  model: string;
  isBuiltIn: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface CouncilResult {
  debate: Array<{
    role: string;
    stance: string;
  }>;
  arbiterDecision: string;
  critiques: Array<{
    content: string;
    severity: string;
    category: string;
  }>;
}

export type SidebarView = 'chapters' | 'characters' | 'locations' | 'plotlines' | 'conflicts' | 'scenes' | 'contradictions';

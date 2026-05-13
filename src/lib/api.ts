import type { Project, Chapter, Character, Location, PlotLine, Conflict, Scene, AnalysisResult, EditorialMode, EditorialModeConfig, EntityRelation, Fact, Contradiction, Critique, ExtractedData, CouncilResult, CouncilAgent } from './types';

const API_BASE = '/api';

async function fetchAPI<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// Projects
export const projectsApi = {
  list: () => fetchAPI<Project[]>('/projects'),
  get: (id: string) => fetchAPI<Project>(`/projects/${id}`),
  create: (data: { title: string; description?: string; genre?: string }) =>
    fetchAPI<Project>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Project>) =>
    fetchAPI<Project>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/projects/${id}`, { method: 'DELETE' }),
};

// Chapters
export const chaptersApi = {
  list: (projectId: string) => fetchAPI<Chapter[]>(`/projects/${projectId}/chapters`),
  get: (id: string) => fetchAPI<Chapter>(`/chapters/${id}`),
  create: (projectId: string, data: { title: string; order?: number }) =>
    fetchAPI<Chapter>(`/projects/${projectId}/chapters`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Chapter>) =>
    fetchAPI<Chapter>(`/chapters/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/chapters/${id}`, { method: 'DELETE' }),
};

// Characters
export const charactersApi = {
  list: (projectId: string) => fetchAPI<Character[]>(`/projects/${projectId}/characters`),
  create: (projectId: string, data: Partial<Character>) =>
    fetchAPI<Character>(`/projects/${projectId}/characters`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Character>) =>
    fetchAPI<Character>(`/characters/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/characters/${id}`, { method: 'DELETE' }),
};

// Locations
export const locationsApi = {
  list: (projectId: string) => fetchAPI<Location[]>(`/projects/${projectId}/locations`),
  create: (projectId: string, data: Partial<Location>) =>
    fetchAPI<Location>(`/projects/${projectId}/locations`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Location>) =>
    fetchAPI<Location>(`/locations/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/locations/${id}`, { method: 'DELETE' }),
};

// PlotLines
export const plotLinesApi = {
  list: (projectId: string) => fetchAPI<PlotLine[]>(`/projects/${projectId}/plotlines`),
  create: (projectId: string, data: Partial<PlotLine>) =>
    fetchAPI<PlotLine>(`/projects/${projectId}/plotlines`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<PlotLine>) =>
    fetchAPI<PlotLine>(`/plotlines/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/plotlines/${id}`, { method: 'DELETE' }),
};

// Conflicts
export const conflictsApi = {
  list: (projectId: string) => fetchAPI<Conflict[]>(`/projects/${projectId}/conflicts`),
  create: (projectId: string, data: Partial<Conflict>) =>
    fetchAPI<Conflict>(`/projects/${projectId}/conflicts`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Conflict>) =>
    fetchAPI<Conflict>(`/conflicts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/conflicts/${id}`, { method: 'DELETE' }),
};

// Editorial Modes
export const editorialModesApi = {
  list: (projectId: string) => fetchAPI<EditorialModeConfig[]>(`/projects/${projectId}/editorial-modes`),
  create: (projectId: string, data: Partial<EditorialModeConfig>) =>
    fetchAPI<EditorialModeConfig>(`/projects/${projectId}/editorial-modes`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<EditorialModeConfig>) =>
    fetchAPI<EditorialModeConfig>(`/editorial-modes/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/editorial-modes/${id}`, { method: 'DELETE' }),
};

// Entity Relations
export const relationsApi = {
  list: (projectId: string) => fetchAPI<EntityRelation[]>(`/projects/${projectId}/relations`),
};

// Facts
export const factsApi = {
  list: (projectId: string) => fetchAPI<Fact[]>(`/projects/${projectId}/facts`),
  update: (id: string, data: Partial<Fact>) =>
    fetchAPI<Fact>(`/facts/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/facts/${id}`, { method: 'DELETE' }),
};

// Contradictions
export const contradictionsApi = {
  list: (projectId: string) => fetchAPI<Contradiction[]>(`/projects/${projectId}/contradictions`),
  update: (id: string, data: Partial<Contradiction>) =>
    fetchAPI<Contradiction>(`/contradictions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/contradictions/${id}`, { method: 'DELETE' }),
};

// Scenes
export const scenesApi = {
  list: (projectId: string) => fetchAPI<Scene[]>(`/projects/${projectId}/scenes`),
};

// Council Agents
export const councilAgentsApi = {
  list: (projectId: string) => fetchAPI<CouncilAgent[]>(`/projects/${projectId}/council-agents`),
  create: (projectId: string, data: Partial<CouncilAgent>) =>
    fetchAPI<CouncilAgent>(`/projects/${projectId}/council-agents`, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<CouncilAgent>) =>
    fetchAPI<CouncilAgent>(`/council-agents/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) =>
    fetchAPI<void>(`/council-agents/${id}`, { method: 'DELETE' }),
};

// Critiques
export const critiquesApi = {
  list: (projectId: string, chapterId?: string) =>
    fetchAPI<Critique[]>(`/projects/${projectId}/critiques${chapterId ? `?chapterId=${chapterId}` : ''}`),
  update: (id: string, data: Partial<Critique>) =>
    fetchAPI<Critique>(`/critiques/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
};

// AI
export const aiApi = {
  analyze: (data: { projectId: string; chapterId?: string; mode: EditorialMode; systemPrompt?: string }) =>
    fetchAPI<AnalysisResult>('/ai/analyze', { method: 'POST', body: JSON.stringify(data) }),
  extract: (data: { projectId: string; chapterId: string }) =>
    fetchAPI<ExtractedData>('/ai/extract', { method: 'POST', body: JSON.stringify(data) }),
  findContradictions: (data: { projectId: string }) =>
    fetchAPI<{ contradictions: Contradiction[]; facts: Fact[] }>('/ai/contradictions', { method: 'POST', body: JSON.stringify(data) }),
  councilAnalysis: (data: { projectId: string; chapterId: string; agents?: string[]; rounds?: number }) =>
    fetchAPI<CouncilResult>('/ai/council', { method: 'POST', body: JSON.stringify(data) }),
};

// Import/Export
export const importExportApi = {
  importDocx: async (projectId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/projects/${projectId}/import`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(error.error || `HTTP ${res.status}`);
    }
    return res.json();
  },
  exportDocx: (projectId: string) =>
    fetch(`${API_BASE}/projects/${projectId}/export`).then(async (res) => {
      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(error.error || `HTTP ${res.status}`);
      }
      return res;
    }),
};

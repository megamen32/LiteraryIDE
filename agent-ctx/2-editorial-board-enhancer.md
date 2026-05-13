---
Task ID: 2
Agent: editorial-board-enhancer
Task: Enhance Editorial Board with editable council agents (CRUD from DB)

Work Log:
- Added `CouncilAgent` model to Prisma schema (`prisma/schema.prisma`):
  - Fields: id, projectId, name, icon, systemPrompt, color, bgClass, model, isBuiltIn, order, createdAt, updatedAt
  - Added `councilAgents CouncilAgent[]` relation to Project model
  - Ran `bun run db:push` successfully
- Created API routes for CouncilAgent:
  - `GET /api/projects/[id]/council-agents` — Lists agents with auto-seeding of 5 built-in agents (Писатель, Критик, Фанат, Драматург, Психолог)
  - `POST /api/projects/[id]/council-agents` — Creates new custom council agent
  - `PATCH /api/council-agents/[id]` — Updates agent (name, icon, systemPrompt, color, bgClass, model)
  - `DELETE /api/council-agents/[id]` — Deletes agent (only if not built-in, returns 403 for built-in)
- Added `CouncilAgent` interface to `src/lib/types.ts`
- Added `councilAgentsApi` to `src/lib/api.ts` with list, create, update, delete methods
- Rewrote `editorial-board.tsx` with dynamic council agents from DB:
  - Replaced hardcoded `COUNCIL_AGENTS` array with dynamic `agents` state loaded from DB via `councilAgentsApi.list()`
  - Council configuration dialog now shows DB-loaded agents with checkboxes
  - Added "Новый агент" button in council dialog header
  - Each agent card shows edit (pencil) and delete (trash) buttons on hover
  - Delete only available for custom (non-built-in) agents
  - Created `AgentForm` component for agent create/edit with: name, icon picker, color picker, model selector, system prompt textarea
  - Added `MODEL_OPTIONS` array with 4 options: default, creative, precise, fast
  - Added `COLOR_OPTIONS` with 9 colors (added "Небесный/sky")
  - Agent CRUD: handleCreateAgent, handleUpdateAgent, handleDeleteAgent with toast feedback
  - Council launch now passes agent IDs (cuid strings) instead of hardcoded keys
  - Debate results use `findAgentForRole()` to match agent by ID or name for styling
- Updated council API route (`/api/ai/council/route.ts`):
  - Replaced hardcoded `AGENT_PROMPTS` with dynamic loading from `CouncilAgent` DB table
  - Keeps `LEGACY_AGENT_PROMPTS` as fallback for backward compatibility
  - Resolves agent IDs to { name, systemPrompt } from DB
  - Uses agent names instead of keys in debate prompts and arbiter summaries
  - Saves agentNames in analysis result JSON for traceability
  - Removed `agentLabel()` helper (replaced with `getAgentName()`)
- Lint passes clean (0 errors, 0 warnings)
- Dev server compiling successfully

Stage Summary:
- Council agents are now fully editable: create, edit name/icon/prompt/color/model, delete custom agents
- Built-in 5 agents (Писатель, Критик, Фанат, Драматург, Психолог) auto-seed on first load
- Built-in agents can be edited but not deleted
- Model selector per agent (default/creative/precise/fast) stored in DB
- Council backend reads agent system prompts from DB instead of hardcoded map
- Backward compatible: old-style agent keys (writer, critic, etc.) still work as fallback

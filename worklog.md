---
Task ID: 2
Agent: Main
Task: Implement LLM-based merge, relationships, and editable editorial board

Work Log:
- Added `source` field ("author"/"ai") to Character, Location, PlotLine, Conflict in Prisma schema
- Added `EditorialMode` model for configurable AI editorial agents (name, icon, prompt, color, etc.)
- Added `EntityRelation` model for LLM-built relationship graph between entities
- Rewrote `/api/ai/extract/route.ts` with two-step LLM approach:
  - Step 1: Extract entities from text (same as before)
  - Step 2: If existing entities exist, send old+new to LLM for intelligent merge with author priority
  - Step 3: Build full relationship graph via LLM (separate call with small input = cheap)
- Created `/api/projects/[id]/editorial-modes/route.ts` with GET (auto-seed 5 built-in modes) and POST
- Created `/api/editorial-modes/[id]/route.ts` with PATCH and DELETE (built-in modes can't be deleted)
- Created `/api/projects/[id]/relations/route.ts` for listing entity relations
- Updated `/api/ai/analyze/route.ts` to support custom editorial modes with dynamic prompts from DB
- Rewrote `editorial-board.tsx` to load modes from DB, support creating/editing/deleting agents
  - Dynamic icon picker (20 Lucide icons)
  - Color picker (8 color options)
  - Full prompt editor with description
  - Edit/delete on hover over mode buttons
  - Built-in modes can be edited but not deleted
- Updated `entity-edit-dialogs.tsx` to mark entities as `source: "author"` on manual edit
- Rewrote `novel-map.tsx` to use LLM-sourced relationships from EntityRelation table
  - Replaced string matching (`includes(name)`) with DB-sourced relationships
  - Added relaxation layout algorithm with shared-neighbor attraction
  - Added author source indicator (amber dot) on nodes
  - Added relationship type labels from LLM
  - Added legend for author source indicator
- Updated `types.ts` with new fields and interfaces (EditorialModeConfig, EntityRelation)
- Updated `api.ts` with editorialModesApi and relationsApi

Stage Summary:
- LLM merge: When re-extracting, LLM compares old+new entities, gives priority to author-edited content
- LLM relationships: Full relationship graph built by LLM, not string matching
- Editorial board: Fully configurable — create new agents, edit prompts/icons/colors, delete custom ones
- Source tracking: Entities marked "author" when manually edited, "ai" when auto-generated
- All APIs tested and working, lint passes clean

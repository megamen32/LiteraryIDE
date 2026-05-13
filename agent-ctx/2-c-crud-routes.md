# Task 2-c: CRUD API Routes for Fact, Contradiction, Critique, Scenes

## Agent: crud-routes

## Work Completed

### Files Created (7 total)

1. **`/src/app/api/projects/[id]/facts/route.ts`** — GET + POST
   - GET: Lists all facts for a project, ordered by `createdAt` desc
   - POST: Creates a fact with required `content` validation, project existence check
   - Fields: content, factType, sourceEntityId, sourceEntityType, confidence, chapterId, source

2. **`/src/app/api/facts/[id]/route.ts`** — PATCH + DELETE
   - PATCH: Updates fact fields; auto-sets `source: "author"` when `content` is edited
   - DELETE: Deletes a fact with 404 check

3. **`/src/app/api/projects/[id]/contradictions/route.ts`** — GET + POST
   - GET: Lists contradictions with optional `?status=open` query filter
   - POST: Creates contradiction with required `description` validation

4. **`/src/app/api/contradictions/[id]/route.ts`** — PATCH + DELETE
   - PATCH: Updates with status validation (open/acknowledged/resolved/ignored)
   - DELETE: Deletes with 404 check

5. **`/src/app/api/projects/[id]/critiques/route.ts`** — GET + POST
   - GET: Lists critiques with optional `?chapterId=xxx` query filter
   - POST: Creates critique with required `content` validation

6. **`/src/app/api/critiques/[id]/route.ts`** — PATCH + DELETE
   - PATCH: Updates with authorDecision validation (open/accepted/rejected/postponed)
   - DELETE: Deletes with 404 check

7. **`/src/app/api/projects/[id]/scenes/route.ts`** — GET only
   - GET: Lists all scenes across all chapters of a project
   - Includes chapter info (id, title, order) via `include`
   - Ordered by chapter order then scene order

### Patterns Followed
- Next.js 16 async params: `params: Promise<{ id: string }>`
- try/catch error handling with console.error logging
- 404 checks before update/delete operations
- Field validation on POST (required fields)
- Status/enum validation on PATCH (contradiction status, critique authorDecision)
- Source tracking: facts auto-set `source: "author"` on content edit

### Verification
- `bun run lint` passes clean with no errors
- Dev server compiles routes successfully

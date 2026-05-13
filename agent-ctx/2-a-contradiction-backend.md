# Task 2-a: AI Contradiction Detection Backend Route

## Summary
Created `/src/app/api/ai/contradictions/route.ts` — a POST API route that uses LLM to find contradictions in a literary project and extract key facts.

## Implementation Details

### Route: POST `/api/ai/contradictions`
- **Input**: `{ projectId: string }`
- **Output**: `{ contradictions: Contradiction[], facts: Fact[] }` with status 201

### Data Loading
- Loads all chapters (ordered), characters, locations, plotLines, conflicts, and existing facts from DB for the project

### Smart Content Aggregation
- If total chapter content ≤ 40K chars: includes full text (truncated per chapter to 12K)
- If over budget: progressive truncation — earlier chapters get more space, later ones get short excerpts
- This prevents context overflow while preserving the most important content

### LLM Prompt (Russian)
Comprehensive system prompt covering 8 contradiction types:
1. **factual** — age, appearance, names, dates, distances, relationships
2. **chronological** — impossible event order, wrong durations, incompatible dates
3. **motivational** — character acts against motivation without turning point
4. **psychological** — emotional reaction doesn't match experience
5. **world** — magic/technology/politics rules violated
6. **plot** — promises not closed, storylines abandoned
7. **style** — character voice suddenly changes
8. **editorial** — repeated scenes, no conflict progress, exposition overload

Also extracts facts with: content, factType (literal/inferred/metaphorical/uncertain), sourceEntityId, sourceEntityType, confidence (0.0-1.0), chapterId

### Validation
- Entity IDs and chapter IDs validated against DB records
- Contradiction types, severity, fact types all validated against allowed values
- Confidence clamped to 0.0-1.0

### DB Operations
1. Delete all AI-sourced contradictions for the project
2. Delete all AI-sourced facts for the project
3. Create new Contradiction records with validated data
4. Create new Fact records with validated data

### Error Handling
- Follows extract route patterns: content filter errors, timeout, 400 errors
- All error messages in Russian

### Patterns Followed
- `ZAI from "z-ai-web-dev-sdk"` (backend only)
- `db from "@/lib/db"`
- `toStr()` helper for safe string conversion
- `parseJsonResponse()` with code block extraction
- `MAX_CONTENT_CHARS = 12000` per chapter
- `NextResponse.json()` returns

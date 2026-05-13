# Task 2-c: Implement dedup/merge logic in AI extraction

## Summary
Modified the AI extraction route to compare AI-extracted entities with existing ones and merge instead of creating duplicates.

## Files Modified
- `src/app/api/ai/extract/route.ts` — Added dedup/merge helpers and changed all entity creation loops to merge-or-create pattern
- `src/lib/types.ts` — Added `merged?: number` to `ExtractedData` interface
- `src/components/literary-ide/editor.tsx` — Updated toast to show merged count with Russian pluralization

## Key Decisions
- **Name matching**: Case-insensitive `.toLowerCase().trim()` comparison for characters, locations, plotlines
- **Conflict matching**: Word-overlap similarity (>60%) since conflicts have no name field; uses Jaccard-like similarity with words >3 chars
- **Merge strategy**: Only fill empty fields — never overwrite user-edited content
- **Intra-batch dedup**: Newly created entities are added to local lists so AI can't create the same entity twice in one extraction
- **PlotLine status**: Always updated on merge (AI may have newer status info), but description is only filled if empty

## Lint: Passes cleanly
## Dev server: Compiles without errors

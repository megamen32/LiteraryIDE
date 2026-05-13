---
Task ID: 1
Agent: Main
Task: Fix "Unknown error" in AI extraction (handleExtract) and improve error handling across all AI routes

Work Log:
- Investigated the error by reading dev.log: found two root causes
  1. Content too long → API 400 error (content filter / context window exceeded)
  2. AI returns traits as array → `.trim()` fails on arrays
- Fixed `/api/ai/extract/route.ts`:
  - Added MAX_CONTENT_CHARS = 12000 truncation with "[... текст обрезан для анализа ...]" marker
  - Added `toStr()` helper that safely converts any value (string, array, null) to trimmed string
  - Updated interface types to accept `string | string[]` for all extracted fields
  - Added `truncated: boolean` flag in response
  - Improved error messages: Russian-specific messages for content filter (1301), timeout, generic errors
  - Added empty AI response check (502)
- Fixed `/api/ai/analyze/route.ts`:
  - Same MAX_CONTENT_CHARS truncation for chapter text
  - Same improved error messages
  - Same empty AI response check
- Updated frontend components:
  - `editor.tsx`: handleExtract now shows actual error messages from API, shows truncation warning
  - `editorial-board.tsx`: runAnalysis and runDevilAdvocate now show actual error messages
- Updated `types.ts`: Added `truncated?: boolean` to ExtractedData interface
- Tested: Large chapter (81K chars) now extracts successfully (was 500 error before)
- Tested: Import/export both work (already implemented in previous session)
- Lint passes cleanly

Stage Summary:
- Root cause: Large chapter content (81K+ chars) exceeded AI context window, causing 400 error
- Secondary: AI returns traits as array, not string, causing `.trim()` TypeError
- Both AI routes now truncate content to 12K chars and handle type mismatches
- Error messages are now user-friendly Russian messages instead of "Unknown error"
- All existing import/export functionality confirmed working

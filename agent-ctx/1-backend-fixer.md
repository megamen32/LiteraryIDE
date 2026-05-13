# Task 1 - backend-fixer

## Task: Fix entity PATCH API routes to handle `source` field

## Summary
Added `source` field handling to all 4 entity PATCH routes so that when the frontend sends `source: "author"` during manual edits, the backend properly persists it to the database.

## Files Modified
1. `/home/z/my-project/src/app/api/characters/[id]/route.ts` — Added `source` to destructured body and conditional spread in data object
2. `/home/z/my-project/src/app/api/locations/[id]/route.ts` — Added `source` to destructured body and conditional spread in data object
3. `/home/z/my-project/src/app/api/plotlines/[id]/route.ts` — Added `source` to destructured body and conditional spread in data object
4. `/home/z/my-project/src/app/api/conflicts/[id]/route.ts` — Added `source` to destructured body and conditional spread in data object

## Changes Pattern
For each file, two changes were made:
1. Added `source` to the destructured body: `const { ..., source } = body;`
2. Added conditional spread in data object: `...(source !== undefined && { source }),`

## Verification
- `bun run lint` passes with no errors
- All changes follow the existing pattern used for other optional fields in the same routes

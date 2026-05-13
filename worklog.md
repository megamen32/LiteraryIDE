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

---
Task ID: 2-a
Agent: Sub
Task: Add PATCH route for locations and add `update` method to locationsApi

Work Log:
- Read existing `/api/locations/[id]/route.ts` — had only DELETE handler
- Read `/api/characters/[id]/route.ts` as reference pattern for PATCH
- Read `src/lib/api.ts` — locationsApi had list, create, delete but no update
- Added PATCH handler to `/api/locations/[id]/route.ts`:
  - Accepts `name` and `description` from request body
  - Checks existence with `db.location.findUnique` → 404 if not found
  - Updates only fields that are provided (undefined check + trim)
  - Returns updated location JSON
  - Error handling: logs + 500 response
- Added `update` method to `locationsApi` in `src/lib/api.ts`:
  - Signature: `(id: string, data: Partial<Location>) => fetchAPI<Location>`
  - Calls PATCH `/locations/${id}` with JSON body
  - Follows same pattern as charactersApi.update and plotLinesApi.update

Stage Summary:
- Locations API now has full CRUD: list, create, update, delete
- PATCH handler follows the same pattern as characters PATCH
- Frontend can now call `locationsApi.update(id, data)` to edit location name/description

---
Task ID: 2-d
Agent: Sub
Task: Completely rewrite the Novel Map with drag-and-drop, force-directed layout, and entity connections from conflicts

Work Log:
- Read existing `novel-map.tsx` to understand current structure (Dialog-based SVG map with circular layout, center node, artificial edges)
- Completely rewrote `/src/components/literary-ide/novel-map.tsx`:
  1. **Force-directed layout**: Implemented `runForceLayout()` algorithm with repulsion between all node pairs (strength 5000), attraction along edges (strength 0.01), damping (0.9), running 100 iterations on load to compute initial positions. Nodes stay where placed after layout.
  2. **Drag-and-drop for nodes**: Added `draggedNode` state, `handleNodeMouseDown` stops propagation and sets dragged node, `handleSvgMouseMove` updates node x/y in real-time by converting mouse coordinates to SVG viewBox coordinates, `handleSvgMouseUp` clears dragged node. Visual feedback with dashed ring during drag.
  3. **Canvas panning**: Preserved existing pan functionality, but now only activates when no node is being dragged (checks `draggedNode` before panning).
  4. **Smart entity connections**: After loading entities, scans each conflict description for character names and location names using case-insensitive matching. Creates edges: character→conflict (type: involved_in, label: "участвует"), location→conflict (type: located_at, label: "место"). Also scans plotline name+description for character names, creating character→plotline edges (type: part_of).
  5. **Removed center node**: No more "📖 Роман" center node, no artificial edges to center.
  6. **Curved edges**: Replaced straight `<line>` elements with quadratic bezier `<path>` elements. Control point offset perpendicular to the line between endpoints (25px offset).
  7. **Edge styles**: Solid lines for character-conflict (involved_in), dashed (6,4) for location-conflict (located_at), dotted (3,3) for plotline connections (part_of).
  8. **Edge colors**: Warm red (#ef4444) for conflict connections, cool teal (#14b8a6) for location connections, purple (#8b5cf6) for plotline connections.
  9. **Edge labels**: Displayed at the bezier control point with matching edge color, font size 9, 0.7 opacity.
  10. **Enhanced legend**: Expanded to include all node types (character, location, plotline, conflict) plus all three edge types with their colors and dash patterns.
  11. **Connected nodes in detail panel**: When a node is selected, the detail panel now shows clickable badges for all connected nodes, each with the relationship label. Clicking a connected node selects it.
  12. **Hint text**: Added subtle hint at bottom-right: "Перетаскивайте узлы • Панорамирование фоном".
  13. **Initial positions**: Nodes start with spread-out circular positions with small random offsets, then force layout refines them.
- Lint passes cleanly, dev server compiles without errors

Stage Summary:
- Novel Map now uses force-directed layout instead of rigid circular arrangement
- Users can drag individual nodes to reposition them
- Smart entity connections are derived from conflict/plotline descriptions
- Curved bezier edges with distinct colors and dash patterns improve readability
- Legend explains all node types and edge types
- Detail panel shows connected entities with clickable navigation

---
Task ID: 2-b
Agent: Sub
Task: Add edit functionality for characters, locations, plotlines, and conflicts

Work Log:
- Read worklog.md and existing code: sidebar.tsx, new-entity-dialogs.tsx, page.tsx, types.ts, api.ts
- Updated `src/components/literary-ide/sidebar.tsx`:
  - Added `Pencil` import from lucide-react
  - Added `onEditEntity` callback prop to SidebarProps interface: `(type: SidebarView, entity: Character | Location | PlotLine | Conflict) => void`
  - Added pencil icon button next to trash button for characters (with `e.stopPropagation()` and `onEditEntity('characters', char)`)
  - Added pencil icon button next to trash button for locations (with `e.stopPropagation()` and `onEditEntity('locations', loc)`)
  - Added pencil icon button next to trash button for plotlines (with `e.stopPropagation()` and `onEditEntity('plotlines', pl)`)
  - Added pencil icon button next to trash button for conflicts (stacked vertically with trash in a flex-col container)
  - All edit buttons follow the same hover-reveal pattern as delete buttons (opacity-0 group-hover:opacity-100)
- Created `src/components/literary-ide/entity-edit-dialogs.tsx`:
  - New component `EntityEditDialogs` with props: editType, editEntity, onClose, onEntityUpdated
  - Pre-populates all fields from existing entity via useEffect when editEntity/editType changes
  - Character edit dialog: fields for name, description, motivation, traits, role (select), color
  - Location edit dialog: fields for name, description
  - PlotLine edit dialog: fields for name, description, status (select), color
  - Conflict edit dialog: fields for description, type (select), status (select)
  - All dialogs use Russian titles: "Редактировать персонажа", "Редактировать локацию", etc.
  - On save, calls corresponding API `.update()` method with trimmed values
  - Same layout/structure as new-entity-dialogs.tsx for consistency
  - Toast notifications on success/error
- Updated `src/app/page.tsx`:
  - Added imports: `Character, Location, PlotLine, Conflict` types and `EntityEditDialogs` component
  - Added state: `editEntityType` and `editEntity`
  - Passed `onEditEntity` callback to Sidebar: `(type, entity) => { setEditEntityType(type); setEditEntity(entity); }`
  - Added `EntityEditDialogs` component with onClose resetting both edit states and onEntityUpdated calling refreshSidebar
- Lint passes cleanly
- Dev server compiles successfully

Stage Summary:
- All 4 entity types (characters, locations, plotlines, conflicts) now have edit functionality
- Pencil icon appears on hover next to the delete (trash) icon on each entity card in sidebar
- Edit dialogs pre-populate with existing entity data and call PATCH API on save
- Consistent UI with existing new-entity dialogs

---
Task ID: 2-c
Agent: Sub
Task: Implement dedup/merge logic in AI extraction to avoid duplicate entities

Work Log:
- Read worklog.md and current `/api/ai/extract/route.ts` to understand existing code
- Added dedup/merge helper functions to extract route:
  - `findMatchingByName()`: case-insensitive name matching for characters, locations, plotlines
  - `findSimilarConflict()`: word-overlap similarity (>60%) matching for conflicts (since they lack names)
  - Type aliases `ExistingNamed` and `ExistingConflict` for type safety
- Modified extraction route to load existing entities before creating new ones:
  - `db.character.findMany`, `db.location.findMany`, `db.plotLine.findMany`, `db.conflict.findMany` with `where: { projectId }`
- Changed entity creation loops to merge-or-create pattern:
  - **Characters**: Match by name (case-insensitive). If match found, update only empty fields (description, motivation, traits, role) — never overwrite user-edited fields. Otherwise create new.
  - **Locations**: Match by name. If match found, update description only if currently empty. Otherwise create new.
  - **PlotLines**: Match by name. If match found, update description if empty, always update status. Otherwise create new.
  - **Conflicts**: Match by description similarity (>60% word overlap). If similar found, update status. Otherwise create new.
- Added local entity list maintenance: newly created entities are pushed to the `existing*` arrays so that dedup also works within a single extraction batch (e.g., if AI returns the same character twice)
- Added `mergedCount` variable incremented on every merge (update) operation
- Added `merged: mergedCount` field to API response JSON
- Updated `ExtractedData` interface in `src/lib/types.ts` to include `merged?: number`
- Updated `handleExtract` in `src/components/literary-ide/editor.tsx`:
  - Toast message now includes merged count with proper Russian pluralization (1=сущность обновлена, 2-4=сущности обновлены, 5+=сущностей обновлено)
  - Example: "Карта романа обновлена! ... (3 сущности обновлены вместо дублирования)"
- Lint passes cleanly
- Dev server compiles without errors

Stage Summary:
- Clicking "Извлечь карту" twice no longer creates duplicate entities
- Existing entities are matched by name (case-insensitive) for characters/locations/plotlines, and by description word similarity for conflicts
- Merge strategy preserves user-edited fields — only fills in empty fields from AI extraction
- Frontend shows merged count in toast notification so users know entities were deduplicated
- `merged` count in API response enables future frontend enhancements

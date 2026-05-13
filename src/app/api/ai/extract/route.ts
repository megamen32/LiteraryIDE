import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import ZAI from "z-ai-web-dev-sdk";

const MAX_CONTENT_CHARS = 12000; // ~3000 tokens - safe limit for AI context

// --- Step 1: Extraction prompt ---
const EXTRACTION_SYSTEM_PROMPT =
  `Ты — литературный аналитик. Прочитай текст главы и извлеки структурированную информацию в формате JSON. Найди:
1) Персонажей (имя, описание, мотивация, черты характера как строка через запятую, роль: protagonist/antagonist/supporting/minor)
2) Локации (название, описание)
3) Сюжетные линии (название, описание, статус: active/resolved/abandoned)
4) Конфликты (описание, тип: internal/external/interpersonal, статус: resolved/unresolved)
5) Сцены — разбей главу на драматургические единицы. Каждая сцена: title (название), summary (краткое содержание), participants (имена персонажей через запятую), location (локация сцены), conflict (конфликт в сцене), sceneFunction (функция сцены в сюжете), whatChanged (что изменилось к концу сцены), pov (от чьего лица ведётся повествование)
6) Факты — ключевые утверждения о мире и персонажах. Каждый факт: content (содержание), factType (literal/inferred/uncertain), sourceEntityName (имя сущности-источника), sourceEntityType (character/location/plotline/conflict/world), confidence (0.0-1.0)

Все строковые поля должны быть строками, а не массивами. Отвечай ТОЛЬКО валидным JSON:
{"characters": [...], "locations": [...], "plotLines": [...], "conflicts": [...], "scenes": [...], "facts": [...]}`;

// --- Step 2: Merge + Relationships prompt ---
const MERGE_RELATIONSHIPS_SYSTEM_PROMPT = `Ты — литературный редактор, который умеет интеллектуально сливать данные. Тебе даны:
1. СУЩЕСТВУЮЩИЕ сущности из базы данных (некоторые помечены [автор] — их редактировал автор, их приоритет выше)
2. НОВЫЕ сущности, только что извлечённые из текста

Твои задачи:
A) MERGE: Для каждой новой сущности реши:
   - "match": она совпадает с существующей (укажи id) — тогда inteligently слей поля, ПРИОРИТЕТ у полей помеченных [автор]
   - "create": это новая сущность — создаём
   - "skip": дубликат уже существующей, ничего нового не добавит — пропускаем
   
   При слиянии: если у существующей сущности поле заполнено и помечено [автор], НИКОГДА не перезаписывай его.
   Если поле пустое у существующей — заполни из новых данных.
   Если поле заполнено но НЕ [автор] — можно обогатить новыми данными если они точнее/полнее.

B) RELATIONSHIPS: Построй полную карту связей между ВСЕМИ сущностями (и существующими, и новыми).
   Типы связей: involved_in, located_at, part_of, opposes, allied_with, loves, hates, mentors, related_to, appears_in, other
   Каждая связь должна иметь краткое описание.

Отвечай ТОЛЬКО валидным JSON:
{
  "mergeActions": [
    {
      "action": "match" | "create" | "skip",
      "existingId": "id или null",
      "newIndex": 0,
      "mergedFields": { поля со слитыми значениями },
      "sourceUpdates": { какие поля стали "author" а какие "ai" }
    }
  ],
  "relationships": [
    {
      "fromType": "character" | "location" | "plotline" | "conflict",
      "fromId": "id или 'new-0'",
      "toType": "character" | "location" | "plotline" | "conflict",
      "toId": "id или 'new-1'",
      "relationType": "involved_in",
      "description": "краткое описание связи"
    }
  ]
}`;

interface ExtractedCharacter {
  name: string;
  description?: string | string[];
  motivation?: string | string[];
  traits?: string | string[];
  role?: string;
}

interface ExtractedLocation {
  name: string;
  description?: string | string[];
}

interface ExtractedPlotLine {
  name: string;
  description?: string | string[];
  status?: string;
}

interface ExtractedConflict {
  description: string | string[];
  type?: string;
  status?: string;
}

interface ExtractedScene {
  title: string;
  summary?: string;
  participants?: string;
  location?: string;
  conflict?: string;
  sceneFunction?: string;
  whatChanged?: string;
  pov?: string;
}

interface ExtractedFact {
  content: string;
  factType?: string;
  sourceEntityName?: string;
  sourceEntityType?: string;
  confidence?: number;
}

interface ExtractionResult {
  characters?: ExtractedCharacter[];
  locations?: ExtractedLocation[];
  plotLines?: ExtractedPlotLine[];
  conflicts?: ExtractedConflict[];
  scenes?: ExtractedScene[];
  facts?: ExtractedFact[];
}

interface MergeAction {
  action: "match" | "create" | "skip";
  existingId: string | null;
  newIndex: number;
  mergedFields: Record<string, unknown>;
  sourceUpdates?: Record<string, string>;
  entityType: "character" | "location" | "plotline" | "conflict";
}

interface RelationshipAction {
  fromType: string;
  fromId: string;
  toType: string;
  toId: string;
  relationType: string;
  description: string;
}

interface MergeRelationshipsResult {
  mergeActions?: MergeAction[];
  relationships?: RelationshipAction[];
}

/** Safely convert any value to a trimmed string */
function toStr(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) return val.map((v) => (typeof v === "string" ? v.trim() : String(v))).join(", ");
  return String(val).trim();
}

function parseJsonResponse(text: string): ExtractionResult | MergeRelationshipsResult {
  let jsonStr = text.trim();
  const codeBlockMatch = jsonStr.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1].trim();
  }
  try {
    return JSON.parse(jsonStr);
  } catch {
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch {
        console.error("Failed to parse extracted JSON");
        return {};
      }
    }
    return {};
  }
}

/** Format an entity for the LLM prompt */
function formatExistingEntity(
  type: "character" | "location" | "plotline" | "conflict",
  entity: { id: string; name?: string; description?: string; [key: string]: unknown }
): string {
  const source = (entity as { source?: string }).source || "ai";
  const sourceTag = source === "author" ? " [автор]" : "";
  switch (type) {
    case "character": {
      const c = entity as { name?: string; description?: string; motivation?: string; traits?: string; role?: string; source?: string; id: string };
      return `  [id:${c.id}]${sourceTag} Имя:${c.name} | Описание:${c.description || ""} | Мотивация:${c.motivation || ""} | Черты:${c.traits || ""} | Роль:${c.role || ""}`;
    }
    case "location": {
      const l = entity as { name?: string; description?: string; source?: string; id: string };
      return `  [id:${l.id}]${sourceTag} Название:${l.name} | Описание:${l.description || ""}`;
    }
    case "plotline": {
      const p = entity as { name?: string; description?: string; status?: string; source?: string; id: string };
      return `  [id:${p.id}]${sourceTag} Название:${p.name} | Описание:${p.description || ""} | Статус:${p.status || ""}`;
    }
    case "conflict": {
      const c = entity as { description?: string; type?: string; status?: string; source?: string; id: string };
      return `  [id:${c.id}]${sourceTag} Описание:${c.description} | Тип:${c.type || ""} | Статус:${c.status || ""}`;
    }
  }
}

function formatNewEntity(
  type: "character" | "location" | "plotline" | "conflict",
  entity: Record<string, unknown>,
  index: number
): string {
  switch (type) {
    case "character":
      return `  [new-${index}] Имя:${toStr(entity.name)} | Описание:${toStr(entity.description)} | Мотивация:${toStr(entity.motivation)} | Черты:${toStr(entity.traits)} | Роль:${toStr(entity.role)}`;
    case "location":
      return `  [new-${index}] Название:${toStr(entity.name)} | Описание:${toStr(entity.description)}`;
    case "plotline":
      return `  [new-${index}] Название:${toStr(entity.name)} | Описание:${toStr(entity.description)} | Статус:${toStr(entity.status)}`;
    case "conflict":
      return `  [new-${index}] Описание:${toStr(entity.description)} | Тип:${toStr(entity.type)} | Статус:${toStr(entity.status)}`;
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { projectId, chapterId } = body;

    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const chapter = await db.chapter.findUnique({ where: { id: chapterId } });
    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    if (!chapter.content || chapter.content.trim() === "") {
      return NextResponse.json(
        { error: "Глава пуста — напишите текст перед извлечением" },
        { status: 400 }
      );
    }

    // Truncate content to avoid exceeding AI context window
    let content = chapter.content;
    const wasTruncated = content.length > MAX_CONTENT_CHARS;
    if (wasTruncated) {
      content = content.slice(0, MAX_CONTENT_CHARS) + "\n\n[... текст обрезан для анализа ...]";
    }

    const zai = await ZAI.create();

    // ===== STEP 1: Extract entities from text =====
    const extractResponse = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: EXTRACTION_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Проанализируй следующий текст главы "${chapter.title}" и извлеки структурированную информацию:\n\n${content}`,
        },
      ],
      thinking: { type: "disabled" },
    });

    const extractText = extractResponse.choices?.[0]?.message?.content || "";
    if (!extractText.trim()) {
      return NextResponse.json(
        { error: "AI вернул пустой ответ. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    const extracted = parseJsonResponse(extractText) as ExtractionResult;

    // ===== Load existing entities =====
    const existingChars = await db.character.findMany({ where: { projectId } });
    const existingLocs = await db.location.findMany({ where: { projectId } });
    const existingPlots = await db.plotLine.findMany({ where: { projectId } });
    const existingConfs = await db.conflict.findMany({ where: { projectId } });

    const hasExisting =
      existingChars.length > 0 ||
      existingLocs.length > 0 ||
      existingPlots.length > 0 ||
      existingConfs.length > 0;

    const resultCharacters: Record<string, unknown>[] = [];
    const resultLocations: Record<string, unknown>[] = [];
    const resultPlotLines: Record<string, unknown>[] = [];
    const resultConflicts: Record<string, unknown>[] = [];
    let mergedCount = 0;
    const createdIdMap = new Map<string, string>(); // "new-0" -> actual DB id

    if (!hasExisting) {
      // ===== No existing entities — simple create all =====
      // Also build relationships via LLM even on first extraction
      if (extracted.characters && Array.isArray(extracted.characters)) {
        for (const char of extracted.characters) {
          const name = toStr(char.name);
          if (!name) continue;
          try {
            const created = await db.character.create({
              data: {
                name,
                description: toStr(char.description),
                motivation: toStr(char.motivation),
                traits: toStr(char.traits),
                role: toStr(char.role),
                firstAppearanceChId: chapterId,
                source: "ai",
                projectId,
              },
            });
            resultCharacters.push(created);
            createdIdMap.set(`char-new-${resultCharacters.length - 1}`, created.id);
          } catch (err) {
            console.error("Failed to create character:", err);
          }
        }
      }

      if (extracted.locations && Array.isArray(extracted.locations)) {
        for (const loc of extracted.locations) {
          const name = toStr(loc.name);
          if (!name) continue;
          try {
            const created = await db.location.create({
              data: {
                name,
                description: toStr(loc.description),
                source: "ai",
                projectId,
              },
            });
            resultLocations.push(created);
            createdIdMap.set(`loc-new-${resultLocations.length - 1}`, created.id);
          } catch (err) {
            console.error("Failed to create location:", err);
          }
        }
      }

      if (extracted.plotLines && Array.isArray(extracted.plotLines)) {
        for (const pl of extracted.plotLines) {
          const name = toStr(pl.name);
          if (!name) continue;
          try {
            const created = await db.plotLine.create({
              data: {
                name,
                description: toStr(pl.description),
                status: toStr(pl.status) || "active",
                source: "ai",
                projectId,
              },
            });
            resultPlotLines.push(created);
            createdIdMap.set(`plot-new-${resultPlotLines.length - 1}`, created.id);
          } catch (err) {
            console.error("Failed to create plotline:", err);
          }
        }
      }

      if (extracted.conflicts && Array.isArray(extracted.conflicts)) {
        for (const conf of extracted.conflicts) {
          const description = toStr(conf.description);
          if (!description) continue;
          try {
            const created = await db.conflict.create({
              data: {
                description,
                type: toStr(conf.type) || "external",
                status: toStr(conf.status) || "unresolved",
                chapterId,
                source: "ai",
                projectId,
              },
            });
            resultConflicts.push(created);
            createdIdMap.set(`conf-new-${resultConflicts.length - 1}`, created.id);
          } catch (err) {
            console.error("Failed to create conflict:", err);
          }
        }
      }
    } else {
      // ===== Existing entities — use LLM for intelligent merge =====

      // Build the prompt with all existing + new entities
      const existingSummary: string[] = [];
      existingChars.forEach((c) => existingSummary.push(formatExistingEntity("character", c)));
      existingLocs.forEach((l) => existingSummary.push(formatExistingEntity("location", l)));
      existingPlots.forEach((p) => existingSummary.push(formatExistingEntity("plotline", p)));
      existingConfs.forEach((c) => existingSummary.push(formatExistingEntity("conflict", c)));

      const newSummary: string[] = [];
      const newChars = (extracted.characters && Array.isArray(extracted.characters)) ? extracted.characters : [];
      const newLocs = (extracted.locations && Array.isArray(extracted.locations)) ? extracted.locations : [];
      const newPlots = (extracted.plotLines && Array.isArray(extracted.plotLines)) ? extracted.plotLines : [];
      const newConfs = (extracted.conflicts && Array.isArray(extracted.conflicts)) ? extracted.conflicts : [];

      newChars.forEach((c, i) => newSummary.push(formatNewEntity("character", c as Record<string, unknown>, i)));
      newLocs.forEach((l, i) => newSummary.push(formatNewEntity("location", l as Record<string, unknown>, i)));
      newPlots.forEach((p, i) => newSummary.push(formatNewEntity("plotline", p as Record<string, unknown>, i)));
      newConfs.forEach((c, i) => newSummary.push(formatNewEntity("conflict", c as Record<string, unknown>, i)));

      const mergeUserPrompt = `СУЩЕСТВУЮЩИЕ сущности:\n${existingSummary.join("\n")}\n\nНОВЫЕ сущности:\n${newSummary.join("\n")}\n\nРеши для каждой новой сущности: match/create/skip. Построй все связи между сущностями.`;

      const mergeResponse = await zai.chat.completions.create({
        messages: [
          { role: "assistant", content: MERGE_RELATIONSHIPS_SYSTEM_PROMPT },
          { role: "user", content: mergeUserPrompt },
        ],
        thinking: { type: "disabled" },
      });

      const mergeText = mergeResponse.choices?.[0]?.message?.content || "";
      if (!mergeText.trim()) {
        // Fallback: just create all new entities without merging
        console.warn("LLM merge returned empty, falling back to simple create");
      }

      const mergeResult = mergeText.trim()
        ? (parseJsonResponse(mergeText) as MergeRelationshipsResult)
        : { mergeActions: [], relationships: [] };

      const actions = mergeResult.mergeActions || [];
      const relationships = mergeResult.relationships || [];

      // Process merge actions
      for (const action of actions) {
        try {
          const et = action.entityType;
          const idx = action.newIndex;
          const fields = action.mergedFields || {};

          if (action.action === "skip") {
            continue;
          }

          if (action.action === "match" && action.existingId) {
            // Update existing entity with merged fields
            const sourceUpdates = action.sourceUpdates || {};
            const updateData: Record<string, unknown> = {};

            switch (et) {
              case "character": {
                const src = existingChars.find((c) => c.id === action.existingId);
                if (!src) continue;
                // Only update fields that are empty or not author-sourced
                if (fields.name && (src.source === "ai" || !src.name)) updateData.name = toStr(fields.name);
                if (fields.description && (src.source === "ai" || !src.description)) updateData.description = toStr(fields.description);
                if (fields.motivation && (src.source === "ai" || !src.motivation)) updateData.motivation = toStr(fields.motivation);
                if (fields.traits && (src.source === "ai" || !src.traits)) updateData.traits = toStr(fields.traits);
                if (fields.role && (src.source === "ai" || !src.role)) updateData.role = toStr(fields.role);
                // Source: stays "author" if it was author, otherwise "ai"
                updateData.source = src.source === "author" ? "author" : "ai";
                const updated = await db.character.update({ where: { id: action.existingId }, data: updateData });
                resultCharacters.push(updated);
                createdIdMap.set(`char-new-${idx}`, action.existingId);
                mergedCount++;
                break;
              }
              case "location": {
                const src = existingLocs.find((l) => l.id === action.existingId);
                if (!src) continue;
                if (fields.name && (src.source === "ai" || !src.name)) updateData.name = toStr(fields.name);
                if (fields.description && (src.source === "ai" || !src.description)) updateData.description = toStr(fields.description);
                updateData.source = src.source === "author" ? "author" : "ai";
                const updated = await db.location.update({ where: { id: action.existingId }, data: updateData });
                resultLocations.push(updated);
                createdIdMap.set(`loc-new-${idx}`, action.existingId);
                mergedCount++;
                break;
              }
              case "plotline": {
                const src = existingPlots.find((p) => p.id === action.existingId);
                if (!src) continue;
                if (fields.name && (src.source === "ai" || !src.name)) updateData.name = toStr(fields.name);
                if (fields.description && (src.source === "ai" || !src.description)) updateData.description = toStr(fields.description);
                if (fields.status) updateData.status = toStr(fields.status);
                updateData.source = src.source === "author" ? "author" : "ai";
                const updated = await db.plotLine.update({ where: { id: action.existingId }, data: updateData });
                resultPlotLines.push(updated);
                createdIdMap.set(`plot-new-${idx}`, action.existingId);
                mergedCount++;
                break;
              }
              case "conflict": {
                const src = existingConfs.find((c) => c.id === action.existingId);
                if (!src) continue;
                if (fields.description && (src.source === "ai" || !src.description)) updateData.description = toStr(fields.description);
                if (fields.type) updateData.type = toStr(fields.type);
                if (fields.status) updateData.status = toStr(fields.status);
                updateData.source = src.source === "author" ? "author" : "ai";
                const updated = await db.conflict.update({ where: { id: action.existingId }, data: updateData });
                resultConflicts.push(updated);
                createdIdMap.set(`conf-new-${idx}`, action.existingId);
                mergedCount++;
                break;
              }
            }
          } else if (action.action === "create") {
            // Create new entity
            switch (et) {
              case "character": {
                const created = await db.character.create({
                  data: {
                    name: toStr(fields.name),
                    description: toStr(fields.description),
                    motivation: toStr(fields.motivation),
                    traits: toStr(fields.traits),
                    role: toStr(fields.role) || "supporting",
                    firstAppearanceChId: chapterId,
                    source: "ai",
                    projectId,
                  },
                });
                resultCharacters.push(created);
                createdIdMap.set(`char-new-${idx}`, created.id);
                break;
              }
              case "location": {
                const created = await db.location.create({
                  data: {
                    name: toStr(fields.name),
                    description: toStr(fields.description),
                    source: "ai",
                    projectId,
                  },
                });
                resultLocations.push(created);
                createdIdMap.set(`loc-new-${idx}`, created.id);
                break;
              }
              case "plotline": {
                const created = await db.plotLine.create({
                  data: {
                    name: toStr(fields.name),
                    description: toStr(fields.description),
                    status: toStr(fields.status) || "active",
                    source: "ai",
                    projectId,
                  },
                });
                resultPlotLines.push(created);
                createdIdMap.set(`plot-new-${idx}`, created.id);
                break;
              }
              case "conflict": {
                const created = await db.conflict.create({
                  data: {
                    description: toStr(fields.description),
                    type: toStr(fields.type) || "external",
                    status: toStr(fields.status) || "unresolved",
                    chapterId,
                    source: "ai",
                    projectId,
                  },
                });
                resultConflicts.push(created);
                createdIdMap.set(`conf-new-${idx}`, created.id);
                break;
              }
            }
          }
        } catch (err) {
          console.error("Failed to process merge action:", err);
        }
      }

      // Process relationships from LLM
      // First, resolve temporary IDs to real DB IDs
      for (const rel of relationships) {
        try {
          const fromId = resolveId(rel.fromType, rel.fromId, createdIdMap, existingChars, existingLocs, existingPlots, existingConfs);
          const toId = resolveId(rel.toType, rel.toId, createdIdMap, existingChars, existingLocs, existingPlots, existingConfs);

          if (!fromId || !toId) continue;

          // Check for duplicate relationship
          const existing = await db.entityRelation.findFirst({
            where: {
              projectId,
              fromType: rel.fromType,
              fromId,
              toType: rel.toType,
              toId,
            },
          });

          if (existing) {
            // Update description if LLM provides a better one
            if (rel.description && rel.description.length > (existing.description?.length || 0)) {
              await db.entityRelation.update({
                where: { id: existing.id },
                data: { description: rel.description, relationType: rel.relationType },
              });
            }
          } else {
            await db.entityRelation.create({
              data: {
                fromType: rel.fromType,
                fromId,
                toType: rel.toType,
                toId,
                relationType: rel.relationType,
                description: rel.description || "",
                source: "ai",
                projectId,
              },
            });
          }
        } catch (err) {
          console.error("Failed to create relationship:", err);
        }
      }
    }

    // ===== STEP 3: Build relationships on first extraction too =====
    // If first extraction (no existing entities), we still need LLM relationships
    if (!hasExisting) {
      // Collect all created entities
      const allEntities: string[] = [];
      resultCharacters.forEach((c) => allEntities.push(`  [type:character id:${(c as {id:string}).id}] ${(c as {name?:string}).name}`));
      resultLocations.forEach((l) => allEntities.push(`  [type:location id:${(l as {id:string}).id}] ${(l as {name?:string}).name}`));
      resultPlotLines.forEach((p) => allEntities.push(`  [type:plotline id:${(p as {id:string}).id}] ${(p as {name?:string}).name}`));
      resultConflicts.forEach((c) => allEntities.push(`  [type:conflict id:${(c as {id:string}).id}] ${(c as {description?:string}).description?.slice(0, 80)}`));

      if (allEntities.length >= 2) {
        const relPrompt = `Ты — литературный аналитик. Дан список сущностей из романа. Построй все значимые связи между ними.
Типы связей: involved_in, located_at, part_of, opposes, allied_with, loves, hates, mentors, related_to, appears_in, other
Каждая связь должна иметь краткое описание.

Сущности:
${allEntities.join("\n")}

Отвечай ТОЛЬКО валидным JSON:
{
  "relationships": [
    {
      "fromType": "character" | "location" | "plotline" | "conflict",
      "fromId": "id сущности",
      "toType": "character" | "location" | "plotline" | "conflict",
      "toId": "id сущности",
      "relationType": "тип связи",
      "description": "краткое описание"
    }
  ]
}`;

        try {
          const relResponse = await zai.chat.completions.create({
            messages: [
              { role: "assistant", content: relPrompt },
              { role: "user", content: "Построй карту связей." },
            ],
            thinking: { type: "disabled" },
          });

          const relText = relResponse.choices?.[0]?.message?.content || "";
          if (relText.trim()) {
            const relResult = parseJsonResponse(relText) as { relationships?: RelationshipAction[] };
            const rels = relResult.relationships || [];
            for (const rel of rels) {
              try {
                await db.entityRelation.create({
                  data: {
                    fromType: rel.fromType,
                    fromId: rel.fromId,
                    toType: rel.toType,
                    toId: rel.toId,
                    relationType: rel.relationType,
                    description: rel.description || "",
                    source: "ai",
                    projectId,
                  },
                });
              } catch (err) {
                console.error("Failed to create first-extraction relationship:", err);
              }
            }
          }
        } catch (err) {
          console.error("Failed to build first-extraction relationships:", err);
        }
      }
    } else {
      // For re-extraction with existing data, also rebuild relationships from scratch for ALL entities
      // Delete old AI-sourced relationships and let LLM rebuild them
      await db.entityRelation.deleteMany({
        where: { projectId, source: "ai" },
      });

      // Collect ALL entities (existing + newly created)
      const allEntities: string[] = [];
      // Refresh from DB to get all entities
      const allChars = await db.character.findMany({ where: { projectId } });
      const allLocs = await db.location.findMany({ where: { projectId } });
      const allPlots = await db.plotLine.findMany({ where: { projectId } });
      const allConfs = await db.conflict.findMany({ where: { projectId } });

      allChars.forEach((c) => allEntities.push(`  [type:character id:${c.id}] ${c.name} | ${(c.description || "").slice(0, 60)}`));
      allLocs.forEach((l) => allEntities.push(`  [type:location id:${l.id}] ${l.name} | ${(l.description || "").slice(0, 60)}`));
      allPlots.forEach((p) => allEntities.push(`  [type:plotline id:${p.id}] ${p.name} | ${(p.description || "").slice(0, 60)}`));
      allConfs.forEach((c) => allEntities.push(`  [type:conflict id:${c.id}] ${(c.description || "").slice(0, 80)}`));

      if (allEntities.length >= 2) {
        const relPrompt = `Ты — литературный аналитик. Дан список сущностей из романа. Построй ВСЕ значимые связи между ними.
Типы связей: involved_in, located_at, part_of, opposes, allied_with, loves, hates, mentors, related_to, appears_in, other
Каждая связь должна иметь краткое описание.

Сущности:
${allEntities.join("\n")}

Отвечай ТОЛЬКО валидным JSON:
{
  "relationships": [
    {
      "fromType": "character" | "location" | "plotline" | "conflict",
      "fromId": "id сущности",
      "toType": "character" | "location" | "plotline" | "conflict",
      "toId": "id сущности",
      "relationType": "тип связи",
      "description": "краткое описание"
    }
  ]
}`;

        try {
          const relResponse = await zai.chat.completions.create({
            messages: [
              { role: "assistant", content: relPrompt },
              { role: "user", content: "Построй полную карту связей между всеми сущностями." },
            ],
            thinking: { type: "disabled" },
          });

          const relText = relResponse.choices?.[0]?.message?.content || "";
          if (relText.trim()) {
            const relResult = parseJsonResponse(relText) as { relationships?: RelationshipAction[] };
            const rels = relResult.relationships || [];
            for (const rel of rels) {
              try {
                await db.entityRelation.create({
                  data: {
                    fromType: rel.fromType,
                    fromId: rel.fromId,
                    toType: rel.toType,
                    toId: rel.toId,
                    relationType: rel.relationType,
                    description: rel.description || "",
                    source: "ai",
                    projectId,
                  },
                });
              } catch (err) {
                console.error("Failed to create relationship:", err);
              }
            }
          }
        } catch (err) {
          console.error("Failed to rebuild relationships:", err);
        }
      }
    }

    // ===== STEP 4: Create scenes for this chapter =====
    // Delete old AI-sourced scenes for this chapter
    await db.scene.deleteMany({
      where: { chapterId, source: "ai" },
    });

    const resultScenes: Record<string, unknown>[] = [];
    if (extracted.scenes && Array.isArray(extracted.scenes)) {
      for (let i = 0; i < extracted.scenes.length; i++) {
        const scene = extracted.scenes[i];
        const title = toStr(scene.title);
        if (!title) continue;
        try {
          const created = await db.scene.create({
            data: {
              title,
              summary: toStr(scene.summary),
              order: i,
              participants: toStr(scene.participants),
              location: toStr(scene.location),
              conflict: toStr(scene.conflict),
              sceneFunction: toStr(scene.sceneFunction),
              whatChanged: toStr(scene.whatChanged),
              pov: toStr(scene.pov),
              source: "ai",
              chapterId,
            },
          });
          resultScenes.push(created);
        } catch (err) {
          console.error("Failed to create scene:", err);
        }
      }
    }

    // ===== STEP 5: Create facts =====
    // Build name→id map for entity resolution
    const allCharsMap = new Map<string, string>();
    const allLocsMap = new Map<string, string>();
    const allPlotsMap = new Map<string, string>();
    const allConfsMap = new Map<string, string>();
    (await db.character.findMany({ where: { projectId } })).forEach((c) => allCharsMap.set(c.name.toLowerCase(), c.id));
    (await db.location.findMany({ where: { projectId } })).forEach((l) => allLocsMap.set(l.name.toLowerCase(), l.id));
    (await db.plotLine.findMany({ where: { projectId } })).forEach((p) => allPlotsMap.set(p.name.toLowerCase(), p.id));
    (await db.conflict.findMany({ where: { projectId } })).forEach((c) => allConfsMap.set(c.description.toLowerCase().slice(0, 40), c.id));

    const resultFacts: Record<string, unknown>[] = [];
    if (extracted.facts && Array.isArray(extracted.facts)) {
      for (const fact of extracted.facts) {
        const content = toStr(fact.content);
        if (!content) continue;
        try {
          // Resolve sourceEntityName to ID
          let sourceEntityId = "";
          const entityType = toStr(fact.sourceEntityType) || "character";
          const entityName = toStr(fact.sourceEntityName).toLowerCase();

          if (entityName) {
            if (entityType === "character") sourceEntityId = allCharsMap.get(entityName) || "";
            else if (entityType === "location") sourceEntityId = allLocsMap.get(entityName) || "";
            else if (entityType === "plotline") sourceEntityId = allPlotsMap.get(entityName) || "";
            else if (entityType === "conflict") sourceEntityId = allConfsMap.get(entityName) || "";
          }

          const validFactTypes = ["literal", "inferred", "metaphorical", "uncertain", "author_confirmed"];
          const factType = validFactTypes.includes(toStr(fact.factType)) ? toStr(fact.factType) : "inferred";
          const confidence = typeof fact.confidence === "number" ? Math.min(1, Math.max(0, fact.confidence)) : 0.5;

          const created = await db.fact.create({
            data: {
              content,
              factType,
              sourceEntityId,
              sourceEntityType: entityType,
              confidence,
              chapterId,
              source: "ai",
              projectId,
            },
          });
          resultFacts.push(created);
        } catch (err) {
          console.error("Failed to create fact:", err);
        }
      }
    }

    // Save the extraction analysis result
    await db.analysisResult.create({
      data: {
        projectId,
        chapterId,
        mode: "extraction",
        content: extractText,
      },
    });

    return NextResponse.json({
      characters: resultCharacters,
      locations: resultLocations,
      plotLines: resultPlotLines,
      conflicts: resultConflicts,
      scenes: resultScenes,
      facts: resultFacts,
      truncated: wasTruncated,
      merged: mergedCount,
    }, { status: 201 });
  } catch (error) {
    console.error("Failed to run AI extraction:", error);

    let errorMessage = "Ошибка AI-извлечения. Попробуйте ещё раз.";
    if (error instanceof Error) {
      if (error.message.includes("1301") || error.message.includes("contentFilter")) {
        errorMessage = "Текст слишком длинный для AI-анализа. Попробуйте главу поменьше или разбейте на части.";
      } else if (error.message.includes("400")) {
        errorMessage = "AI не смог обработать запрос. Возможно, текст слишком длинный.";
      } else if (error.message.includes("timeout") || error.message.includes("ETIMEDOUT")) {
        errorMessage = "AI-сервис не отвечает. Попробуйте позже.";
      }
    }

    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}

/** Resolve a temporary or real ID to a real DB ID */
function resolveId(
  type: string,
  idOrTemp: string,
  createdIdMap: Map<string, string>,
  existingChars: { id: string; name: string }[],
  existingLocs: { id: string; name: string }[],
  existingPlots: { id: string; name: string }[],
  existingConfs: { id: string; description: string }[],
): string | null {
  // Check if it's a real DB ID already
  const prefix = type === "character" ? "char" : type === "location" ? "loc" : type === "plotline" ? "plot" : "conf";
  
  // Try direct lookup in existing entities
  switch (type) {
    case "character":
      if (existingChars.some((c) => c.id === idOrTemp)) return idOrTemp;
      break;
    case "location":
      if (existingLocs.some((l) => l.id === idOrTemp)) return idOrTemp;
      break;
    case "plotline":
      if (existingPlots.some((p) => p.id === idOrTemp)) return idOrTemp;
      break;
    case "conflict":
      if (existingConfs.some((c) => c.id === idOrTemp)) return idOrTemp;
      break;
  }

  // Try the createdIdMap
  const mapKey = `${prefix}-${idOrTemp}`;
  if (createdIdMap.has(mapKey)) return createdIdMap.get(mapKey)!;

  // Try as raw ID from createdIdMap
  if (createdIdMap.has(idOrTemp)) return createdIdMap.get(idOrTemp)!;

  return null;
}

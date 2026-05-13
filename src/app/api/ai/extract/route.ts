import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import ZAI from "z-ai-web-dev-sdk";

const MAX_CONTENT_CHARS = 12000; // ~3000 tokens - safe limit for AI context

const EXTRACTION_SYSTEM_PROMPT =
  "Ты — литературный аналитик. Прочитай текст и извлеки структурированную информацию в формате JSON. Найди: 1) Персонажей (имя, описание, мотивация, черты характера как строка через запятую, роль: protagonist/antagonist/supporting/minor) 2) Локации (название, описание) 3) Сюжетные линии (название, описание, статус: active/resolved/abandoned) 4) Конфликты (описание, тип: internal/external/interpersonal, статус: resolved/unresolved). Все строковые поля должны быть строками, а не массивами. Отвечай ТОЛЬКО валидным JSON: {\"characters\": [...], \"locations\": [...], \"plotLines\": [...], \"conflicts\": [...]}";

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

interface ExtractionResult {
  characters?: ExtractedCharacter[];
  locations?: ExtractedLocation[];
  plotLines?: ExtractedPlotLine[];
  conflicts?: ExtractedConflict[];
}

/** Safely convert any value to a trimmed string */
function toStr(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) return val.map((v) => (typeof v === "string" ? v.trim() : String(v))).join(", ");
  return String(val).trim();
}

// --- Dedup/merge helpers ---

type ExistingNamed = { id: string; name: string; description?: string };

function findMatchingByName(name: string, existing: ExistingNamed[]): ExistingNamed | null {
  const normalized = name.toLowerCase().trim();
  return existing.find((e) => e.name.toLowerCase().trim() === normalized) || null;
}

type ExistingConflict = { id: string; description: string; status?: string };

function findSimilarConflict(
  desc: string,
  existing: ExistingConflict[]
): ExistingConflict | null {
  const words = new Set(
    desc
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
  if (words.size === 0) return null;
  for (const e of existing) {
    const eWords = new Set(
      e.description
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3)
    );
    if (eWords.size === 0) continue;
    const intersection = [...words].filter((w) => eWords.has(w));
    const similarity = intersection.length / Math.max(words.size, eWords.size, 1);
    if (similarity > 0.6) return e;
  }
  return null;
}

function parseExtractionResponse(text: string): ExtractionResult {
  // Try to extract JSON from the response, handling potential markdown code blocks
  let jsonStr = text.trim();

  // Remove markdown code block wrapper if present
  const codeBlockMatch = jsonStr.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1].trim();
  }

  try {
    return JSON.parse(jsonStr);
  } catch {
    // Try to find JSON object in the text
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

    const response = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: EXTRACTION_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Проанализируй следующий текст главы "${chapter.title}" и извлеки структурированную информацию:\n\n${content}`,
        },
      ],
      thinking: { type: "disabled" },
    });

    const responseText = response.choices?.[0]?.message?.content || "";

    if (!responseText.trim()) {
      return NextResponse.json(
        { error: "AI вернул пустой ответ. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    const extracted = parseExtractionResponse(responseText);

    // Load existing entities for dedup/merge
    const existingChars = await db.character.findMany({ where: { projectId } });
    const existingLocs = await db.location.findMany({ where: { projectId } });
    const existingPlots = await db.plotLine.findMany({ where: { projectId } });
    const existingConfs = await db.conflict.findMany({ where: { projectId } });

    // Create or merge records in the database for each extracted entity
    const createdCharacters = [];
    const createdLocations = [];
    const createdPlotLines = [];
    const createdConflicts = [];
    let mergedCount = 0;

    // Characters — match by name (case-insensitive), merge by filling empty fields only
    if (extracted.characters && Array.isArray(extracted.characters)) {
      for (const char of extracted.characters) {
        const name = toStr(char.name);
        if (!name) continue;
        try {
          const existing = findMatchingByName(name, existingChars);
          if (existing) {
            // Merge: only fill fields that are currently empty
            const character = await db.character.update({
              where: { id: existing.id },
              data: {
                ...(!existing.description && char.description ? { description: toStr(char.description) } : {}),
                ...(!existing.motivation && char.motivation ? { motivation: toStr(char.motivation) } : {}),
                ...(!existing.traits && char.traits ? { traits: toStr(char.traits) } : {}),
                ...(!existing.role && char.role ? { role: toStr(char.role) } : {}),
              },
            });
            createdCharacters.push(character);
            mergedCount++;
          } else {
            // Create new
            const character = await db.character.create({
              data: {
                name,
                description: toStr(char.description),
                motivation: toStr(char.motivation),
                traits: toStr(char.traits),
                role: toStr(char.role),
                firstAppearanceChId: chapterId,
                projectId,
              },
            });
            createdCharacters.push(character);
            existingChars.push(character); // Add to local list for further dedup within this extraction
          }
        } catch (err) {
          console.error("Failed to create/update extracted character:", err);
        }
      }
    }

    // Locations — match by name (case-insensitive), merge description only if empty
    if (extracted.locations && Array.isArray(extracted.locations)) {
      for (const loc of extracted.locations) {
        const name = toStr(loc.name);
        if (!name) continue;
        try {
          const existing = findMatchingByName(name, existingLocs);
          if (existing) {
            const location = await db.location.update({
              where: { id: existing.id },
              data: {
                ...(!existing.description && loc.description ? { description: toStr(loc.description) } : {}),
              },
            });
            createdLocations.push(location);
            mergedCount++;
          } else {
            const location = await db.location.create({
              data: {
                name,
                description: toStr(loc.description),
                projectId,
              },
            });
            createdLocations.push(location);
            existingLocs.push(location);
          }
        } catch (err) {
          console.error("Failed to create/update extracted location:", err);
        }
      }
    }

    // Plot lines — match by name (case-insensitive), merge description only if empty, update status
    if (extracted.plotLines && Array.isArray(extracted.plotLines)) {
      for (const pl of extracted.plotLines) {
        const name = toStr(pl.name);
        if (!name) continue;
        try {
          const existing = findMatchingByName(name, existingPlots);
          if (existing) {
            const plotLine = await db.plotLine.update({
              where: { id: existing.id },
              data: {
                ...(!existing.description && pl.description ? { description: toStr(pl.description) } : {}),
                ...(pl.status ? { status: toStr(pl.status) } : {}),
              },
            });
            createdPlotLines.push(plotLine);
            mergedCount++;
          } else {
            const plotLine = await db.plotLine.create({
              data: {
                name,
                description: toStr(pl.description),
                status: toStr(pl.status) || "active",
                projectId,
              },
            });
            createdPlotLines.push(plotLine);
            existingPlots.push(plotLine);
          }
        } catch (err) {
          console.error("Failed to create/update extracted plot line:", err);
        }
      }
    }

    // Conflicts — match by description similarity (>60% word overlap), update status if similar
    if (extracted.conflicts && Array.isArray(extracted.conflicts)) {
      for (const conf of extracted.conflicts) {
        const description = toStr(conf.description);
        if (!description) continue;
        try {
          const existing = findSimilarConflict(description, existingConfs);
          if (existing) {
            const conflict = await db.conflict.update({
              where: { id: existing.id },
              data: {
                ...(conf.status ? { status: toStr(conf.status) } : {}),
              },
            });
            createdConflicts.push(conflict);
            mergedCount++;
          } else {
            const conflict = await db.conflict.create({
              data: {
                description,
                type: toStr(conf.type) || "external",
                status: toStr(conf.status) || "unresolved",
                chapterId,
                projectId,
              },
            });
            createdConflicts.push(conflict);
            existingConfs.push(conflict);
          }
        } catch (err) {
          console.error("Failed to create/update extracted conflict:", err);
        }
      }
    }

    // Save the extraction analysis result
    await db.analysisResult.create({
      data: {
        projectId,
        chapterId,
        mode: "extraction",
        content: responseText,
      },
    });

    return NextResponse.json({
      characters: createdCharacters,
      locations: createdLocations,
      plotLines: createdPlotLines,
      conflicts: createdConflicts,
      truncated: wasTruncated,
      merged: mergedCount,
    }, { status: 201 });
  } catch (error) {
    console.error("Failed to run AI extraction:", error);

    // Extract meaningful error message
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

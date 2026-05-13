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

    // Create records in the database for each extracted entity
    const createdCharacters = [];
    const createdLocations = [];
    const createdPlotLines = [];
    const createdConflicts = [];

    // Create characters
    if (extracted.characters && Array.isArray(extracted.characters)) {
      for (const char of extracted.characters) {
        const name = toStr(char.name);
        if (!name) continue;
        try {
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
        } catch (err) {
          console.error("Failed to create extracted character:", err);
        }
      }
    }

    // Create locations
    if (extracted.locations && Array.isArray(extracted.locations)) {
      for (const loc of extracted.locations) {
        const name = toStr(loc.name);
        if (!name) continue;
        try {
          const location = await db.location.create({
            data: {
              name,
              description: toStr(loc.description),
              projectId,
            },
          });
          createdLocations.push(location);
        } catch (err) {
          console.error("Failed to create extracted location:", err);
        }
      }
    }

    // Create plot lines
    if (extracted.plotLines && Array.isArray(extracted.plotLines)) {
      for (const pl of extracted.plotLines) {
        const name = toStr(pl.name);
        if (!name) continue;
        try {
          const plotLine = await db.plotLine.create({
            data: {
              name,
              description: toStr(pl.description),
              status: toStr(pl.status) || "active",
              projectId,
            },
          });
          createdPlotLines.push(plotLine);
        } catch (err) {
          console.error("Failed to create extracted plot line:", err);
        }
      }
    }

    // Create conflicts
    if (extracted.conflicts && Array.isArray(extracted.conflicts)) {
      for (const conf of extracted.conflicts) {
        const description = toStr(conf.description);
        if (!description) continue;
        try {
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
        } catch (err) {
          console.error("Failed to create extracted conflict:", err);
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

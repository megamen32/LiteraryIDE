import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import ZAI from "z-ai-web-dev-sdk";

const EXTRACTION_SYSTEM_PROMPT =
  "Ты — литературный аналитик. Прочитай текст и извлеки структурированную информацию в формате JSON. Найди: 1) Персонажей (имя, описание, мотивация, черты характера, роль) 2) Локации (название, описание) 3) Сюжетные линии (название, описание, статус) 4) Конфликты (описание, тип: internal/external/interpersonal, статус: resolved/unresolved). Отвечай ТОЛЬКО валидным JSON: {\"characters\": [...], \"locations\": [...], \"plotLines\": [...], \"conflicts\": [...]}";

interface ExtractedCharacter {
  name: string;
  description?: string;
  motivation?: string;
  traits?: string;
  role?: string;
}

interface ExtractedLocation {
  name: string;
  description?: string;
}

interface ExtractedPlotLine {
  name: string;
  description?: string;
  status?: string;
}

interface ExtractedConflict {
  description: string;
  type?: string;
  status?: string;
}

interface ExtractionResult {
  characters?: ExtractedCharacter[];
  locations?: ExtractedLocation[];
  plotLines?: ExtractedPlotLine[];
  conflicts?: ExtractedConflict[];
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
        { error: "Chapter has no content to extract from" },
        { status: 400 }
      );
    }

    const zai = await ZAI.create();

    const response = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: EXTRACTION_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Проанализируй следующий текст главы "${chapter.title}" и извлеки структурированную информацию:\n\n${chapter.content}`,
        },
      ],
      thinking: { type: "disabled" },
    });

    const responseText = response.choices?.[0]?.message?.content || "";
    const extracted = parseExtractionResponse(responseText);

    // Create records in the database for each extracted entity
    const createdCharacters = [];
    const createdLocations = [];
    const createdPlotLines = [];
    const createdConflicts = [];

    // Create characters
    if (extracted.characters && Array.isArray(extracted.characters)) {
      for (const char of extracted.characters) {
        if (char.name && char.name.trim()) {
          try {
            const character = await db.character.create({
              data: {
                name: char.name.trim(),
                description: char.description?.trim() || "",
                motivation: char.motivation?.trim() || "",
                traits: char.traits?.trim() || "",
                role: char.role?.trim() || "",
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
    }

    // Create locations
    if (extracted.locations && Array.isArray(extracted.locations)) {
      for (const loc of extracted.locations) {
        if (loc.name && loc.name.trim()) {
          try {
            const location = await db.location.create({
              data: {
                name: loc.name.trim(),
                description: loc.description?.trim() || "",
                projectId,
              },
            });
            createdLocations.push(location);
          } catch (err) {
            console.error("Failed to create extracted location:", err);
          }
        }
      }
    }

    // Create plot lines
    if (extracted.plotLines && Array.isArray(extracted.plotLines)) {
      for (const pl of extracted.plotLines) {
        if (pl.name && pl.name.trim()) {
          try {
            const plotLine = await db.plotLine.create({
              data: {
                name: pl.name.trim(),
                description: pl.description?.trim() || "",
                status: pl.status || "active",
                projectId,
              },
            });
            createdPlotLines.push(plotLine);
          } catch (err) {
            console.error("Failed to create extracted plot line:", err);
          }
        }
      }
    }

    // Create conflicts
    if (extracted.conflicts && Array.isArray(extracted.conflicts)) {
      for (const conf of extracted.conflicts) {
        if (conf.description && conf.description.trim()) {
          try {
            const conflict = await db.conflict.create({
              data: {
                description: conf.description.trim(),
                type: conf.type || "external",
                status: conf.status || "unresolved",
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
    }, { status: 201 });
  } catch (error) {
    console.error("Failed to run AI extraction:", error);
    return NextResponse.json({ error: "Failed to run AI extraction" }, { status: 500 });
  }
}

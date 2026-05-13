import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import ZAI from "z-ai-web-dev-sdk";

const MAX_CONTENT_CHARS = 12000;
const MAX_TOTAL_CHARS = 40000; // total budget for all chapter text in prompt

/** Safely convert any value to a trimmed string */
function toStr(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) return val.map((v) => (typeof v === "string" ? v.trim() : String(v))).join(", ");
  return String(val).trim();
}

/** Parse JSON from LLM response, handling code blocks and partial JSON */
function parseJsonResponse<T>(text: string): T {
  let jsonStr = text.trim();
  const codeBlockMatch = jsonStr.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    jsonStr = codeBlockMatch[1].trim();
  }
  try {
    return JSON.parse(jsonStr) as T;
  } catch {
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]) as T;
      } catch {
        console.error("Failed to parse extracted JSON");
        return {} as T;
      }
    }
    return {} as T;
  }
}

// --- LLM interfaces ---

interface LLMContradiction {
  description: string;
  type: string; // factual, chronological, motivational, psychological, world, plot, style, editorial
  severity: string; // critical, warning, info
  entityIds: string[]; // entity IDs involved
  chapterIds: string[]; // chapter IDs where found
}

interface LLMFact {
  content: string;
  factType: string; // literal, inferred, metaphorical, uncertain
  sourceEntityId: string;
  sourceEntityType: string; // character, location, plotline, conflict
  confidence: number; // 0.0-1.0
  chapterId: string;
}

interface ContradictionAnalysisResult {
  contradictions: LLMContradiction[];
  facts: LLMFact[];
}

// --- System prompt ---

const CONTRADICTION_SYSTEM_PROMPT = `Ты — редактор-аналитик литературных произведений. Твоя задача — найти ВСЕ противоречия в тексте романа и извлечь ключевые факты.

Покажи, где роман врёт сам себе.

Ищи следующие типы противоречий:

1. **ФАКТИЧЕСКИЕ** (factual) — противоречия в фактах: возраст, цвет глаз, имена, даты, расстояния, родственные связи, внешность, количество объектов. Например: в главе 1 герою 25 лет, а в главе 5 — 30, и прошло всего полгода.

2. **ХРОНОЛОГИЧЕСКИЕ** (chronological) — невозможный порядок событий, ошибочные длительности, несовместимые даты. Например: герой прибывает в город до того, как отправился в путь; или события трёх дней умещаются в один вечер.

3. **МОТИВАЦИОННЫЕ** (motivational) — персонаж действует вопреки своей мотивации без объяснённой точки перелома. Например: трусливый герой внезапно бросается в бой без внутренней трансформации.

4. **ПСИХОЛОГИЧЕСКИЕ** (psychological) — эмоциональная реакция не соответствует накопленному опыту персонажа. Например: персонаж, переживший гибель близких, равнодушно наблюдает смерть нового друга.

5. **МИРОВЫЕ** (world) — нарушены правила магии, технологии, политики или физики мира. Например: в мире без электричества персонаж включает радиоприёмник.

6. **СЮЖЕТНЫЕ** (plot) — текст обещает что-то, но забывает это закрыть; или сюжетная линия исчезает без разрешения. Например: загадочный предмет из первой главы больше никогда не упоминается.

7. **СТИЛЕВЫЕ** (style) — голос персонажа резко меняется без причины; регистр повествования скачет. Например: персонаж-крестьянин вдруг говорит академическим языком.

8. **РЕДАКТУРСКИЕ** (editorial) — сцена повторяется, не двигает конфликт, перегружена экспозицией, нарушает ритм. Например: одна и та же ссора описана дважды почти одинаково.

Для каждого противоречия укажи:
- description: чёткое описание противоречия (где именно, что не сходится)
- type: один из — factual, chronological, motivational, psychological, world, plot, style, editorial
- severity: critical (ломает сюжет), warning (заметно внимательному читателю), info (мелкая шероховатость)
- entityIds: массив ID сущностей (персонажей, локаций, сюжетных линий, конфликтов), к которым относится противоречие
- chapterIds: массив ID глав, где обнаружено противоречие

Также извлеки КЛЮЧЕВЫЕ ФАКТЫ из текста:
- Описание персонажей (возраст, внешность, прошлое, способности)
- Свойства локаций (размер, расположение, особенности)
- Правила мира (как работает магия, технологии, законы)
- События таймлайна (когда что произошло, длительности)
- Важные числовые данные (расстояния, количества, даты)

Для каждого факта укажи:
- content: текст факта
- factType: literal (прямо сказано в тексте), inferred (логически выведено), metaphorical (метафора, не буквальный факт), uncertain (сомнительный факт)
- sourceEntityId: ID сущности, к которой относится факт
- sourceEntityType: character, location, plotline, conflict
- confidence: от 0.0 до 1.0 — насколько ты уверен в этом факте
- chapterId: ID главы, откуда извлечён факт

ВАЖНО:
- Не придумывай противоречия, которых нет. Указывай только реальные нестыковки.
- Если сомневаешься — поставь severity: "info" и confidence ниже.
- Факты должны быть конкретными, не размытыми.
- Все строковые поля — строки, не массивы.

Отвечай ТОЛЬКО валидным JSON:
{
  "contradictions": [
    {
      "description": "...",
      "type": "factual|chronological|motivational|psychological|world|plot|style|editorial",
      "severity": "critical|warning|info",
      "entityIds": ["id1", "id2"],
      "chapterIds": ["chId1", "chId2"]
    }
  ],
  "facts": [
    {
      "content": "...",
      "factType": "literal|inferred|metaphorical|uncertain",
      "sourceEntityId": "entityId",
      "sourceEntityType": "character|location|plotline|conflict",
      "confidence": 0.9,
      "chapterId": "chId"
    }
  ]
}`;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { projectId } = body;

    if (!projectId) {
      return NextResponse.json({ error: "projectId обязателен" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Проект не найден" }, { status: 404 });
    }

    // Load all project data
    const chapters = await db.chapter.findMany({
      where: { projectId },
      orderBy: { order: "asc" },
    });

    const characters = await db.character.findMany({ where: { projectId } });
    const locations = await db.location.findMany({ where: { projectId } });
    const plotLines = await db.plotLine.findMany({ where: { projectId } });
    const conflicts = await db.conflict.findMany({ where: { projectId } });
    const existingFacts = await db.fact.findMany({ where: { projectId } });

    if (chapters.length === 0) {
      return NextResponse.json(
        { error: "В проекте нет глав — добавьте текст перед анализом" },
        { status: 400 }
      );
    }

    // Build the user prompt with all data
    // Strategy: if total content is too large, aggregate summaries instead of full text
    const entitySummary: string[] = [];

    // Characters
    if (characters.length > 0) {
      entitySummary.push("=== ПЕРСОНАЖИ ===");
      for (const c of characters) {
        entitySummary.push(
          `[id:${c.id}] Имя: ${c.name} | Описание: ${c.description || ""} | Мотивация: ${c.motivation || ""} | Черты: ${c.traits || ""} | Роль: ${c.role || ""}`
        );
      }
    }

    // Locations
    if (locations.length > 0) {
      entitySummary.push("\n=== ЛОКАЦИИ ===");
      for (const l of locations) {
        entitySummary.push(`[id:${l.id}] Название: ${l.name} | Описание: ${l.description || ""}`);
      }
    }

    // Plot lines
    if (plotLines.length > 0) {
      entitySummary.push("\n=== СЮЖЕТНЫЕ ЛИНИИ ===");
      for (const p of plotLines) {
        entitySummary.push(`[id:${p.id}] Название: ${p.name} | Описание: ${p.description || ""} | Статус: ${p.status || ""}`);
      }
    }

    // Conflicts
    if (conflicts.length > 0) {
      entitySummary.push("\n=== КОНФЛИКТЫ ===");
      for (const cf of conflicts) {
        entitySummary.push(`[id:${cf.id}] Описание: ${cf.description} | Тип: ${cf.type || ""} | Статус: ${cf.status || ""}`);
      }
    }

    // Existing facts (for context — helps LLM spot contradictions with previously extracted facts)
    if (existingFacts.length > 0) {
      entitySummary.push("\n=== РАНЕЕ ИЗВЛЕЧЁННЫЕ ФАКТЫ ===");
      for (const f of existingFacts) {
        if (f.source === "author") {
          entitySummary.push(`[id:${f.id}][автор] ${f.content} (тип: ${f.factType}, сущность: ${f.sourceEntityType}:${f.sourceEntityId}, уверенность: ${f.confidence})`);
        }
      }
    }

    // Chapter text — aggregate with truncation strategy
    const chapterTexts: string[] = [];
    chapterTexts.push("\n=== ТЕКСТ ГЛАВ ===");

    const totalContentLength = chapters.reduce((sum, ch) => sum + (ch.content?.length || 0), 0);

    if (totalContentLength <= MAX_TOTAL_CHARS) {
      // All chapters fit — include full text (truncated per chapter to MAX_CONTENT_CHARS)
      for (const ch of chapters) {
        let content = ch.content || "";
        if (content.length > MAX_CONTENT_CHARS) {
          content = content.slice(0, MAX_CONTENT_CHARS) + "\n[... текст обрезан ...]";
        }
        chapterTexts.push(`--- ГЛАВА [id:${ch.id}] "${ch.title}" (порядок: ${ch.order}) ---\n${content}`);
      }
    } else {
      // Too much text — use smart aggregation
      // First chapters: full text (up to limit), remaining: first N chars as summary
      let budget = MAX_TOTAL_CHARS;
      for (const ch of chapters) {
        const content = ch.content || "";
        if (budget > MAX_TOTAL_CHARS * 0.6) {
          // Still have budget — include more text
          const allowedLen = Math.min(MAX_CONTENT_CHARS, Math.floor(budget / Math.max(1, chapters.length - chapterTexts.length)));
          const truncated = content.length > allowedLen
            ? content.slice(0, allowedLen) + "\n[... обрезано ...]"
            : content;
          chapterTexts.push(`--- ГЛАВА [id:${ch.id}] "${ch.title}" (порядок: ${ch.order}) ---\n${truncated}`);
          budget -= truncated.length;
        } else {
          // Running low on budget — just give a short excerpt
          const excerptLen = Math.min(800, content.length);
          const excerpt = content.length > excerptLen
            ? content.slice(0, excerptLen) + " [...]"
            : content;
          chapterTexts.push(`--- ГЛАВА [id:${ch.id}] "${ch.title}" (порядок: ${ch.order}) [КОРОТКАЯ ВЫДЕРЖКА] ---\n${excerpt}`);
          budget -= excerpt.length;
        }
      }
    }

    const userPrompt = `Проанализируй следующий роман и найди ВСЕ противоречия. Также извлеки ключевые факты.

${entitySummary.join("\n")}

${chapterTexts.join("\n\n")}

Найди противоречия и извлеки факты. Отвечай ТОЛЬКО валидным JSON.`;

    const zai = await ZAI.create();

    const analysisResponse = await zai.chat.completions.create({
      messages: [
        { role: "assistant", content: CONTRADICTION_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      thinking: { type: "disabled" },
    });

    const responseText = analysisResponse.choices?.[0]?.message?.content || "";
    if (!responseText.trim()) {
      return NextResponse.json(
        { error: "AI вернул пустой ответ. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    const analysis = parseJsonResponse<ContradictionAnalysisResult>(responseText);

    // Validate and normalize LLM output
    const rawContradictions = Array.isArray(analysis.contradictions) ? analysis.contradictions : [];
    const rawFacts = Array.isArray(analysis.facts) ? analysis.facts : [];

    // Build a set of valid entity IDs and chapter IDs for validation
    const validEntityIds = new Set([
      ...characters.map((c) => c.id),
      ...locations.map((l) => l.id),
      ...plotLines.map((p) => p.id),
      ...conflicts.map((c) => c.id),
    ]);
    const validChapterIds = new Set(chapters.map((ch) => ch.id));

    // Validate contradiction types and severity
    const validTypes = new Set(["factual", "chronological", "motivational", "psychological", "world", "plot", "style", "editorial"]);
    const validSeverities = new Set(["critical", "warning", "info"]);
    const validFactTypes = new Set(["literal", "inferred", "metaphorical", "uncertain"]);
    const validEntityTypes = new Set(["character", "location", "plotline", "conflict"]);

    // --- Delete old AI-sourced contradictions and facts ---
    await db.contradiction.deleteMany({
      where: { projectId, source: "ai" },
    });
    await db.fact.deleteMany({
      where: { projectId, source: "ai" },
    });

    // --- Create Contradiction records ---
    const createdContradictions = [];
    for (const raw of rawContradictions) {
      const description = toStr(raw.description);
      if (!description) continue;

      const type = validTypes.has(toStr(raw.type)) ? toStr(raw.type) : "factual";
      const severity = validSeverities.has(toStr(raw.severity)) ? toStr(raw.severity) : "warning";

      // Filter entityIds and chapterIds to only valid ones
      const entityIdsArr = Array.isArray(raw.entityIds) ? raw.entityIds : [];
      const chapterIdsArr = Array.isArray(raw.chapterIds) ? raw.chapterIds : [];

      const validEntityIdsInContradiction = entityIdsArr
        .map((id) => toStr(id))
        .filter((id) => validEntityIds.has(id));
      const validChapterIdsInContradiction = chapterIdsArr
        .map((id) => toStr(id))
        .filter((id) => validChapterIds.has(id));

      try {
        const created = await db.contradiction.create({
          data: {
            description,
            type,
            severity,
            status: "open",
            entityIds: validEntityIdsInContradiction.join(","),
            chapterIds: validChapterIdsInContradiction.join(","),
            source: "ai",
            projectId,
          },
        });
        createdContradictions.push(created);
      } catch (err) {
        console.error("Failed to create contradiction:", err);
      }
    }

    // --- Create Fact records ---
    const createdFacts = [];
    for (const raw of rawFacts) {
      const content = toStr(raw.content);
      if (!content) continue;

      const factType = validFactTypes.has(toStr(raw.factType)) ? toStr(raw.factType) : "inferred";
      const sourceEntityId = toStr(raw.sourceEntityId);
      const sourceEntityType = validEntityTypes.has(toStr(raw.sourceEntityType)) ? toStr(raw.sourceEntityType) : "";
      const confidence = typeof raw.confidence === "number"
        ? Math.min(1.0, Math.max(0.0, raw.confidence))
        : 0.5;

      // Validate chapterId
      let chapterId: string | null = null;
      const rawChapterId = toStr(raw.chapterId);
      if (rawChapterId && validChapterIds.has(rawChapterId)) {
        chapterId = rawChapterId;
      }

      // Only include sourceEntityId if it's a valid entity
      const finalSourceEntityId = validEntityIds.has(sourceEntityId) ? sourceEntityId : "";

      try {
        const created = await db.fact.create({
          data: {
            content,
            factType,
            sourceEntityId: finalSourceEntityId,
            sourceEntityType,
            confidence,
            chapterId,
            source: "ai",
            projectId,
          },
        });
        createdFacts.push(created);
      } catch (err) {
        console.error("Failed to create fact:", err);
      }
    }

    return NextResponse.json({
      contradictions: createdContradictions,
      facts: createdFacts,
    }, { status: 201 });
  } catch (error) {
    console.error("Failed to run AI contradiction analysis:", error);

    let errorMessage = "Ошибка AI-анализа противоречий. Попробуйте ещё раз.";
    if (error instanceof Error) {
      if (error.message.includes("1301") || error.message.includes("contentFilter")) {
        errorMessage = "Текст слишком длинный для AI-анализа. Попробуйте проект с меньшим объёмом текста.";
      } else if (error.message.includes("400")) {
        errorMessage = "AI не смог обработать запрос. Возможно, текст слишком длинный.";
      } else if (error.message.includes("timeout") || error.message.includes("ETIMEDOUT")) {
        errorMessage = "AI-сервис не отвечает. Попробуйте позже.";
      }
    }

    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}

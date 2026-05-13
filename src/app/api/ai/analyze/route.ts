import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import ZAI from "z-ai-web-dev-sdk";

const MAX_CONTENT_CHARS = 12000; // ~3000 tokens - safe limit for AI context

// Built-in system prompts as fallback
const BUILT_IN_PROMPTS: Record<string, string> = {
  beauty:
    "Ты — редактор, который находит красоту в тексте. Твоя задача — отметить самые яркие, сильные и красивые места в тексте. Что работает? Где автор нашёл точное слово, живой образ, неожиданный поворот? Будь щедр на похвалу, но честен. Отвечай на русском языке. Формат: нумерованный список с цитатами из текста и пояснениями.",
  conflict:
    "Ты — редактор, который анализирует драматическое напряжение. Твоя задача — найти, где конфликт провисает, где нет ставки, где драма теряет силу. Где автор упустил возможность обострить? Где слишком спокойно? Указывай конкретные места. Отвечай на русском языке. Формат: нумерованный список с цитатами и конкретными замечаниями.",
  motivation:
    "Ты — редактор, который следит за психологической достоверностью персонажей. Твоя задача — найти, где персонаж предаёт собственную мотивацию, действует не в своём характере, или его поступок ничем не обоснован. Где внутренний мир не convincing? Отвечай на русском языке. Формат: нумерованный список с цитатами и анализом мотивации.",
  value:
    "Ты — редактор, который оценивает функциональность каждой сцены. Твоя задача — найти сцены и фрагменты, которые ничего не меняют в сюжете, не раскрывают персонажей и не двигают историю вперёд. Если сцена ничего не делает — скажи: удали или сделай больно. Отвечай на русском языке. Формат: нумерованный список с цитатами и вердиктами.",
  devil_advocate:
    "Ты — Адвокат дьявола в редакционной коллегии. Тебе даны отзывы четырёх других редакторов: по красоте, конфликту, мотивации и ценности. Твоя задача — спорить с ними, находить где они ошибаются, где перегибают, и собрать итоговое взвешенное резюме. Ты не согласен ни с кем полностью. Отвечай на русском языке. Формат: сначала спор с каждым редактором, потом итоговый вердикт.",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { projectId, chapterId, mode, systemPrompt: overridePrompt } = body;

    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }

    if (!mode) {
      return NextResponse.json({ error: "mode is required" }, { status: 400 });
    }

    if (mode === "extraction") {
      return NextResponse.json(
        { error: "Use /api/ai/extract for extraction mode" },
        { status: 400 }
      );
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Resolve system prompt: override > DB lookup > built-in
    let systemPrompt = overridePrompt || "";

    if (!systemPrompt) {
      // Try to find in DB (custom mode)
      const dbMode = await db.editorialMode.findUnique({ where: { id: mode } });
      if (dbMode) {
        systemPrompt = dbMode.systemPrompt;
      } else {
        // Try built-in
        systemPrompt = BUILT_IN_PROMPTS[mode] || "";
      }
    }

    if (!systemPrompt) {
      return NextResponse.json(
        { error: `Неизвестный режим анализа: ${mode}` },
        { status: 400 }
      );
    }

    const zai = await ZAI.create();
    let analysisContent = "";

    // Check if this is a devil_advocate-style mode (synthesizes previous analyses)
    const isDevilAdvocate = mode === "devil_advocate" ||
      systemPrompt.includes("Адвокат дьявола") ||
      systemPrompt.includes("спорить с ними");

    if (isDevilAdvocate) {
      // Synthesize all previous analyses for this chapter/project
      const previousAnalyses = await db.analysisResult.findMany({
        where: {
          projectId,
          chapterId: chapterId || null,
          mode: { not: "extraction" },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      });

      // Filter to only non-devil-advocate analyses
      const nonSynthesis = previousAnalyses.filter((a) => {
        if (a.mode === "devil_advocate") return false;
        // Check if it's a custom mode that's synthesis-like
        if (a.mode !== "beauty" && a.mode !== "conflict" && a.mode !== "motivation" && a.mode !== "value") {
          // For custom modes, check if it's not the same as current mode
          if (a.mode === mode) return false;
        }
        return true;
      });

      if (nonSynthesis.length === 0) {
        return NextResponse.json(
          { error: "Сначала запустите анализы других редакторов" },
          { status: 400 }
        );
      }

      const analysesSummary = nonSynthesis
        .map((a) => {
          // Resolve mode name
          let modeLabel = a.mode;
          if (BUILT_IN_PROMPTS[a.mode]) {
            const labels: Record<string, string> = {
              beauty: "Красота",
              conflict: "Конфликт",
              motivation: "Мотивация",
              value: "Ценность",
            };
            modeLabel = labels[a.mode] || a.mode;
          }
          return `=== Анализ "${modeLabel}" ===\n${a.content}`;
        })
        .join("\n\n");

      const response = await zai.chat.completions.create({
        messages: [
          { role: "assistant", content: systemPrompt },
          {
            role: "user",
            content: `Вот отзывы редакторов по тексту:\n\n${analysesSummary}`,
          },
        ],
        thinking: { type: "disabled" },
      });

      analysisContent = response.choices?.[0]?.message?.content || "";
    } else {
      // Regular analysis mode — analyze chapter text
      if (!chapterId) {
        return NextResponse.json(
          { error: "chapterId is required for this analysis mode" },
          { status: 400 }
        );
      }

      const chapter = await db.chapter.findUnique({
        where: { id: chapterId },
      });

      if (!chapter) {
        return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
      }

      if (!chapter.content || chapter.content.trim() === "") {
        return NextResponse.json(
          { error: "Глава пуста — напишите текст перед анализом" },
          { status: 400 }
        );
      }

      // Truncate content to avoid exceeding AI context window
      let content = chapter.content;
      if (content.length > MAX_CONTENT_CHARS) {
        content = content.slice(0, MAX_CONTENT_CHARS) + "\n\n[... текст обрезан для анализа ...]";
      }

      const response = await zai.chat.completions.create({
        messages: [
          { role: "assistant", content: systemPrompt },
          {
            role: "user",
            content: `Проанализируй следующий текст главы "${chapter.title}":\n\n${content}`,
          },
        ],
        thinking: { type: "disabled" },
      });

      analysisContent = response.choices?.[0]?.message?.content || "";
    }

    if (!analysisContent.trim()) {
      return NextResponse.json(
        { error: "AI вернул пустой ответ. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    // Save the analysis result
    const analysisResult = await db.analysisResult.create({
      data: {
        projectId,
        chapterId: chapterId || null,
        mode,
        content: analysisContent,
      },
    });

    return NextResponse.json(analysisResult, { status: 201 });
  } catch (error) {
    console.error("Failed to run AI analysis:", error);

    let errorMessage = "Ошибка AI-анализа. Попробуйте ещё раз.";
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

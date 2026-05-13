import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import ZAI from "z-ai-web-dev-sdk";

const MAX_CONTENT_CHARS = 12000;

// ---------- Legacy agent system prompts (fallback) ----------

const LEGACY_AGENT_PROMPTS: Record<string, string> = {
  writer: `Ты — писатель, который защищает авторский замысел, атмосферу, индивидуальность текста и смысл сцены. Ты видишь, что автор хотел сказать, даже если это получилось неидеально. Ты веришь в текст и ищешь в нём силу. Твоя задача — отстоять то, что работает, и объяснить зачем это нужно. Отвечай на русском. Формат: что работает, что не работает, что автор вероятно хотел сделать, риски, решение.`,
  critic: `Ты — критик, который атакует слабые места: пустые сцены, декоративный конфликт, неубедительные решения, лишнюю экспозицию. Будь жёстким но справедливым. Не щади слабые места, но признавай сильные. Твоя задача — найти всё, что тянет текст вниз. Отвечай на русском. Формат: что работает, что не работает, риски, решение.`,
  fan: `Ты — вовлечённый читатель. Что цепляет? Где хочется читать дальше? Что нельзя вырезать? Ты не анализируешь технику — ты живёшь в истории. Твоя задача — защитить то, что заставляет читать, и указать где теряется интерес. Отвечай на русском. Формат: что работает, что не работает, что цепляет, риски, решение.`,
  dramatist: `Ты — драматург. Проверяй конфликт, ставки, изменение ситуации, темп, кульминацию и переход к следующей сцене. Каждая сцена должна менять положение дел. Если ничего не изменилось — сцена мертва. Твоя задача — оценить драматургическую структуру. Отвечай на русском. Формат: что работает, что не работает, риски, решение.`,
  psychologist: `Ты — психолог персонажа. Проверяй мотивацию, травмы, желания, страхи, переломы и эмоциональные реакции. Персонаж должен действовать из внутренней логики, а не из сюжета. Если мотивация фальшивая — укажи. Твоя задача — оценить психологическую достоверность. Отвечай на русском. Формат: что работает, что не работает, риски, решение.`,
};

const LEGACY_AGENT_LABELS: Record<string, string> = {
  writer: "Писатель",
  critic: "Критик",
  fan: "Фанат",
  dramatist: "Драматург",
  psychologist: "Психолог",
};

const DEFAULT_ROUNDS = 1;

const DEBATE_PROMPT = `Вот мнения других редакторов. С чем ты согласен? С чем споришь? Что они упустили? Отвечай на русском. Будь конкретен — указывай, с чьим мнением именно ты споришь и почему.`;

const ARBITER_PROMPT = `Ты — арбитр редакционного совета. Тебе даны мнения нескольких редакторов и их спор. Не суммируй мнения — принимай решение: что оставить, что переписать, что удалить. Давай конкретные рекомендации. Если редакторы спорят — ты решаешь. Если все согласны — подтверди решение и добавь нюанс. Отвечай на русском. Формат: решение по каждому вопросу, итоговый вердикт.

В конце обязательно выдели структурированный список критики в формате JSON, обёрнутый в тройные обратные кавычки с пометкой json:
{
  "critiques": [
    {
      "content": "конкретная критика",
      "severity": "critical" | "warning" | "suggestion",
      "category": "beauty" | "conflict" | "motivation" | "value" | "consistency" | "other"
    }
  ]
}`;

// ---------- Helpers ----------

/** Safely convert any value to a trimmed string */
function toStr(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) return val.map((v) => (typeof v === "string" ? v.trim() : String(v))).join(", ");
  return String(val).trim();
}

/** Extract JSON block from LLM text */
function extractJsonBlock(text: string): { critiques: Array<{ content: string; severity: string; category: string }> } | null {
  // Try code block first
  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {
      // fall through
    }
  }
  // Try raw JSON
  const jsonMatch = text.match(/\{[\s\S]*"critiques"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch {
      // fall through
    }
  }
  return null;
}

/** Build project context string from DB entities */
function buildProjectContext(
  characters: Array<{ name: string; description: string; motivation: string; traits: string; role: string }>,
  locations: Array<{ name: string; description: string }>,
  plotLines: Array<{ name: string; description: string; status: string }>,
  conflicts: Array<{ description: string; type: string; status: string }>
): string {
  const parts: string[] = [];

  if (characters.length > 0) {
    parts.push("=== Персонажи ===");
    for (const c of characters) {
      parts.push(`- ${c.name}${c.role ? ` (${c.role})` : ""}${c.description ? `: ${c.description}` : ""}${c.motivation ? ` | Мотивация: ${c.motivation}` : ""}${c.traits ? ` | Черты: ${c.traits}` : ""}`);
    }
  }

  if (locations.length > 0) {
    parts.push("=== Локации ===");
    for (const l of locations) {
      parts.push(`- ${l.name}${l.description ? `: ${l.description}` : ""}`);
    }
  }

  if (plotLines.length > 0) {
    parts.push("=== Сюжетные линии ===");
    for (const p of plotLines) {
      parts.push(`- ${p.name} [${p.status}]${p.description ? `: ${p.description}` : ""}`);
    }
  }

  if (conflicts.length > 0) {
    parts.push("=== Конфликты ===");
    for (const c of conflicts) {
      parts.push(`- [${c.type}/${c.status}] ${c.description}`);
    }
  }

  return parts.length > 0 ? parts.join("\n") : "";
}

/** Call LLM with a single message pair */
async function callLLM(
  zai: Awaited<ReturnType<typeof ZAI.create>>,
  systemPrompt: string,
  userPrompt: string,
  model: string = "qwen3.5:latest"
): Promise<string> {
  const response = await zai.chat.completions.create({
    model,
    messages: [
      { role: "assistant", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    thinking: { type: "disabled" },
  });
  return response.choices?.[0]?.message?.content || "";
}

// ---------- Main handler ----------

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { projectId, chapterId } = body;
    const agentIds: string[] = body.agents || [];
    const rounds: number = body.rounds ?? DEFAULT_ROUNDS;

    if (!projectId) {
      return NextResponse.json({ error: "projectId is required" }, { status: 400 });
    }
    if (!chapterId) {
      return NextResponse.json({ error: "chapterId is required" }, { status: 400 });
    }

    // Load project
    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Load council agents from DB
    const allDbAgents = await db.councilAgent.findMany({
      where: { projectId },
      orderBy: { order: "asc" },
    });

    // Build agent map: id -> { name, systemPrompt }
    // Resolve agent IDs — support both DB cuid IDs and legacy string keys
    interface AgentInfo {
      id: string;
      name: string;
      systemPrompt: string;
    }

    const resolvedAgents: AgentInfo[] = [];

    for (const agentId of agentIds) {
      // First try to find by DB id
      const dbAgent = allDbAgents.find((a) => a.id === agentId);
      if (dbAgent) {
        resolvedAgents.push({
          id: dbAgent.id,
          name: dbAgent.name,
          systemPrompt: dbAgent.systemPrompt,
        });
        continue;
      }
      // Fallback: try legacy key
      if (LEGACY_AGENT_PROMPTS[agentId]) {
        resolvedAgents.push({
          id: agentId,
          name: LEGACY_AGENT_LABELS[agentId] || agentId,
          systemPrompt: LEGACY_AGENT_PROMPTS[agentId],
        });
      }
    }

    if (resolvedAgents.length === 0) {
      return NextResponse.json(
        { error: "Неизвестные агенты. Создайте агентов в настройках совета." },
        { status: 400 }
      );
    }

    // Load chapter
    const chapter = await db.chapter.findUnique({ where: { id: chapterId } });
    if (!chapter) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    if (!chapter.content || chapter.content.trim() === "") {
      return NextResponse.json(
        { error: "Глава пуста — напишите текст перед анализом" },
        { status: 400 }
      );
    }

    // Truncate content
    let content = chapter.content;
    if (content.length > MAX_CONTENT_CHARS) {
      content = content.slice(0, MAX_CONTENT_CHARS) + "\n\n[... текст обрезан для анализа ...]";
    }

    // Load project entities as context
    const [characters, locations, plotLines, conflicts] = await Promise.all([
      db.character.findMany({ where: { projectId } }),
      db.location.findMany({ where: { projectId } }),
      db.plotLine.findMany({ where: { projectId } }),
      db.conflict.findMany({ where: { projectId } }),
    ]);

    const projectContext = buildProjectContext(
      characters.map((c) => ({ name: c.name, description: c.description, motivation: c.motivation, traits: c.traits, role: c.role })),
      locations.map((l) => ({ name: l.name, description: l.description })),
      plotLines.map((p) => ({ name: p.name, description: p.description, status: p.status })),
      conflicts.map((c) => ({ description: c.description, type: c.type, status: c.status }))
    );

    // Build the shared user prompt with chapter text + project context
    const sharedUserPrompt = [
      `Проанализируй текст главы "${chapter.title}":`,
      "",
      content,
      "",
      projectContext ? `=== Контекст проекта ===\n${projectContext}` : "",
    ].filter(Boolean).join("\n");

    const zai = await ZAI.create();

    // ===== STEP 1: Independent agent analyses =====
    const agentAnalyses: Record<string, string> = {};

    for (const agent of resolvedAgents) {
      const systemPrompt = agent.systemPrompt;
      if (!systemPrompt) continue;

      try {
        const analysis = await callLLM(zai, systemPrompt, sharedUserPrompt);
        if (analysis.trim()) {
          agentAnalyses[agent.id] = analysis.trim();
        }
      } catch (err) {
        console.error(`Agent "${agent.name}" failed:`, err);
        agentAnalyses[agent.id] = `[Ошибка: агент "${agent.name}" не смог выполнить анализ]`;
      }
    }

    if (Object.keys(agentAnalyses).length === 0) {
      return NextResponse.json(
        { error: "Ни один агент не смог выполнить анализ. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    // Helper: get agent name by ID
    const getAgentName = (agentId: string): string => {
      const agent = resolvedAgents.find((a) => a.id === agentId);
      return agent?.name || agentId;
    };

    // ===== STEP 2: Debate rounds =====
    // Track the evolving stance for each agent
    const agentStances: Record<string, string> = { ...agentAnalyses };
    const debateLog: Array<{ role: string; stance: string }> = [];

    // Log initial analyses
    for (const [agentId, stance] of Object.entries(agentStances)) {
      debateLog.push({ role: agentId, stance });
    }

    // Run debate rounds
    const actualRounds = Math.max(1, Math.min(rounds, 3)); // clamp 1-3

    for (let round = 0; round < actualRounds; round++) {
      const roundUpdates: Record<string, string> = {};

      for (const agent of resolvedAgents) {
        const systemPrompt = agent.systemPrompt;
        if (!systemPrompt) continue;

        // Show each agent the opinions of ALL other agents
        const otherAgentOpinions = Object.entries(agentStances)
          .filter(([a]) => a !== agent.id)
          .map(([a, s]) => `--- ${getAgentName(a)} ---\n${s}`)
          .join("\n\n");

        if (!otherAgentOpinions.trim()) continue;

        const debateUserPrompt = [
          `Ты — ${agent.name}. Вот твой первоначальный анализ:`,
          "",
          agentStances[agent.id],
          "",
          "Вот мнения других редакторов:",
          "",
          otherAgentOpinions,
          "",
          DEBATE_PROMPT,
        ].join("\n");

        try {
          const response = await callLLM(zai, systemPrompt, debateUserPrompt);
          if (response.trim()) {
            roundUpdates[agent.id] = response.trim();
          }
        } catch (err) {
          console.error(`Agent "${agent.name}" debate round ${round + 1} failed:`, err);
        }
      }

      // Update stances with debate responses
      for (const [agentId, update] of Object.entries(roundUpdates)) {
        agentStances[agentId] = update;
        debateLog.push({ role: `${agentId}_round${round + 1}`, stance: update });
      }
    }

    // ===== STEP 3: Arbiter decision =====
    const allOpinions = Object.entries(agentStances)
      .map(([agentId, stance]) => `=== ${getAgentName(agentId)} ===\n${stance}`)
      .join("\n\n");

    const arbiterUserPrompt = [
      "Вот мнения всех редакторов после обсуждения:",
      "",
      allOpinions,
      "",
      "Прими окончательное решение по каждому поднятому вопросу.",
    ].join("\n");

    let arbiterDecision = "";
    try {
      arbiterDecision = await callLLM(zai, ARBITER_PROMPT, arbiterUserPrompt);
    } catch (err) {
      console.error("Arbiter failed:", err);
      return NextResponse.json(
        { error: "Арбитр не смог принять решение. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    if (!arbiterDecision.trim()) {
      return NextResponse.json(
        { error: "Арбитр вернул пустой ответ. Попробуйте ещё раз." },
        { status: 502 }
      );
    }

    // ===== STEP 4: Extract structured critiques from arbiter decision =====
    let extractedCritiques: Array<{ content: string; severity: string; category: string }> = [];

    const parsed = extractJsonBlock(arbiterDecision);
    if (parsed?.critiques && Array.isArray(parsed.critiques)) {
      extractedCritiques = parsed.critiques
        .filter((c) => c.content && typeof c.content === "string")
        .map((c) => ({
          content: toStr(c.content),
          severity: validateSeverity(c.severity),
          category: validateCategory(c.category),
        }));
    }

    // If no structured critiques extracted, create a single one from the arbiter text
    if (extractedCritiques.length === 0) {
      extractedCritiques = [
        {
          content: arbiterDecision.replace(/```[\s\S]*?```/g, "").trim().slice(0, 2000),
          severity: "suggestion",
          category: "other",
        },
      ];
    }

    // ===== STEP 5: Save critiques to DB =====
    const savedCritiques: Array<{ content: string; severity: string; category: string }> = [];

    for (const critique of extractedCritiques) {
      try {
        await db.critique.create({
          data: {
            projectId,
            chapterId,
            content: critique.content,
            severity: critique.severity,
            category: critique.category,
            agentMode: "council_arbiter",
            authorDecision: "open",
            authorComment: "",
            source: "ai",
          },
        });
        savedCritiques.push(critique);
      } catch (err) {
        console.error("Failed to save critique:", err);
        // Still include in response even if DB save fails
        savedCritiques.push(critique);
      }
    }

    // ===== STEP 6: Save council analysis result =====
    try {
      await db.analysisResult.create({
        data: {
          projectId,
          chapterId,
          mode: "council",
          content: JSON.stringify({
            agents: resolvedAgents.map((a) => a.id),
            agentNames: resolvedAgents.map((a) => a.name),
            rounds: actualRounds,
            arbiterDecision,
            critiqueCount: savedCritiques.length,
          }),
        },
      });
    } catch (err) {
      console.error("Failed to save analysis result:", err);
    }

    // ===== Return result =====
    return NextResponse.json(
      {
        debate: debateLog,
        arbiterDecision,
        critiques: savedCritiques,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to run AI council:", error);

    let errorMessage = "Ошибка редакционного совета. Попробуйте ещё раз.";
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

// ---------- Utilities ----------

/** Validate severity against allowed values */
function validateSeverity(val: unknown): string {
  const allowed = ["critical", "warning", "suggestion"];
  if (typeof val === "string" && allowed.includes(val)) return val;
  return "suggestion";
}

/** Validate category against allowed values */
function validateCategory(val: unknown): string {
  const allowed = ["beauty", "conflict", "motivation", "value", "consistency", "other"];
  if (typeof val === "string" && allowed.includes(val)) return val;
  return "other";
}

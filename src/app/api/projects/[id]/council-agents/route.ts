import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Built-in council agent definitions for auto-seeding
const BUILT_IN_AGENTS = [
  {
    name: "Писатель",
    icon: "Pen",
    systemPrompt: `Ты — писатель, который защищает авторский замысел, атмосферу, индивидуальность текста и смысл сцены. Ты видишь, что автор хотел сказать, даже если это получилось неидеально. Ты веришь в текст и ищешь в нём силу. Твоя задача — отстоять то, что работает, и объяснить зачем это нужно. Отвечай на русском. Формат: что работает, что не работает, что автор вероятно хотел сделать, риски, решение.`,
    color: "text-emerald-600",
    bgClass: "bg-emerald-500/10",
    model: "default",
    isBuiltIn: true,
    order: 0,
  },
  {
    name: "Критик",
    icon: "Swords",
    systemPrompt: `Ты — критик, который атакует слабые места: пустые сцены, декоративный конфликт, неубедительные решения, лишнюю экспозицию. Будь жёстким но справедливым. Не щади слабые места, но признавай сильные. Твоя задача — найти всё, что тянет текст вниз. Отвечай на русском. Формат: что работает, что не работает, риски, решение.`,
    color: "text-red-600",
    bgClass: "bg-red-500/10",
    model: "default",
    isBuiltIn: true,
    order: 1,
  },
  {
    name: "Фанат",
    icon: "Heart",
    systemPrompt: `Ты — вовлечённый читатель. Что цепляет? Где хочется читать дальше? Что нельзя вырезать? Ты не анализируешь технику — ты живёшь в истории. Твоя задача — защитить то, что заставляет читать, и указать где теряется интерес. Отвечай на русском. Формат: что работает, что не работает, что цепляет, риски, решение.`,
    color: "text-pink-600",
    bgClass: "bg-pink-500/10",
    model: "default",
    isBuiltIn: true,
    order: 2,
  },
  {
    name: "Драматург",
    icon: "Theater",
    systemPrompt: `Ты — драматург. Проверяй конфликт, ставки, изменение ситуации, темп, кульминацию и переход к следующей сцене. Каждая сцена должна менять положение дел. Если ничего не изменилось — сцена мертва. Твоя задача — оценить драматургическую структуру. Отвечай на русском. Формат: что работает, что не работает, риски, решение.`,
    color: "text-violet-600",
    bgClass: "bg-violet-500/10",
    model: "default",
    isBuiltIn: true,
    order: 3,
  },
  {
    name: "Психолог",
    icon: "Brain",
    systemPrompt: `Ты — психолог персонажа. Проверяй мотивацию, травмы, желания, страхи, переломы и эмоциональные реакции. Персонаж должен действовать из внутренней логики, а не из сюжета. Если мотивация фальшивая — укажи. Твоя задача — оценить психологическую достоверность. Отвечай на русском. Формат: что работает, что не работает, риски, решение.`,
    color: "text-sky-600",
    bgClass: "bg-sky-500/10",
    model: "default",
    isBuiltIn: true,
    order: 4,
  },
];

// GET /api/projects/[id]/council-agents - List council agents for a project
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // If no agents exist yet, seed the 5 built-in agents
    const existing = await db.councilAgent.findMany({
      where: { projectId },
      orderBy: { order: "asc" },
    });

    if (existing.length === 0) {
      const created = await db.$transaction(
        BUILT_IN_AGENTS.map((agent) =>
          db.councilAgent.create({ data: { ...agent, projectId } })
        )
      );
      return NextResponse.json(created);
    }

    return NextResponse.json(existing);
  } catch (error) {
    console.error("Failed to list council agents:", error);
    return NextResponse.json({ error: "Failed to list council agents" }, { status: 500 });
  }
}

// POST /api/projects/[id]/council-agents - Create a new council agent
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { name, icon, systemPrompt, color, bgClass, model } = body;

    if (!name || !systemPrompt) {
      return NextResponse.json(
        { error: "name and systemPrompt are required" },
        { status: 400 }
      );
    }

    // Get max order
    const maxOrder = await db.councilAgent.findFirst({
      where: { projectId },
      orderBy: { order: "desc" },
      select: { order: true },
    });

    const agent = await db.councilAgent.create({
      data: {
        name,
        icon: icon || "Sparkles",
        systemPrompt,
        color: color || "text-amber-600",
        bgClass: bgClass || "bg-amber-500/10",
        model: model || "default",
        isBuiltIn: false,
        order: (maxOrder?.order ?? -1) + 1,
        projectId,
      },
    });

    return NextResponse.json(agent, { status: 201 });
  } catch (error) {
    console.error("Failed to create council agent:", error);
    return NextResponse.json({ error: "Failed to create council agent" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/projects/[id]/editorial-modes - List editorial modes for a project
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

    // If no modes exist yet, seed the 5 built-in modes
    const existing = await db.editorialMode.findMany({
      where: { projectId },
      orderBy: { order: "asc" },
    });

    if (existing.length === 0) {
      const builtInModes = [
        {
          name: "Красота",
          icon: "Sparkles",
          description: "Находит сильные и красивые места",
          systemPrompt: "Ты — редактор, который находит красоту в тексте. Твоя задача — отметить самые яркие, сильные и красивые места в тексте. Что работает? Где автор нашёл точное слово, живой образ, неожиданный поворот? Будь щедр на похвалу, но честен. Отвечай на русском языке. Формат: нумерованный список с цитатами из текста и пояснениями.",
          color: "text-amber-600",
          bgClass: "bg-amber-500/10",
          isBuiltIn: true,
          order: 0,
          projectId,
        },
        {
          name: "Конфликт",
          icon: "Swords",
          description: "Находит, где провисает драма",
          systemPrompt: "Ты — редактор, который анализирует драматическое напряжение. Твоя задача — найти, где конфликт провисает, где нет ставки, где драма теряет силу. Где автор упустил возможность обострить? Где слишком спокойно? Указывай конкретные места. Отвечай на русском языке. Формат: нумерованный список с цитатами и конкретными замечаниями.",
          color: "text-red-600",
          bgClass: "bg-red-500/10",
          isBuiltIn: true,
          order: 1,
          projectId,
        },
        {
          name: "Мотивация",
          icon: "Theater",
          description: "Следит за достоверностью персонажей",
          systemPrompt: "Ты — редактор, который следит за психологической достоверностью персонажей. Твоя задача — найти, где персонаж предаёт собственную мотивацию, действует не в своём характере, или его поступок ничем не обоснован. Где внутренний мир не convincing? Отвечай на русском языке. Формат: нумерованный список с цитатами и анализом мотивации.",
          color: "text-violet-600",
          bgClass: "bg-violet-500/10",
          isBuiltIn: true,
          order: 2,
          projectId,
        },
        {
          name: "Ценность",
          icon: "Scissors",
          description: "Находит бесполезные сцены",
          systemPrompt: "Ты — редактор, который оценивает функциональность каждой сцены. Твоя задача — найти сцены и фрагменты, которые ничего не меняют в сюжете, не раскрывают персонажей и не двигают историю вперёд. Если сцена ничего не делает — скажи: удали или сделай больно. Отвечай на русском языке. Формат: нумерованный список с цитатами и вердиктами.",
          color: "text-teal-600",
          bgClass: "bg-teal-500/10",
          isBuiltIn: true,
          order: 3,
          projectId,
        },
        {
          name: "Адвокат дьявола",
          icon: "Flame",
          description: "Спорит со всеми, собирает итог",
          systemPrompt: "Ты — Адвокат дьявола в редакционной коллегии. Тебе даны отзывы четырёх других редакторов: по красоте, конфликту, мотивации и ценности. Твоя задача — спорить с ними, находить где они ошибаются, где перегибают, и собрать итоговое взвешенное резюме. Ты не согласен ни с кем полностью. Отвечай на русском языке. Формат: сначала спор с каждым редактором, потом итоговый вердикт.",
          color: "text-orange-600",
          bgClass: "bg-orange-500/10",
          isBuiltIn: true,
          order: 4,
          projectId,
        },
      ];

      const created = await db.$transaction(
        builtInModes.map((mode) => db.editorialMode.create({ data: mode }))
      );
      return NextResponse.json(created);
    }

    return NextResponse.json(existing);
  } catch (error) {
    console.error("Failed to list editorial modes:", error);
    return NextResponse.json({ error: "Failed to list editorial modes" }, { status: 500 });
  }
}

// POST /api/projects/[id]/editorial-modes - Create a new editorial mode
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { name, icon, description, systemPrompt, color, bgClass } = body;

    if (!name || !systemPrompt) {
      return NextResponse.json(
        { error: "name and systemPrompt are required" },
        { status: 400 }
      );
    }

    // Get max order
    const maxOrder = await db.editorialMode.findFirst({
      where: { projectId },
      orderBy: { order: "desc" },
      select: { order: true },
    });

    const mode = await db.editorialMode.create({
      data: {
        name,
        icon: icon || "Sparkles",
        description: description || "",
        systemPrompt,
        color: color || "text-amber-600",
        bgClass: bgClass || "bg-amber-500/10",
        isBuiltIn: false,
        order: (maxOrder?.order ?? -1) + 1,
        projectId,
      },
    });

    return NextResponse.json(mode, { status: 201 });
  } catch (error) {
    console.error("Failed to create editorial mode:", error);
    return NextResponse.json({ error: "Failed to create editorial mode" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const chapters = await db.chapter.findMany({
      where: { projectId },
      orderBy: { order: "asc" },
      include: {
        _count: { select: { scenes: true } },
      },
    });

    return NextResponse.json(chapters);
  } catch (error) {
    console.error("Failed to fetch chapters:", error);
    return NextResponse.json({ error: "Failed to fetch chapters" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { title, order } = body;

    if (!title || typeof title !== "string" || title.trim() === "") {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // If order is not provided, put it at the end
    let chapterOrder = order;
    if (chapterOrder === undefined || chapterOrder === null) {
      const lastChapter = await db.chapter.findFirst({
        where: { projectId },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      chapterOrder = lastChapter ? lastChapter.order + 1 : 0;
    }

    const chapter = await db.chapter.create({
      data: {
        title: title.trim(),
        order: chapterOrder,
        projectId,
      },
    });

    return NextResponse.json(chapter, { status: 201 });
  } catch (error) {
    console.error("Failed to create chapter:", error);
    return NextResponse.json({ error: "Failed to create chapter" }, { status: 500 });
  }
}

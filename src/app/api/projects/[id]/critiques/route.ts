import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const { searchParams } = new URL(request.url);
    const chapterIdFilter = searchParams.get("chapterId");

    const where: Record<string, unknown> = { projectId };
    if (chapterIdFilter) {
      where.chapterId = chapterIdFilter;
    }

    const critiques = await db.critique.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(critiques);
  } catch (error) {
    console.error("Failed to fetch critiques:", error);
    return NextResponse.json({ error: "Failed to fetch critiques" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const {
      content,
      chapterId,
      severity,
      category,
      agentMode,
      authorDecision,
      authorComment,
      source,
    } = body;

    if (!content || typeof content !== "string" || content.trim() === "") {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const critique = await db.critique.create({
      data: {
        content: content.trim(),
        chapterId: chapterId || null,
        severity: severity || "suggestion",
        category: category || "other",
        agentMode: agentMode || "",
        authorDecision: authorDecision || "open",
        authorComment: authorComment || "",
        source: source || "ai",
        projectId,
      },
    });

    return NextResponse.json(critique, { status: 201 });
  } catch (error) {
    console.error("Failed to create critique:", error);
    return NextResponse.json({ error: "Failed to create critique" }, { status: 500 });
  }
}

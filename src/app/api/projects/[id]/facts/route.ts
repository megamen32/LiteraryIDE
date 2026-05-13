import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const facts = await db.fact.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(facts);
  } catch (error) {
    console.error("Failed to fetch facts:", error);
    return NextResponse.json({ error: "Failed to fetch facts" }, { status: 500 });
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
      factType,
      sourceEntityId,
      sourceEntityType,
      confidence,
      chapterId,
      source,
    } = body;

    if (!content || typeof content !== "string" || content.trim() === "") {
      return NextResponse.json({ error: "Content is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const fact = await db.fact.create({
      data: {
        content: content.trim(),
        factType: factType || "inferred",
        sourceEntityId: sourceEntityId || "",
        sourceEntityType: sourceEntityType || "",
        confidence: confidence !== undefined ? confidence : 0.5,
        chapterId: chapterId || null,
        source: source || "ai",
        projectId,
      },
    });

    return NextResponse.json(fact, { status: 201 });
  } catch (error) {
    console.error("Failed to create fact:", error);
    return NextResponse.json({ error: "Failed to create fact" }, { status: 500 });
  }
}

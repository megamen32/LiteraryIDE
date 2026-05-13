import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status");

    const where: Record<string, unknown> = { projectId };
    if (statusFilter) {
      where.status = statusFilter;
    }

    const contradictions = await db.contradiction.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(contradictions);
  } catch (error) {
    console.error("Failed to fetch contradictions:", error);
    return NextResponse.json({ error: "Failed to fetch contradictions" }, { status: 500 });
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
      description,
      type,
      severity,
      status,
      entityIds,
      chapterIds,
      source,
    } = body;

    if (!description || typeof description !== "string" || description.trim() === "") {
      return NextResponse.json({ error: "Description is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const contradiction = await db.contradiction.create({
      data: {
        description: description.trim(),
        type: type || "factual",
        severity: severity || "warning",
        status: status || "open",
        entityIds: entityIds || "",
        chapterIds: chapterIds || "",
        source: source || "ai",
        projectId,
      },
    });

    return NextResponse.json(contradiction, { status: 201 });
  } catch (error) {
    console.error("Failed to create contradiction:", error);
    return NextResponse.json({ error: "Failed to create contradiction" }, { status: 500 });
  }
}

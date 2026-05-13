import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/projects/[id]/relations - List entity relations for a project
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

    const relations = await db.entityRelation.findMany({
      where: { projectId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(relations);
  } catch (error) {
    console.error("Failed to list entity relations:", error);
    return NextResponse.json({ error: "Failed to list entity relations" }, { status: 500 });
  }
}

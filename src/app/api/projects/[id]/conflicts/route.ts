import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const conflicts = await db.conflict.findMany({
      where: { projectId },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(conflicts);
  } catch (error) {
    console.error("Failed to fetch conflicts:", error);
    return NextResponse.json({ error: "Failed to fetch conflicts" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { description, type, status, chapterId } = body;

    if (!description || typeof description !== "string" || description.trim() === "") {
      return NextResponse.json({ error: "Description is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const conflict = await db.conflict.create({
      data: {
        description: description.trim(),
        type: type || "external",
        status: status || "unresolved",
        chapterId: chapterId || null,
        projectId,
      },
    });

    return NextResponse.json(conflict, { status: 201 });
  } catch (error) {
    console.error("Failed to create conflict:", error);
    return NextResponse.json({ error: "Failed to create conflict" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const plotLines = await db.plotLine.findMany({
      where: { projectId },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(plotLines);
  } catch (error) {
    console.error("Failed to fetch plot lines:", error);
    return NextResponse.json({ error: "Failed to fetch plot lines" }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const body = await request.json();
    const { name, description, status, color } = body;

    if (!name || typeof name !== "string" || name.trim() === "") {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const plotLine = await db.plotLine.create({
      data: {
        name: name.trim(),
        description: description?.trim() || "",
        status: status || "active",
        color: color || "#10b981",
        projectId,
      },
    });

    return NextResponse.json(plotLine, { status: 201 });
  } catch (error) {
    console.error("Failed to create plot line:", error);
    return NextResponse.json({ error: "Failed to create plot line" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/council-agents/[id] - Update a council agent
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await db.councilAgent.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Council agent not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.icon !== undefined) data.icon = body.icon;
    if (body.systemPrompt !== undefined) data.systemPrompt = body.systemPrompt;
    if (body.color !== undefined) data.color = body.color;
    if (body.bgClass !== undefined) data.bgClass = body.bgClass;
    if (body.model !== undefined) data.model = body.model;
    if (body.order !== undefined) data.order = body.order;

    const updated = await db.councilAgent.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to update council agent:", error);
    return NextResponse.json({ error: "Failed to update council agent" }, { status: 500 });
  }
}

// DELETE /api/council-agents/[id] - Delete a council agent
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.councilAgent.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Council agent not found" }, { status: 404 });
    }

    if (existing.isBuiltIn) {
      return NextResponse.json(
        { error: "Нельзя удалить встроенного агента совета" },
        { status: 403 }
      );
    }

    await db.councilAgent.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete council agent:", error);
    return NextResponse.json({ error: "Failed to delete council agent" }, { status: 500 });
  }
}

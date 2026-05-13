import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// PATCH /api/editorial-modes/[id] - Update an editorial mode
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const existing = await db.editorialMode.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Editorial mode not found" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.icon !== undefined) data.icon = body.icon;
    if (body.description !== undefined) data.description = body.description;
    if (body.systemPrompt !== undefined) data.systemPrompt = body.systemPrompt;
    if (body.color !== undefined) data.color = body.color;
    if (body.bgClass !== undefined) data.bgClass = body.bgClass;
    if (body.order !== undefined) data.order = body.order;

    const updated = await db.editorialMode.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to update editorial mode:", error);
    return NextResponse.json({ error: "Failed to update editorial mode" }, { status: 500 });
  }
}

// DELETE /api/editorial-modes/[id] - Delete an editorial mode
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.editorialMode.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Editorial mode not found" }, { status: 404 });
    }

    if (existing.isBuiltIn) {
      return NextResponse.json(
        { error: "Нельзя удалить встроенный режим редактора" },
        { status: 403 }
      );
    }

    await db.editorialMode.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete editorial mode:", error);
    return NextResponse.json({ error: "Failed to delete editorial mode" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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

    const existing = await db.contradiction.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Contradiction not found" }, { status: 404 });
    }

    // Validate status transition: open → acknowledged → resolved/ignored
    const validStatuses = ["open", "acknowledged", "resolved", "ignored"];
    if (status !== undefined && !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(", ")}` },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (description !== undefined) updateData.description = description.trim();
    if (type !== undefined) updateData.type = type;
    if (severity !== undefined) updateData.severity = severity;
    if (status !== undefined) updateData.status = status;
    if (entityIds !== undefined) updateData.entityIds = entityIds;
    if (chapterIds !== undefined) updateData.chapterIds = chapterIds;
    if (source !== undefined) updateData.source = source;

    const contradiction = await db.contradiction.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(contradiction);
  } catch (error) {
    console.error("Failed to update contradiction:", error);
    return NextResponse.json({ error: "Failed to update contradiction" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.contradiction.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Contradiction not found" }, { status: 404 });
    }

    await db.contradiction.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete contradiction:", error);
    return NextResponse.json({ error: "Failed to delete contradiction" }, { status: 500 });
  }
}

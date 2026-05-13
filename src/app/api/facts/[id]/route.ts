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
      content,
      factType,
      sourceEntityId,
      sourceEntityType,
      confidence,
      chapterId,
      source,
    } = body;

    const existing = await db.fact.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Fact not found" }, { status: 404 });
    }

    // When a user edits, mark source as "author"
    const updateData: Record<string, unknown> = {};
    if (content !== undefined) {
      updateData.content = content.trim();
      updateData.source = "author";
    }
    if (factType !== undefined) updateData.factType = factType;
    if (sourceEntityId !== undefined) updateData.sourceEntityId = sourceEntityId;
    if (sourceEntityType !== undefined) updateData.sourceEntityType = sourceEntityType;
    if (confidence !== undefined) updateData.confidence = confidence;
    if (chapterId !== undefined) updateData.chapterId = chapterId || null;
    if (source !== undefined) updateData.source = source;

    const fact = await db.fact.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(fact);
  } catch (error) {
    console.error("Failed to update fact:", error);
    return NextResponse.json({ error: "Failed to update fact" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.fact.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Fact not found" }, { status: 404 });
    }

    await db.fact.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete fact:", error);
    return NextResponse.json({ error: "Failed to delete fact" }, { status: 500 });
  }
}

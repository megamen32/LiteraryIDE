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
      chapterId,
      severity,
      category,
      agentMode,
      authorDecision,
      authorComment,
      source,
    } = body;

    const existing = await db.critique.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Critique not found" }, { status: 404 });
    }

    // Validate authorDecision values
    const validDecisions = ["open", "accepted", "rejected", "postponed"];
    if (authorDecision !== undefined && !validDecisions.includes(authorDecision)) {
      return NextResponse.json(
        { error: `Invalid authorDecision. Must be one of: ${validDecisions.join(", ")}` },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (content !== undefined) updateData.content = content.trim();
    if (chapterId !== undefined) updateData.chapterId = chapterId || null;
    if (severity !== undefined) updateData.severity = severity;
    if (category !== undefined) updateData.category = category;
    if (agentMode !== undefined) updateData.agentMode = agentMode;
    if (authorDecision !== undefined) updateData.authorDecision = authorDecision;
    if (authorComment !== undefined) updateData.authorComment = authorComment.trim();
    if (source !== undefined) updateData.source = source;

    const critique = await db.critique.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json(critique);
  } catch (error) {
    console.error("Failed to update critique:", error);
    return NextResponse.json({ error: "Failed to update critique" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.critique.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Critique not found" }, { status: 404 });
    }

    await db.critique.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete critique:", error);
    return NextResponse.json({ error: "Failed to delete critique" }, { status: 500 });
  }
}

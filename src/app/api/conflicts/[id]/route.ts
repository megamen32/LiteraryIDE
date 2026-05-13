import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { description, type, status, source } = body;

    const existing = await db.conflict.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Conflict not found" }, { status: 404 });
    }

    const conflict = await db.conflict.update({
      where: { id },
      data: {
        ...(description !== undefined && { description: description.trim() }),
        ...(type !== undefined && { type }),
        ...(status !== undefined && { status }),
        ...(source !== undefined && { source }),
      },
    });

    return NextResponse.json(conflict);
  } catch (error) {
    console.error("Failed to update conflict:", error);
    return NextResponse.json({ error: "Failed to update conflict" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.conflict.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Conflict not found" }, { status: 404 });
    }
    await db.conflict.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete conflict:", error);
    return NextResponse.json({ error: "Failed to delete conflict" }, { status: 500 });
  }
}

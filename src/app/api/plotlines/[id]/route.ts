import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, description, status, color, source } = body;

    const existing = await db.plotLine.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "PlotLine not found" }, { status: 404 });
    }

    const plotLine = await db.plotLine.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(description !== undefined && { description: description.trim() }),
        ...(status !== undefined && { status }),
        ...(color !== undefined && { color }),
        ...(source !== undefined && { source }),
      },
    });

    return NextResponse.json(plotLine);
  } catch (error) {
    console.error("Failed to update plot line:", error);
    return NextResponse.json({ error: "Failed to update plot line" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.plotLine.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "PlotLine not found" }, { status: 404 });
    }
    await db.plotLine.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete plot line:", error);
    return NextResponse.json({ error: "Failed to delete plot line" }, { status: 500 });
  }
}

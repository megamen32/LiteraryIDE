import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, description, motivation, traits, role, firstAppearanceChId, color, source } = body;

    const existing = await db.character.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Character not found" }, { status: 404 });
    }

    const character = await db.character.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(description !== undefined && { description: description.trim() }),
        ...(motivation !== undefined && { motivation: motivation.trim() }),
        ...(traits !== undefined && { traits: traits.trim() }),
        ...(role !== undefined && { role: role.trim() }),
        ...(firstAppearanceChId !== undefined && { firstAppearanceChId: firstAppearanceChId || null }),
        ...(color !== undefined && { color }),
        ...(source !== undefined && { source }),
      },
    });

    return NextResponse.json(character);
  } catch (error) {
    console.error("Failed to update character:", error);
    return NextResponse.json({ error: "Failed to update character" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existing = await db.character.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Character not found" }, { status: 404 });
    }

    await db.character.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete character:", error);
    return NextResponse.json({ error: "Failed to delete character" }, { status: 500 });
  }
}

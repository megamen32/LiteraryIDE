import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    // Get all scenes across all chapters of this project
    const scenes = await db.scene.findMany({
      where: {
        chapter: {
          projectId,
        },
      },
      include: {
        chapter: {
          select: {
            id: true,
            title: true,
            order: true,
          },
        },
      },
      orderBy: [
        { chapter: { order: "asc" } },
        { order: "asc" },
      ],
    });

    return NextResponse.json(scenes);
  } catch (error) {
    console.error("Failed to fetch scenes:", error);
    return NextResponse.json({ error: "Failed to fetch scenes" }, { status: 500 });
  }
}

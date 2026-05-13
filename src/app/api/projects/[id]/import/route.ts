import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import mammoth from "mammoth";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!file.name.endsWith(".docx")) {
      return NextResponse.json({ error: "Only .docx files are supported" }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Parse docx with mammoth
    const result = await mammoth.convertToHtml({ buffer });
    const html = result.value;

    // Convert HTML to plain text with some formatting preservation
    // mammoth also supports raw text extraction
    const textResult = await mammoth.extractRawText({ buffer });
    const rawText = textResult.value;

    // Split text into chapters by common chapter markers
    const chapterPatterns = [
      /(?:^|\n)(?=Глава\s+\d+\.?)/i,
      /(?:^|\n)(?=Chapter\s+\d+\.?)/i,
      /(?:^|\n)(?=\d+\.\s+[А-ЯЁA-Z])/,
      /(?:^|\n)(?=---\n)/,
    ];

    let chapters: string[] = [];

    for (const pattern of chapterPatterns) {
      const parts = rawText.split(pattern).filter((s) => s.trim());
      if (parts.length > 1) {
        chapters = parts;
        break;
      }
    }

    // If no chapter markers found, treat the whole document as one chapter
    if (chapters.length === 0) {
      chapters = [rawText];
    }

    // Get current max order
    const existingChapters = await db.chapter.findMany({
      where: { projectId },
      orderBy: { order: "desc" },
      take: 1,
    });
    let nextOrder = existingChapters.length > 0 ? existingChapters[0].order + 1 : 0;

    // Create chapters in the database
    const createdChapters = [];
    for (const chapterText of chapters) {
      const lines = chapterText.trim().split("\n");
      const firstLine = lines[0]?.trim() || "";

      // Try to extract a title from the first line
      let title = firstLine.slice(0, 100);
      // Clean up common chapter title patterns
      title = title.replace(/^Глава\s+\d+\.?\s*/i, "").replace(/^Chapter\s+\d+\.?\s*/i, "");
      if (!title || title.length < 2) {
        title = `Импортированная глава ${nextOrder + 1}`;
      }

      const content = chapterText.trim();
      const wordCount = content.split(/\s+/).filter(Boolean).length;

      const chapter = await db.chapter.create({
        data: {
          projectId,
          title: title.slice(0, 200),
          content,
          order: nextOrder,
          wordCount,
        },
      });

      createdChapters.push(chapter);
      nextOrder++;
    }

    return NextResponse.json({
      message: `Импортировано глав: ${createdChapters.length}`,
      chapters: createdChapters,
      warnings: result.messages.map((m) => m.message).filter(Boolean),
    }, { status: 201 });
  } catch (error) {
    console.error("Failed to import docx:", error);
    return NextResponse.json({ error: "Failed to import file" }, { status: 500 });
  }
}

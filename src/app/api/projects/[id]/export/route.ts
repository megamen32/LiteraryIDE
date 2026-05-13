import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Packer,
  PageBreak,
} from "docx";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;

    const project = await db.project.findUnique({
      where: { id: projectId },
      include: {
        chapters: { orderBy: { order: "asc" } },
        characters: { orderBy: { createdAt: "asc" } },
        locations: { orderBy: { createdAt: "asc" } },
        plotLines: { orderBy: { createdAt: "asc" } },
        conflicts: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    // Build document sections
    const sections: Paragraph[] = [];

    // Title page
    sections.push(
      new Paragraph({
        children: [
          new TextRun({
            text: project.title,
            bold: true,
            size: 56, // 28pt
            font: "Times New Roman",
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      })
    );

    if (project.genre) {
      sections.push(
        new Paragraph({
          children: [
            new TextRun({
              text: project.genre,
              italics: true,
              size: 28,
              color: "666666",
              font: "Times New Roman",
            }),
          ],
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
        })
      );
    }

    if (project.description) {
      sections.push(
        new Paragraph({
          children: [
            new TextRun({
              text: project.description,
              size: 24,
              color: "333333",
              font: "Times New Roman",
            }),
          ],
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 },
        })
      );
    }

    // Page break before content
    sections.push(
      new Paragraph({
        children: [new PageBreak()],
      })
    );

    // Chapters
    for (const chapter of project.chapters) {
      // Chapter title
      sections.push(
        new Paragraph({
          text: chapter.title,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );

      // Chapter content - split by lines to preserve paragraph structure
      const lines = chapter.content.split("\n");
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "") {
          // Empty line = paragraph break
          sections.push(
            new Paragraph({
              children: [],
              spacing: { after: 100 },
            })
          );
        } else {
          // Check if it's dialogue (starts with —)
          const isDialogue = trimmed.startsWith("—") || trimmed.startsWith("–") || trimmed.startsWith("-");

          sections.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: trimmed,
                  size: 24, // 12pt
                  font: "Times New Roman",
                }),
              ],
              spacing: { after: 80 },
              indent: isDialogue ? { left: 720 } : undefined, // indent dialogue
            })
          );
        }
      }

      // Page break between chapters
      sections.push(
        new Paragraph({
          children: [new PageBreak()],
        })
      );
    }

    // Appendix: Characters
    if (project.characters.length > 0) {
      sections.push(
        new Paragraph({
          text: "Персонажи",
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );

      const roleLabels: Record<string, string> = {
        protagonist: "Протагонист",
        antagonist: "Антагонист",
        supporting: "Второстепенный",
        minor: "Эпизодический",
      };

      for (const char of project.characters) {
        sections.push(
          new Paragraph({
            text: char.name,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
          })
        );

        const charDetails: string[] = [];
        if (char.role) charDetails.push(`Роль: ${roleLabels[char.role] || char.role}`);
        if (char.description) charDetails.push(char.description);
        if (char.motivation) charDetails.push(`Мотивация: ${char.motivation}`);
        if (char.traits) charDetails.push(`Черты: ${char.traits}`);

        for (const detail of charDetails) {
          sections.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: detail,
                  size: 22,
                  font: "Times New Roman",
                }),
              ],
              spacing: { after: 40 },
            })
          );
        }
      }
    }

    // Appendix: Locations
    if (project.locations.length > 0) {
      sections.push(
        new Paragraph({
          text: "Локации",
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );

      for (const loc of project.locations) {
        sections.push(
          new Paragraph({
            children: [
              new TextRun({
                text: loc.name,
                bold: true,
                size: 24,
                font: "Times New Roman",
              }),
            ],
            spacing: { before: 100, after: 40 },
          })
        );

        if (loc.description) {
          sections.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: loc.description,
                  size: 22,
                  font: "Times New Roman",
                }),
              ],
              spacing: { after: 80 },
            })
          );
        }
      }
    }

    // Appendix: Plot Lines
    if (project.plotLines.length > 0) {
      sections.push(
        new Paragraph({
          text: "Сюжетные линии",
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );

      const statusLabels: Record<string, string> = {
        active: "Активна",
        resolved: "Разрешена",
        abandoned: "Заброшена",
      };

      for (const pl of project.plotLines) {
        sections.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${pl.name} (${statusLabels[pl.status] || pl.status})`,
                bold: true,
                size: 24,
                font: "Times New Roman",
              }),
            ],
            spacing: { before: 100, after: 40 },
          })
        );

        if (pl.description) {
          sections.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: pl.description,
                  size: 22,
                  font: "Times New Roman",
                }),
              ],
              spacing: { after: 80 },
            })
          );
        }
      }
    }

    // Appendix: Conflicts
    if (project.conflicts.length > 0) {
      sections.push(
        new Paragraph({
          text: "Конфликты",
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );

      const typeLabels: Record<string, string> = {
        internal: "Внутренний",
        external: "Внешний",
        interpersonal: "Межличностный",
      };

      for (const conf of project.conflicts) {
        sections.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `${typeLabels[conf.type] || conf.type} конфликт`,
                bold: true,
                size: 24,
                font: "Times New Roman",
              }),
            ],
            spacing: { before: 100, after: 40 },
          })
        );

        sections.push(
          new Paragraph({
            children: [
              new TextRun({
                text: conf.description,
                size: 22,
                font: "Times New Roman",
              }),
            ],
            spacing: { after: 80 },
          })
        );
      }
    }

    // Create document
    const doc = new Document({
      sections: [{
        properties: {
          page: {
            margin: {
              top: 1440,    // 1 inch
              right: 1440,
              bottom: 1440,
              left: 1440,
            },
          },
        },
        children: sections,
      }],
    });

    // Generate buffer
    const buffer = await Packer.toBuffer(doc);

    // Return as downloadable file
    const filename = `${project.title.replace(/[^a-zA-Zа-яА-ЯёЁ0-9\s-]/g, "").replace(/\s+/g, "_")}.docx`;

    return new Response(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      },
    });
  } catch (error) {
    console.error("Failed to export docx:", error);
    return NextResponse.json({ error: "Failed to export file" }, { status: 500 });
  }
}

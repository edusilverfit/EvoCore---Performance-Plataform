import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

import PDFDocument from "pdfkit";

import { ChartService }
from "./ChartService";

import { ReportPdfService }
from "./ReportPdfService";

export class ReportService {

  private chartService =
    new ChartService();

  private pdfService =
    new ReportPdfService();

async generateStudentReport(
  studentId: string,
  gymId: string | null = null
) {

  // 1 - Buscar aluno

  const student =
    await prisma.student.findFirst({
      where: {
        id: studentId,
        gymId,
      },
      select: {
        id: true,
        user: { select: { name: true } },
      }
    });

  if (!student) {
    throw new AppError("Aluno não encontrado.", 404, "STUDENT_NOT_FOUND");
  }

  // 2 - Buscar avaliações

  const assessments =
    await prisma.physicalAssessment.findMany({

      where: {
        studentId,
        student: { is: { gymId } },
        instructor: { is: { gymId } },
      },

      include: {
        measurements: true,
        photos: true
      },

      orderBy: {
        createdAt: "asc"
      }
    });

  // 3 - Buscar presenças

  const attendances =
    await prisma.attendance.count({
      where: {
        studentId,
        student: { is: { gymId } },
      }
    });

  // 4 - Criar PDF

  const doc =
    this.pdfService.createDocument();

  const buffers: Buffer[] = [];

  doc.on("data", (chunk) => buffers.push(Buffer.from(chunk)));

  // Register completion and error handlers before ending the PDF stream.
  // This also handles implementations that emit "end" immediately on end().
  const pdfBuffer = new Promise<Buffer>((resolve, reject) => {
    doc.once("end", () => resolve(Buffer.concat(buffers)));
    doc.once("error", reject);
  });

  const first =
    assessments[0];

  const last =
    assessments[
      assessments.length - 1
    ];

  // =====================================
  // PÁGINA 1 - CAPA PREMIUM
  // =====================================

  const weightDiff =
    first?.weight != null && last?.weight != null
      ? Number(last.weight) - Number(first.weight)
      : null;

  const bodyFatDiff =
    first?.bodyFatPercentage != null && last?.bodyFatPercentage != null
      ? Number(last.bodyFatPercentage) - Number(first.bodyFatPercentage)
      : null;

  doc
    .rect(
      0,
      0,
      doc.page.width,
      doc.page.height
    )
    .fill("#0f172a");

  doc.fillColor("#ffffff");

  doc
    .fontSize(36)
    .text(
      "EVOCORE",
      0,
      100,
      {
        align: "center"
      }
    );

  doc
    .fontSize(20)
    .fillColor("#38bdf8")
    .text(
      "Relatório de Evolução Física",
      {
        align: "center"
      }
    );

  doc
    .fontSize(20)
    .fillColor("#ffffff")
    .text(
      student.user.name,
      0,
      300,
      {
        align: "center"
      }
    );

  doc
    .fontSize(12)
    .fillColor("#cbd5e1")
    .text(
      `Gerado em ${new Date()
        .toLocaleDateString("pt-BR")}`,
      {
        align: "center"
      }
    );

  doc.moveDown();

  doc.text(
    `Avaliações: ${assessments.length}`,
    {
      align: "center"
    }
  );

  doc.text(
    `Presenças: ${attendances}`,
    {
      align: "center"
    }
  );

  doc.moveDown();

  doc
    .fontSize(16)
    .fillColor("#22c55e")
    .text(
      `Peso: ${weightDiff === null ? "Não disponível" : `${weightDiff.toFixed(1)} kg`}`,
      {
        align: "center"
      }
    );

  doc.text(
    `Gordura: ${bodyFatDiff === null ? "Não disponível" : `${bodyFatDiff.toFixed(1)} %`}`,
    {
      align: "center"
    }
  );

  doc.addPage();

  // =====================================
  // PÁGINA 2 - RESUMO
  // =====================================

  doc
    .fontSize(22)
    .fillColor("#111827")
    .text("Resumo da Evolução");

  doc.moveDown();

  doc.text(
    `Peso:
${first?.weight ?? "-"}kg
→
${last?.weight ?? "-"}kg`
  );

  doc.moveDown();

  doc.text(
    `IMC:
${first?.bmi ?? "-"}
→
${last?.bmi ?? "-"}`
  );

  doc.moveDown();

  doc.text(
    `Gordura:
${first?.bodyFatPercentage ?? "-"}%
→
${last?.bodyFatPercentage ?? "-"}%`
  );

  doc.moveDown();

  doc.text(
    `Massa Muscular:
${first?.muscleMass ?? "-"}kg
→
${last?.muscleMass ?? "-"}kg`
  );

  // =====================================
  // PÁGINA 3 - GRÁFICO
  // =====================================

  doc.addPage();

  const weightChart =
    await this.chartService.generateChart(
      "Peso",
      assessments.map(a =>
        a.createdAt.toLocaleDateString(
          "pt-BR"
        )
      ),
      assessments.map(a =>
        a.weight == null ? null : Number(a.weight)
      )
    );

  doc
    .fontSize(20)
    .text(
      "Evolução de Peso"
    );

  doc.image(
    weightChart,
    {
      width: 500
    }
  );

  // =====================================
  // PÁGINA 4 - MEDIDAS
  // =====================================

  doc.addPage();

  doc
    .fontSize(20)
    .text(
      "Medidas Corporais"
    );

  assessments.forEach(
    assessment => {

      const m =
        assessment.measurements;

      if (!m) return;

      doc.moveDown();

      doc.text(
        assessment.createdAt
          .toLocaleDateString("pt-BR")
      );

      doc.text(
        `Peito: ${m.chest ?? "-"} cm`
      );

      doc.text(
        `Cintura: ${m.waist ?? "-"} cm`
      );

      doc.text(
        `Abdômen: ${m.abdomen ?? "-"} cm`
      );

      doc.text(
        `Braço E: ${m.leftArm ?? "-"} cm`
      );

      doc.text(
        `Braço D: ${m.rightArm ?? "-"} cm`
      );
    }
  );

  // =====================================
  // PÁGINA 5 - ANTES X DEPOIS
  // =====================================

  const firstPhotos =
    first?.photos;

  const lastPhotos =
    last?.photos;

  if (
    firstPhotos &&
    lastPhotos
  ) {

    doc.addPage();

    doc
      .fontSize(24)
      .text(
        "Comparativo Antes × Depois",
        {
          align: "center"
        }
      );

    if (
      firstPhotos.frontPhotoUrl &&
      lastPhotos.frontPhotoUrl
    ) {

      const beforeFront =
        await this.pdfService.imageFromUrl(
          firstPhotos.frontPhotoUrl
        );

      const afterFront =
        await this.pdfService.imageFromUrl(
          lastPhotos.frontPhotoUrl
        );

      doc.text("ANTES", 90, 120);

      doc.text("DEPOIS", 360, 120);

      doc.image(
        beforeFront,
        50,
        150,
        {
          width: 200
        }
      );

      doc.image(
        afterFront,
        320,
        150,
        {
          width: 200
        }
      );
    }
  }

  // =====================================
  // FINALIZAÇÃO
  // =====================================

  doc.end();

  return pdfBuffer;
}
}
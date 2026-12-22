import assert from "node:assert/strict";
import { getStudentPortalService } from "../src/services/student/get-student-portal.service.ts";
import { ReportService } from "../src/services/ReportService.ts";

export async function demonstrateStudentPortal(fixture) {
  const portal = await getStudentPortalService(fixture.studentUser.id);
  assert.equal(portal.student.id, fixture.student.id);
  assert.equal(portal.activeEnrollment?.status, "ACTIVE");
  assert.equal(portal.assessments.length, 2);
  assert.equal(portal.attendance.length, 1);
  assert.equal(portal.workouts.length, 1);
  assert.equal(portal.payments.length, 3);
  assert.ok(portal.payments.some((payment) => payment.status === "PAID"));
  assert.equal(portal.metrics.totalAssessments, 2);
  assert.equal(portal.metrics.totalAttendances, 1);
  console.log("Resumo do portal do aluno validado com os dados integrados do PostgreSQL.");
  const report = await new ReportService().generateStudentReport(fixture.student.id, fixture.instructorActor.gymId);
  assert.equal(report.subarray(0, 5).toString(), "%PDF-");
  assert.ok(report.length > 1000);
  console.log("Relatório PDF de evolução gerado com os dados de demonstração.");
}

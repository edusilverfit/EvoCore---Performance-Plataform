import assert from "node:assert/strict";
import { AssessmentService } from "../src/services/AssessmentService.ts";
import { AttendanceService } from "../src/services/AttendanceService.ts";
import { demonstrateEnrollment } from "./enrollment-demo.mjs";

export async function demonstrateAttendanceAndAssessments(prisma, gym, plan, fixture) {
  const { student, instructorActor } = fixture;
  const assessments = new AssessmentService();
  await assessments.create({
    studentId: student.id, weight: 80, height: 1.7, bodyFatPercentage: 20, muscleMass: 30,
    observations: "Primeira avaliação de demonstração",
  }, instructorActor);
  await assessments.create({
    studentId: student.id, weight: 78, height: 1.7, bodyFatPercentage: 19, muscleMass: 31,
  }, instructorActor);
  const history = await assessments.findByStudent(student.id, instructorActor);
  assert.equal(history.length, 2);
  assert.ok(history.some((item) => Number(item.weight) === 78 && Number(item.bmi) === 26.99));

  await demonstrateEnrollment(prisma, gym, plan, student);
  const attendance = new AttendanceService();
  const checkIn = await attendance.checkIn(student.id, instructorActor);
  const visits = await attendance.getHistory(student.id, instructorActor);
  assert.ok(visits.some((item) => item.id === checkIn.id));
  console.log("Avaliações físicas e frequência validadas nos serviços com PostgreSQL temporário.");
}

import assert from "node:assert/strict";
import { WorkoutSessionService } from "../src/services/WorkoutSessionService.ts";

export async function demonstrateWorkout(prisma, gym) {
  const instructorUser = await prisma.user.create({
    data: { name: "Instrutora Demo", email: "instrutora-demo@example.invalid", password: "demo-unused", role: "INSTRUCTOR" },
  });
  const instructor = await prisma.instructor.create({ data: { userId: instructorUser.id, gymId: gym.id } });
  const studentUser = await prisma.user.create({
    data: { name: "Aluno Demo", email: "aluno-demo@example.invalid", password: "demo-unused", role: "STUDENT" },
  });
  const student = await prisma.student.create({ data: { userId: studentUser.id, gymId: gym.id } });
  const workout = await prisma.workout.create({
    data: {
      name: "Treino de demonstração", studentId: student.id, instructorId: instructor.id,
      exercises: { create: [{ exerciseName: "Agachamento", sets: 1, repetitions: 10, restSeconds: 60, weight: 20, exerciseOrder: 1 }] },
    },
    include: { exercises: true },
  });
  const service = new WorkoutSessionService();
  const instructorActor = { id: instructorUser.id, role: "INSTRUCTOR", gymId: gym.id };
  const studentActor = { id: studentUser.id, role: "STUDENT", gymId: gym.id };
  const session = await service.schedule(workout.id, "2026-12-22T12:00:00.000Z", instructorActor);
  await service.start(session.id, studentActor);
  await service.complete(session.id, {
    exercises: [{
      exerciseId: workout.exercises[0].id,
      exerciseName: "Agachamento",
      sets: [{ setNumber: 1, repsCompleted: 10, loadKg: 25, restSeconds: 60, completed: true }],
    }],
  }, studentActor);
  const sessions = await service.list(workout.id, studentActor);
  const completed = sessions.find((item) => item.id === session.id);
  assert.equal(completed?.status, "COMPLETED");
  assert.equal(completed?.results?.exercises?.[0]?.sets?.[0]?.loadKg, 25);
  console.log("Agendamento, execução e histórico de treino validados no PostgreSQL temporário.");
  return { student, studentUser, instructor, instructorActor };
}

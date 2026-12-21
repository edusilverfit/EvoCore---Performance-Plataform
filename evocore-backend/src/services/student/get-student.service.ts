import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

export async function getStudentService(id: string, gymId: string | null = null) {
  const student = await prisma.student.findUnique({
    where: {
      id,
      gymId,
    },
    select: {
      id: true,
      userId: true,
      phone: true,
      birthDate: true,
      address: true,
      active: true,
      createdAt: true,
      updatedAt: true,
      gymId: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          active: true,
        },
      },
      enrollments: {
        include: {
          plan: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
      payments: {
        include: {
          enrollment: {
            include: {
              plan: true,
            },
          },
        },
        orderBy: {
          dueDate: "desc",
        },
      },
      assessments: {
        include: {
          measurements: true,
          photos: true,
          instructor: {
            include: {
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
      workouts: {
        include: {
          exercises: {
            select: {
              id: true,
              exerciseName: true,
              sets: true,
              repetitions: true,
              restSeconds: true,
            },
          },
          instructor: {
            include: {
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!student) {
    throw new AppError("Aluno não encontrado.", 404);
  }

  return student;
}

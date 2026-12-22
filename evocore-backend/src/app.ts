import express from "express";
import cors from "cors";
import helmet from "helmet";
import { authRoutes } from "./routes/auth.routes";
import { gymRoutes } from "./routes/gym.routes";
import { studentRoutes } from "./routes/student.routes";
import { instructorRoutes } from "./routes/instructor.routes";
import { membershipPlanRoutes } from "./routes/membership-plan.routes";
import { enrollmentRoutes } from "./routes/enrollment.routes";
import { paymentRoutes } from "./routes/payment.routes";
import { dashboardRoutes } from "./routes/dashboard.routes";
import { attendanceRoutes } from "./routes/attendance.routes";
import { workoutRoutes } from "./routes/workout.routes";
import { workoutSessionRoutes } from "./routes/workout-session.routes";
import { exerciseRoutes } from "./routes/exercise.routes";
import { exerciseLibraryRoutes } from "./routes/exercise-library.routes";
import { assessmentRoutes } from "./routes/assessment.routes";
import { assessmentAppointmentRoutes } from "./routes/assessment-appointment.routes";
import { notificationRoutes } from "./routes/notification.routes";
import { measurementRoutes } from "./routes/measurement.routes";
import { progressPhotoRoutes } from "./routes/progressPhoto.routes";
import { uploadRoutes } from "./routes/upload.routes";
import { errorMiddleware } from "./middlewares/error.middleware";
import { requestIdMiddleware } from "./middlewares/request-id.middleware";
import { AppError } from "./errors/AppError";
import { evolutionRoutes } from "./routes/evolution.routes";
import { reportRoutes } from "./routes/report.routes";
import { aiRoutes } from "./ai/routes/ai.routes";
import { instructorRegistrationRequestRoutes } from "./routes/instructor-registration-request.routes";
import { instructorInvitationRoutes } from "./routes/instructor-invitation.routes";
import { isOriginAllowed, resolveAllowedOrigins } from "./config/cors";
import { platformInvoiceRoutes } from "./routes/platform-invoice.routes";

const app = express();
const allowedOrigins = resolveAllowedOrigins();

// Trust the single Railway ingress proxy so req.ip identifies the original client.
app.set("trust proxy", 1);

app.use(helmet());

app.use((req, _res, next) => {
  console.log("REQUEST:", req.method, req.path, req.headers.origin);
  next();
});

app.use(requestIdMiddleware);

app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin, allowedOrigins)) {
        return callback(null, true);
      }

      return callback(
        new AppError("Origem não autorizada.", 403, "ORIGIN_NOT_ALLOWED")
      );
    },
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-Gym-Id"],
    maxAge: 600,
  })
);

app.use(express.json({ limit: "2mb" }));

app.get("/health", (_, res) => {
  res.status(200).json({
    status: "ok",
    service: "evocore-api",
    timestamp: new Date().toISOString(),
  });
});

app.use("/auth", authRoutes);
app.use("/api/gyms", gymRoutes);
app.use("/students", studentRoutes);
app.use("/api/instructors", instructorRoutes);
app.use("/api/plans", membershipPlanRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/platform-invoices", platformInvoiceRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/attendance", attendanceRoutes);
app.use("/workouts", workoutRoutes);
app.use("/", workoutSessionRoutes);
app.use("/exercises", exerciseRoutes);
app.use("/exercise-library", exerciseLibraryRoutes);
app.use("/assessments", assessmentRoutes);
app.use("/assessment-appointments", assessmentAppointmentRoutes);
app.use("/notifications", notificationRoutes);
app.use("/measurements", measurementRoutes);
app.use("/progress-photos", progressPhotoRoutes);
app.use("/upload", uploadRoutes);
app.use("/evolution", evolutionRoutes);
app.use("/reports", reportRoutes);
app.use("/ai", aiRoutes);
app.use("/api/instructor-registration-requests", instructorRegistrationRequestRoutes);
app.use("/api/instructor-invitations", instructorInvitationRoutes);

app.use((_req, _res, next) => {
  next(new AppError("Endpoint não encontrado.", 404, "ROUTE_NOT_FOUND"));
});

app.use(errorMiddleware);

export { app };

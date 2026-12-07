import express from "express";
import cors from "cors";
import { authRoutes } from "./routes/auth.routes";
import { studentRoutes } from "./routes/student.routes";
import { instructorRoutes } from "./routes/instructor.routes";
import { membershipPlanRoutes } from "./routes/membership-plan.routes";
import { enrollmentRoutes } from "./routes/enrollment.routes";
import { paymentRoutes } from "./routes/payment.routes";
import { dashboardRoutes } from "./routes/dashboard.routes";
import { attendanceRoutes } from "./routes/attendance.routes";
import { workoutRoutes } from "./routes/workout.routes";
import { exerciseRoutes } from "./routes/exercise.routes";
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

const app = express();

app.use(requestIdMiddleware);

const allowedOrigins = [
  "http://localhost:5173",
];

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }

      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith(".vercel.app")
      ) {
        return callback(null, true);
      }

      return callback(null, false);
    },
  })
);






app.use(express.json());

app.get("/health", (_, res) => {
  res.status(200).json({
    status: "ok",
    service: "evocore-api",
    timestamp: new Date().toISOString(),
  });
});


app.use("/auth", authRoutes);
app.use("/students", studentRoutes);
app.use("/api/instructors", instructorRoutes);
app.use("/api/plans", membershipPlanRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/attendance", attendanceRoutes);
app.use("/workouts", workoutRoutes);
app.use("/exercises", exerciseRoutes);
app.use("/assessments", assessmentRoutes);
app.use("/assessment-appointments", assessmentAppointmentRoutes);
app.use("/notifications", notificationRoutes);
app.use("/measurements", measurementRoutes);
app.use("/progress-photos", progressPhotoRoutes);
app.use("/upload", uploadRoutes);
app.use("/evolution", evolutionRoutes);
app.use("/reports", reportRoutes);
app.use("/ai", aiRoutes);
app.use((_req, _res, next) => {
    next(new AppError("Endpoint não encontrado.", 404, "ROUTE_NOT_FOUND"));
});
app.use(errorMiddleware);


export { app };
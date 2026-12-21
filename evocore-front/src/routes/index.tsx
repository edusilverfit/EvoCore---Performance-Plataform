import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom";
import { ProtectedRoute } from "./ProtectedRoute";

import Login from "../pages/Login/login";
import GymRegistration from "../pages/GymRegistration";
import GymProfilePage from "../pages/GymProfile";
import Dashboard from "../pages/Dashboard";
import FinancialDashboard from "../pages/FinancialDashboard";
import Students from "../pages/Students";
import StudentProfile from "../pages/StudentProfile";
import Workouts from "../pages/Workouts";
import Assessments from "../pages/Assessments";
import Evolution from "../pages/EvolutionComparasion";
import Reports from "../pages/Reports";
import Settings from "../pages/Settings";
import AssessmentAgenda from "../pages/AssessmentAgenda";
import NotificationCenter from "../pages/NotificationCenter";
import AIChat from "../pages/AIChat";
import AcceptInvitation from "../pages/AcceptInvitation";
import InstructorRegistration from "../pages/InstructorRegistration";
import StudentRegistration from "../pages/StudentRegistration";
import InstructorRequests from "../pages/InstructorRequests";
import AccessControl from "../pages/AccessControl";
import ExerciseLibrary from "../pages/ExerciseLibrary";
import StudentPortal from "../pages/StudentPortal";
import MembershipPlans from "../pages/MembershipPlans";
import PublicGymPage from "../pages/PublicGym";
import ForgotPassword from "../pages/ForgotPassword";
import ResetPassword from "../pages/ResetPassword";

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/register-gym" element={<GymRegistration />} />
        <Route path="/academia/:slug" element={<PublicGymPage />} />
        <Route path="/academia/:slug/cadastro" element={<StudentRegistration />} />
        <Route path="/accept-invitation" element={<AcceptInvitation />} />
        <Route path="/instructor-registration" element={<InstructorRegistration />} />


        <Route
          path="/gym-profile"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><GymProfilePage /></ProtectedRoute>}
        />

        <Route
          path="/dashboard"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><Dashboard /></ProtectedRoute>}
        />

        <Route
          path="/financial"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><FinancialDashboard /></ProtectedRoute>}
        />

        <Route
          path="/access-control"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}><AccessControl /></ProtectedRoute>}
        />

        <Route
          path="/instructor-requests"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><InstructorRequests /></ProtectedRoute>}
        />

        <Route
          path="/membership-plans"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><MembershipPlans /></ProtectedRoute>}
        />

        <Route
          path="/students"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><Students /></ProtectedRoute>}
        />

        <Route
          path="/students/:id"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><StudentProfile /></ProtectedRoute>}
        />

        <Route
          path="/exercise-library"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}><ExerciseLibrary /></ProtectedRoute>}
        />

        <Route
          path="/workouts"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}><Workouts /></ProtectedRoute>}
        />

        <Route
          path="/assessments"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}><Assessments /></ProtectedRoute>}
        />

        <Route
          path="/assessment-agenda"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><AssessmentAgenda /></ProtectedRoute>}
        />

        <Route
          path="/student-portal"
          element={<ProtectedRoute allowedRoles={["STUDENT"]}><StudentPortal /></ProtectedRoute>}
        />

        <Route
          path="/notifications"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR", "STUDENT"]}><NotificationCenter /></ProtectedRoute>}
        />

        <Route
          path="/evolution"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}><Evolution /></ProtectedRoute>}
        />

        <Route
          path="/reports"
          element={<ProtectedRoute allowedRoles={["ADMIN"]}><Reports /></ProtectedRoute>}
        />

        <Route
          path="/ai"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR"]}><AIChat /></ProtectedRoute>}
        />

        <Route
          path="/settings"
          element={<ProtectedRoute allowedRoles={["ADMIN", "INSTRUCTOR", "STUDENT"]}><Settings /></ProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

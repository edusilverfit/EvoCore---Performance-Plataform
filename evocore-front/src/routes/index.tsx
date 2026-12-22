import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from "react-router-dom";
import { ProtectedRoute } from "./ProtectedRoute";
import { lazy, Suspense } from "react";

import Login from "../pages/Login/login";
<<<<<<< HEAD

const GymRegistration = lazy(() => import("../pages/GymRegistration"));
const GymProfilePage = lazy(() => import("../pages/GymProfile"));
const Dashboard = lazy(() => import("../pages/Dashboard"));
const FinancialDashboard = lazy(() => import("../pages/FinancialDashboard"));
const Students = lazy(() => import("../pages/Students"));
const StudentProfile = lazy(() => import("../pages/StudentProfile"));
const Workouts = lazy(() => import("../pages/Workouts"));
const Assessments = lazy(() => import("../pages/Assessments"));
const Evolution = lazy(() => import("../pages/EvolutionComparasion"));
const Reports = lazy(() => import("../pages/Reports"));
const Settings = lazy(() => import("../pages/Settings"));
const AssessmentAgenda = lazy(() => import("../pages/AssessmentAgenda"));
const NotificationCenter = lazy(() => import("../pages/NotificationCenter"));
const AIChat = lazy(() => import("../pages/AIChat"));
const AcceptInvitation = lazy(() => import("../pages/AcceptInvitation"));
const InstructorRegistration = lazy(() => import("../pages/InstructorRegistration"));
const StudentRegistration = lazy(() => import("../pages/StudentRegistration"));
const InstructorRequests = lazy(() => import("../pages/InstructorRequests"));
const AccessControl = lazy(() => import("../pages/AccessControl"));
const ExerciseLibrary = lazy(() => import("../pages/ExerciseLibrary"));
const StudentPortal = lazy(() => import("../pages/StudentPortal"));
const MembershipPlans = lazy(() => import("../pages/MembershipPlans"));
const PublicGymPage = lazy(() => import("../pages/PublicGym"));
const PlatformBilling = lazy(() => import("../pages/PlatformBilling"));
const EvoCoreLanding = lazy(() => import("../pages/EvoCoreLanding"));
=======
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
>>>>>>> eb1e8dfd63e71973570c6f2dda2cbdca47ed6885

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p role="status" className="p-6 text-slate-400">Carregando página...</p>}>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/register-gym" element={<GymRegistration />} />
        <Route path="/evocore" element={<EvoCoreLanding />} />
        <Route path="/platform-billing" element={<ProtectedRoute allowedRoles={["ADMIN"]}><PlatformBilling /></ProtectedRoute>} />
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
      </Suspense>
    </BrowserRouter>
  );
}

import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import Login from "../../../evocore-front/src/pages/Login/login";
import Dashboard from "../../../evocore-front/src/pages/Dashboard";
import Students from "../../../evocore-front/src/pages/Students";
import Workouts from "../../../evocore-front/src/pages/Workouts";
import Assessments from "../../../evocore-front/src/pages/Assessments";
import Evolution from "../../../evocore-front/src/pages/Evolution";
import Reports from "../../../evocore-front/src/pages/Reports";
import Settings from "../../../evocore-front/src/pages/Settings";
import ProtectedRoute from "./ProtectedRoute";

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />

        <Route
          path="/dashboard"
          element={<ProtectedRoute><Dashboard /></ProtectedRoute>}
        />

        <Route
          path="/students"
          element={<ProtectedRoute><Students /></ProtectedRoute>}
        />

        <Route
          path="/workouts"
          element={<ProtectedRoute><Workouts /></ProtectedRoute>}
        />

        <Route
          path="/assessments"
          element={<ProtectedRoute><Assessments /></ProtectedRoute>}
        />

        <Route
          path="/evolution"
          element={<ProtectedRoute><Evolution /></ProtectedRoute>}
        />

        <Route
          path="/reports"
          element={<ProtectedRoute><Reports /></ProtectedRoute>}
        />

        <Route
          path="/settings"
          element={<ProtectedRoute><Settings /></ProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
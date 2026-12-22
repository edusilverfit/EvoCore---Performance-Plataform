import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { AppRoutes } from "./index";
import type { ReactNode } from "react";

vi.mock("../pages/GymProfile", () => ({
  default: () => <div>Gym Profile Setup Page</div>,
}));

vi.mock("../pages/GymRegistration", () => ({
  default: () => <div>Gym Registration Page</div>,
}));

vi.mock("../pages/Login/login", () => ({
  default: () => <div>Login Page</div>,
}));

vi.mock("../pages/ForgotPassword", () => ({
  default: () => <div>Forgot Password Page</div>,
}));

vi.mock("../pages/ResetPassword", () => ({
  default: () => <div>Reset Password Page</div>,
}));

vi.mock("../pages/PublicGym", () => ({
  default: () => <div>Public Gym Page</div>,
}));

vi.mock("../pages/StudentRegistration", () => ({
  default: () => <div>Student Registration Page</div>,
}));

vi.mock("../pages/Dashboard", () => ({
  default: () => <div>Dashboard Page</div>,
}));

vi.mock("../pages/FinancialDashboard", () => ({
  default: () => <div>Financial Dashboard Page</div>,
}));

vi.mock("../pages/Students", () => ({
  default: () => <div>Students Page</div>,
}));

vi.mock("../pages/StudentProfile", () => ({
  default: () => <div>Student Profile Page</div>,
}));

vi.mock("../pages/Workouts", () => ({
  default: () => <div>Workouts Page</div>,
}));

vi.mock("../pages/Assessments", () => ({
  default: () => <div>Assessments Page</div>,
}));

vi.mock("../pages/EvolutionComparasion", () => ({
  default: () => <div>Evolution Page</div>,
}));

vi.mock("../pages/Reports", () => ({
  default: () => <div>Reports Page</div>,
}));

vi.mock("../pages/Settings", () => ({
  default: () => <div>Settings Page</div>,
}));

vi.mock("../pages/AssessmentAgenda", () => ({
  default: () => <div>Assessment Agenda Page</div>,
}));

vi.mock("../pages/NotificationCenter", () => ({
  default: () => <div>Notification Center Page</div>,
}));

vi.mock("../pages/AIChat", () => ({
  default: () => <div>AI Chat Page</div>,
}));

vi.mock("./ProtectedRoute", () => ({
  ProtectedRoute: ({
    children,
    allowedRoles,
  }: {
    children: ReactNode;
    allowedRoles: string[];
  }) => (
    <div data-testid="protected-route" data-roles={allowedRoles.join(",")}>
      {children}
    </div>
  ),
}));

function renderAtRoute(path: string) {
  window.history.pushState({}, "", path);
  return render(<AppRoutes />);
}

describe("AppRoutes", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("should render Login at the root route", async () => {
    renderAtRoute("/");
    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("should render Login at /login", async () => {
    renderAtRoute("/login");
    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

<<<<<<< HEAD
  it("should render the public gym registration page", async () => {
=======
  it("should render the public forgot-password page", () => {
    renderAtRoute("/forgot-password");
    expect(screen.getByText("Forgot Password Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the public reset-password page", () => {
    renderAtRoute("/reset-password?token=sample");
    expect(screen.getByText("Reset Password Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the public gym registration page", () => {
>>>>>>> eb1e8dfd63e71973570c6f2dda2cbdca47ed6885
    renderAtRoute("/register-gym");
    expect(await screen.findByText("Gym Registration Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the public academy page by slug", async () => {
    renderAtRoute("/academia/evo-fitness-123abc");
    expect(await screen.findByText("Public Gym Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render academy-specific student registration", async () => {
    renderAtRoute("/academia/evo-fitness-123abc/cadastro");
    expect(await screen.findByText("Student Registration Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the protected gym profile setup page", async () => {
    renderAtRoute("/gym-profile");
    expect(await screen.findByText("Gym Profile Setup Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Dashboard at /dashboard", async () => {
    renderAtRoute("/dashboard");
    expect(await screen.findByText("Dashboard Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Financial Dashboard at /financial for administrators", async () => {
    renderAtRoute("/financial");
    expect(await screen.findByText("Financial Dashboard Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Students at /students", async () => {
    renderAtRoute("/students");
    expect(await screen.findByText("Students Page")).toBeInTheDocument();
  });

  it("should render Student Profile at /students/:id", async () => {
    renderAtRoute("/students/123");
    expect(await screen.findByText("Student Profile Page")).toBeInTheDocument();
  });

  it("should render Workouts with ADMIN and INSTRUCTOR permissions", async () => {
    renderAtRoute("/workouts");
    expect(await screen.findByText("Workouts Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN,INSTRUCTOR");
  });

  it("should render Assessments at /assessments", async () => {
    renderAtRoute("/assessments");
    expect(await screen.findByText("Assessments Page")).toBeInTheDocument();
  });

  it("should render Assessment Agenda at /assessment-agenda", async () => {
    renderAtRoute("/assessment-agenda");
    expect(await screen.findByText("Assessment Agenda Page")).toBeInTheDocument();
  });

  it("should render Notifications at /notifications", async () => {
    renderAtRoute("/notifications");
    expect(await screen.findByText("Notification Center Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN,INSTRUCTOR,STUDENT");
  });

  it("should render Evolution at /evolution", async () => {
    renderAtRoute("/evolution");
    expect(await screen.findByText("Evolution Page")).toBeInTheDocument();
  });

  it("should render Reports at /reports", async () => {
    renderAtRoute("/reports");
    expect(await screen.findByText("Reports Page")).toBeInTheDocument();
  });

  it("should render AI Chat at /ai", async () => {
    renderAtRoute("/ai");
    expect(await screen.findByText("AI Chat Page")).toBeInTheDocument();
  });

  it("should render Settings at /settings", async () => {
    renderAtRoute("/settings");
    expect(await screen.findByText("Settings Page")).toBeInTheDocument();
  });

  it("should redirect unknown routes to Login", async () => {
    renderAtRoute("/rota-inexistente");
    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });
});

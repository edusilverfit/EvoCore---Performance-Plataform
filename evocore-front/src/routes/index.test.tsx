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

vi.mock("../pages/PublicMembershipPlans", () => ({
  default: () => <div>Public Membership Plans Page</div>,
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

vi.mock("../pages/OperationsHealth", () => ({
  default: () => <div>Operations Health Page</div>,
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

  it("should render Login at the root route", () => {
    renderAtRoute("/");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("should render Login at /login", () => {
    renderAtRoute("/login");
    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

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

  it("should render public membership plans at /plans", () => {
    renderAtRoute("/plans");
    expect(screen.getByText("Public Membership Plans Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the public gym registration page", () => {
    renderAtRoute("/register-gym");
    expect(screen.getByText("Gym Registration Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the public academy page by slug", () => {
    renderAtRoute("/academia/evo-fitness-123abc");
    expect(screen.getByText("Public Gym Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render academy-specific student registration", () => {
    renderAtRoute("/academia/evo-fitness-123abc/cadastro");
    expect(screen.getByText("Student Registration Page")).toBeInTheDocument();
    expect(screen.queryByTestId("protected-route")).not.toBeInTheDocument();
  });

  it("should render the protected gym profile setup page", () => {
    renderAtRoute("/gym-profile");
    expect(screen.getByText("Gym Profile Setup Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Dashboard at /dashboard", () => {
    renderAtRoute("/dashboard");
    expect(screen.getByText("Dashboard Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Operations Health at /operations-health for administrators", () => {
    renderAtRoute("/operations-health");
    expect(screen.getByText("Operations Health Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Financial Dashboard at /financial for administrators", () => {
    renderAtRoute("/financial");
    expect(screen.getByText("Financial Dashboard Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN");
  });

  it("should render Students at /students", () => {
    renderAtRoute("/students");
    expect(screen.getByText("Students Page")).toBeInTheDocument();
  });

  it("should render Student Profile at /students/:id", () => {
    renderAtRoute("/students/123");
    expect(screen.getByText("Student Profile Page")).toBeInTheDocument();
  });

  it("should render Workouts with ADMIN and INSTRUCTOR permissions", () => {
    renderAtRoute("/workouts");
    expect(screen.getByText("Workouts Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN,INSTRUCTOR");
  });

  it("should render Assessments at /assessments", () => {
    renderAtRoute("/assessments");
    expect(screen.getByText("Assessments Page")).toBeInTheDocument();
  });

  it("should render Assessment Agenda at /assessment-agenda", () => {
    renderAtRoute("/assessment-agenda");
    expect(screen.getByText("Assessment Agenda Page")).toBeInTheDocument();
  });

  it("should render Notifications at /notifications", () => {
    renderAtRoute("/notifications");
    expect(screen.getByText("Notification Center Page")).toBeInTheDocument();
    expect(screen.getByTestId("protected-route")).toHaveAttribute("data-roles", "ADMIN,INSTRUCTOR,STUDENT");
  });

  it("should render Evolution at /evolution", () => {
    renderAtRoute("/evolution");
    expect(screen.getByText("Evolution Page")).toBeInTheDocument();
  });

  it("should render Reports at /reports", () => {
    renderAtRoute("/reports");
    expect(screen.getByText("Reports Page")).toBeInTheDocument();
  });

  it("should render AI Chat at /ai", () => {
    renderAtRoute("/ai");
    expect(screen.getByText("AI Chat Page")).toBeInTheDocument();
  });

  it("should render Settings at /settings", () => {
    renderAtRoute("/settings");
    expect(screen.getByText("Settings Page")).toBeInTheDocument();
  });

  it("should redirect unknown routes to Login", async () => {
    renderAtRoute("/rota-inexistente");
    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });
});

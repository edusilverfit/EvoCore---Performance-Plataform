import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudentPortal from ".";
import { api } from "../../services/api";

vi.mock("../../services/api", () => ({ api: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../../components/ManagementLayout", () => ({
  default: ({ title, children }: { title: string; children: React.ReactNode }) => <main><h1>{title}</h1>{children}</main>,
}));
vi.mock("../../components/ExercisePerformanceTracker", () => ({ default: () => null }));
vi.mock("../../components/WorkoutSessions", () => ({ default: () => null }));

const plan = { id: "plan-1", name: "Mensal", price: 120, durationMonths: 1 };
const portal = {
  student: { id: "student-1", name: "Ana Silva", email: "ana@example.com", active: true },
  activeEnrollment: null,
  pendingEnrollment: null,
  workouts: [],
  assessments: [
    { id: "a1", createdAt: "2026-05-10T12:00:00Z", weight: 80, height: 1.7, bodyFatPercentage: 20, muscleMass: 30, bmi: 27, observations: null },
    { id: "a2", createdAt: "2026-06-10T12:00:00Z", weight: 78, height: 1.7, bodyFatPercentage: 19, muscleMass: 31, bmi: 26, observations: null },
  ],
  payments: [],
  attendance: [{ id: "c1", checkInAt: "2026-06-10T12:00:00Z" }],
  metrics: { totalAttendances: 1, totalAssessments: 2, totalPayments: 0, overduePayments: 0 },
};

describe("StudentPortal product flows", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.get).mockImplementation((url) => Promise.resolve({
      data: { data: url === "/api/plans/public" ? [plan] : portal },
    } as never));
  });

  it("shows attendance and assessment progress together", async () => {
    render(<StudentPortal />);
    await screen.findByText("Ana Silva");
    expect(screen.getByRole("heading", { name: "Frequência recente" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Evolução de peso" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Indicador"), { target: { value: "muscleMass" } });
    expect(screen.getByRole("img", { name: "Evolução de massa muscular" })).toBeInTheDocument();
  });

  it("requests a plan and displays the pending enrollment", async () => {
    vi.mocked(api.post).mockImplementation(async () => {
      vi.mocked(api.get).mockImplementation((url) => Promise.resolve({
        data: { data: url === "/api/plans/public" ? [plan] : {
          ...portal, pendingEnrollment: { endDate: "2026-07-10T12:00:00Z", plan },
        } },
      } as never));
      return {} as never;
    });
    render(<StudentPortal />);
    fireEvent.click(await screen.findByRole("button", { name: /Mensal/ }));
    fireEvent.change(screen.getByLabelText("Forma de pagamento"), { target: { value: "CREDIT_CARD" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar para pagamento" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/enrollments/me", { planId: "plan-1", paymentMethod: "CREDIT_CARD" }));
    expect(await screen.findByText("Contratação aguardando pagamento")).toBeInTheDocument();
  });

  it("shows enrollment errors without leaving the portal", async () => {
    vi.mocked(api.post).mockRejectedValue(new Error("Falha na contratação"));
    render(<StudentPortal />);
    fireEvent.click(await screen.findByRole("button", { name: /Mensal/ }));
    fireEvent.change(screen.getByLabelText("Forma de pagamento"), { target: { value: "CREDIT_CARD" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar para pagamento" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import EnrollmentModal from "./EnrollmentModal";
import { api } from "../services/api";
import { showError, showSuccess } from "../utils/toast";

vi.mock("../services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("../utils/toast", () => ({
  getErrorMessage: vi.fn((_error, fallback) => fallback),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

const student = {
  id: "student-123",
  active: true,
  user: { name: "João Silva", email: "joao@example.com" },
};

const plans = [
  {
    id: "plan-123",
    name: "Plano Mensal",
    price: 129.9,
    durationMonths: 1,
    active: true,
  },
];

describe("EnrollmentModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data: { data: plans } });
    vi.mocked(api.post).mockResolvedValue({ data: { success: true } });
  });

  it("loads active plans and displays the selected student", async () => {
    render(<EnrollmentModal student={student} onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(await screen.findByRole("option", {
      name: /Plano Mensal/,
    })).toBeInTheDocument();
    expect(screen.getByText(/João Silva/)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/plans");
  });

  it("creates an enrollment and notifies the parent", async () => {
    const onSuccess = vi.fn();

    render(<EnrollmentModal student={student} onClose={vi.fn()} onSuccess={onSuccess} />);

    fireEvent.change(await screen.findByLabelText("Forma de pagamento"), { target: { value: "PIX" } });
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar matrícula" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/api/enrollments", {
        studentId: "student-123",
        planId: "plan-123",
        paymentMethod: "PIX",
      });
      expect(onSuccess).toHaveBeenCalledOnce();
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Matrícula criada e parcelas geradas com sucesso."
    );
  });

  it("shows an empty state when there are no active plans", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { data: [] } });

    render(<EnrollmentModal student={student} onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(await screen.findByText(/Nenhum plano ativo foi encontrado/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar matrícula" })).not.toBeInTheDocument();
  });

  it("shows an error when enrollment creation fails", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new Error("Falha"));

    render(<EnrollmentModal student={student} onClose={vi.fn()} onSuccess={vi.fn()} />);

    fireEvent.change(await screen.findByLabelText("Forma de pagamento"), { target: { value: "PIX" } });
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar matrícula" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível criar a matrícula."
    );
    expect(showError).toHaveBeenCalled();
  });
});

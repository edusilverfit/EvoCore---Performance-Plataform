import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EditStudentModal from "./EditStudentModal";
import type { StudentOption } from "../hooks/useStudents";
import { api } from "../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../utils/toast";

vi.mock("../services/api", () => ({
  api: {
    put: vi.fn(),
  },
}));

vi.mock("../utils/toast", () => ({
  getErrorMessage: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

describe("EditStudentModal", () => {
  const student = {
    id: "student-123",
    phone: "11999999999",
    address: "Rua das Flores, 100",
    active: true,
    user: {
      name: "Eduardo",
      email: "eduardo@email.com",
    },
  } as StudentOption;

  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(api.put).mockResolvedValue({});
    vi.mocked(getErrorMessage).mockReturnValue(
      "Não foi possível atualizar o aluno."
    );
    onSuccess.mockResolvedValue(undefined);
  });

  it("should render the modal title", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Editar aluno" })
    ).toBeInTheDocument();
  });

  it("should render the student's information", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByDisplayValue("Eduardo")).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("eduardo@email.com")
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("11999999999")
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("Rua das Flores, 100")
    ).toBeInTheDocument();
  });

  it("should render the student as active", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByRole("checkbox")).toBeChecked();
  });

  it("should disable the name and email fields", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByDisplayValue("Eduardo")).toBeDisabled();
    expect(
      screen.getByDisplayValue("eduardo@email.com")
    ).toBeDisabled();
  });

  it("should update the phone and address fields", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText("Telefone"), {
      target: { value: "11888888888" },
    });

    fireEvent.change(screen.getByLabelText("Endereço"), {
      target: { value: "Avenida Brasil, 200" },
    });

    expect(
      screen.getByDisplayValue("11888888888")
    ).toBeInTheDocument();

    expect(
      screen.getByDisplayValue("Avenida Brasil, 200")
    ).toBeInTheDocument();
  });

  it("should update the student's active status", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("checkbox"));

    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("should close the modal when clicking the close button", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should close the modal when clicking Cancelar", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should close the modal when pressing Escape", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should close the modal when clicking the backdrop", () => {
    const { getByRole } = render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.mouseDown(getByRole("presentation"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should not close the modal when clicking inside the dialog", () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.mouseDown(screen.getByRole("dialog"));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("should submit the updated student data successfully", async () => {
    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText("Telefone"), {
      target: { value: " 11888888888 " },
    });

    fireEvent.change(screen.getByLabelText("Endereço"), {
      target: { value: " Avenida Paulista, 500 " },
    });

    fireEvent.click(screen.getByRole("button", {
      name: "Salvar alterações",
    }));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith("/students/student-123", {
        phone: "11888888888",
        address: "Avenida Paulista, 500",
        active: true,
      });
    });

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(showSuccess).toHaveBeenCalledWith(
      "Dados do aluno atualizados."
    );
  });

  it("should show an error when the API request fails", async () => {
    vi.mocked(api.put).mockRejectedValue(new Error("Erro na API"));

    vi.mocked(getErrorMessage).mockReturnValue(
      "Falha ao atualizar aluno."
    );

    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", {
      name: "Salvar alterações",
    }));

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Falha ao atualizar aluno.");

    expect(showError).toHaveBeenCalledWith(
      "Falha ao atualizar aluno."
    );

    expect(onClose).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("should show an error when onSuccess fails", async () => {
    onSuccess.mockRejectedValue(new Error("Erro ao atualizar dados"));

    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", {
      name: "Salvar alterações",
    }));

    await waitFor(() => {
      expect(showError).toHaveBeenCalled();
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it("should reset the fields when the student changes", () => {
    const { rerender } = render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText("Telefone"), {
      target: { value: "11888888888" },
    });

    const updatedStudent = {
      ...student,
      phone: "11777777777",
      address: "Nova Rua, 300",
      active: false,
    } as StudentOption;

    rerender(
      <EditStudentModal
        student={updatedStudent}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(
      screen.getByDisplayValue("11777777777")
    ).toBeInTheDocument();

    expect(
      screen.getByDisplayValue("Nova Rua, 300")
    ).toBeInTheDocument();

    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("should render empty values when student phone and address are missing", () => {
    const studentWithoutContact = {
      ...student,
      phone: null,
      address: null,
    } as StudentOption;

    render(
      <EditStudentModal
        student={studentWithoutContact}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByLabelText("Telefone")).toHaveValue("");
    expect(screen.getByLabelText("Endereço")).toHaveValue("");
  });

  it("should render empty name and email when user information is missing", () => {
    const studentWithoutUser = {
      ...student,
      user: undefined,
    } as StudentOption;

    render(
      <EditStudentModal
        student={studentWithoutUser}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByLabelText("Nome")).toHaveValue("");
    expect(screen.getByLabelText("E-mail")).toHaveValue("");
  });

  it("should not close the modal when pressing Escape while loading", async () => {
    let resolveRequest!: (value: unknown) => void;

    vi.mocked(api.put).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        })
    );

    render(
      <EditStudentModal
        student={student}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Salvar alterações" })
    );

    expect(
      await screen.findByRole("button", { name: "Salvando..." })
    ).toBeDisabled();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();

    resolveRequest({});

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
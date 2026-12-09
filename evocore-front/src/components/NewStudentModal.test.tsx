import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import NewStudentModal from "./NewStudentModal";
import type { StudentOption } from "../hooks/useStudents";
import { api } from "../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../utils/toast";

vi.mock("../services/api", () => ({
  api: {
    post: vi.fn(),
  },
}));

vi.mock("../utils/toast", () => ({
  getErrorMessage: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

describe("NewStudentModal", () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  const createdStudent = {
    id: "student-123",
    phone: "11999999999",
    address: "Rua das Flores, 100",
    active: true,
    user: {
      name: "Eduardo",
      email: "eduardo@email.com",
    },
  } as StudentOption;

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(api.post).mockResolvedValue({
      data: {
        data: createdStudent,
      },
    });

    vi.mocked(getErrorMessage).mockReturnValue(
      "Erro ao cadastrar aluno."
    );

    onSuccess.mockResolvedValue(undefined);
  });

  function fillRequiredFields() {
    fireEvent.change(screen.getByPlaceholderText("Nome"), {
      target: { value: "Eduardo Machado" },
    });

    fireEvent.change(screen.getByPlaceholderText("Email"), {
      target: { value: "eduardo@email.com" },
    });

    fireEvent.change(screen.getByPlaceholderText("Senha"), {
      target: { value: "123456" },
    });
  }

  it("should render the modal title", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Novo Aluno" })
    ).toBeInTheDocument();
  });

  it("should render all form fields", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByPlaceholderText("Nome")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Email")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Senha")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Telefone")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Endereço")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Data de nascimento")
    ).toBeInTheDocument();
  });

  it("should render the action buttons", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(
      screen.getByRole("button", { name: "Cancelar" })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Salvar" })
    ).toBeInTheDocument();
  });

  it("should update the form fields", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByPlaceholderText("Nome"), {
      target: { value: "Eduardo" },
    });

    fireEvent.change(screen.getByPlaceholderText("Email"), {
      target: { value: "eduardo@email.com" },
    });

    fireEvent.change(screen.getByPlaceholderText("Senha"), {
      target: { value: "123456" },
    });

    fireEvent.change(screen.getByPlaceholderText("Telefone"), {
      target: { value: "11999999999" },
    });

    fireEvent.change(screen.getByPlaceholderText("Endereço"), {
      target: { value: "Rua das Flores" },
    });

    fireEvent.change(screen.getByLabelText("Data de nascimento"), {
      target: { value: "1995-05-20" },
    });

    expect(screen.getByPlaceholderText("Nome")).toHaveValue("Eduardo");
    expect(screen.getByPlaceholderText("Email")).toHaveValue(
      "eduardo@email.com"
    );
    expect(screen.getByPlaceholderText("Senha")).toHaveValue("123456");
    expect(screen.getByPlaceholderText("Telefone")).toHaveValue(
      "11999999999"
    );
    expect(screen.getByPlaceholderText("Endereço")).toHaveValue(
      "Rua das Flores"
    );
    expect(screen.getByLabelText("Data de nascimento")).toHaveValue(
      "1995-05-20"
    );
  });

  it("should mark the required fields correctly", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByPlaceholderText("Nome")).toBeRequired();
    expect(screen.getByPlaceholderText("Email")).toBeRequired();
    expect(screen.getByPlaceholderText("Senha")).toBeRequired();

    expect(screen.getByPlaceholderText("Telefone")).not.toBeRequired();
    expect(screen.getByPlaceholderText("Endereço")).not.toBeRequired();
  });

  it("should close the modal when clicking Cancelar", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should close the modal when pressing Escape", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should close the modal when clicking the backdrop", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.mouseDown(screen.getByRole("presentation"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("should not close the modal when clicking inside the content", () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.mouseDown(screen.getByRole("heading", {
      name: "Novo Aluno",
    }));

    expect(onClose).not.toHaveBeenCalled();
  });

  it("should submit the student data successfully", async () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.change(screen.getByPlaceholderText("Telefone"), {
      target: { value: "11999999999" },
    });

    fireEvent.change(screen.getByPlaceholderText("Endereço"), {
      target: { value: "Rua das Flores, 100" },
    });

    fireEvent.change(screen.getByLabelText("Data de nascimento"), {
      target: { value: "1995-05-20" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/students", {
        name: "Eduardo Machado",
        email: "eduardo@email.com",
        password: "123456",
        phone: "11999999999",
        address: "Rua das Flores, 100",
        birthDate: "1995-05-20",
      });
    });

    expect(onSuccess).toHaveBeenCalledWith(createdStudent);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(showSuccess).toHaveBeenCalledWith(
      "Aluno cadastrado com sucesso."
    );
  });

  it("should trim text fields before submitting", async () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fireEvent.change(screen.getByPlaceholderText("Nome"), {
      target: { value: "  Eduardo Machado  " },
    });

    fireEvent.change(screen.getByPlaceholderText("Email"), {
      target: { value: "  eduardo@email.com  " },
    });

    fireEvent.change(screen.getByPlaceholderText("Senha"), {
      target: { value: "123456" },
    });

    fireEvent.change(screen.getByPlaceholderText("Telefone"), {
      target: { value: " 11999999999 " },
    });

    fireEvent.change(screen.getByPlaceholderText("Endereço"), {
      target: { value: " Rua das Flores " },
    });

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/students",
        expect.objectContaining({
          name: "Eduardo Machado",
          email: "eduardo@email.com",
          phone: "11999999999",
          address: "Rua das Flores",
        })
      );
    });
  });

  it("should send undefined for empty optional fields", async () => {
    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/students", {
        name: "Eduardo Machado",
        email: "eduardo@email.com",
        password: "123456",
        phone: undefined,
        address: undefined,
        birthDate: undefined,
      });
    });
  });

  it("should show an error when the API request fails", async () => {
    vi.mocked(api.post).mockRejectedValue(new Error("API error"));

    vi.mocked(getErrorMessage).mockReturnValue(
      "Não foi possível cadastrar o aluno."
    );

    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Não foi possível cadastrar o aluno.");

    expect(showError).toHaveBeenCalledWith(
      "Não foi possível cadastrar o aluno."
    );

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("should show an error when onSuccess fails", async () => {
    onSuccess.mockRejectedValue(new Error("Callback error"));

    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => {
      expect(showError).toHaveBeenCalled();
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(showSuccess).not.toHaveBeenCalled();
  });

  it("should display the loading state while submitting", async () => {
    let resolveRequest!: (value: unknown) => void;

    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }) as ReturnType<typeof api.post>
    );

    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(
      await screen.findByRole("button", { name: "Salvando..." })
    ).toBeDisabled();

    resolveRequest({
      data: {
        data: createdStudent,
      },
    });

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("should not close the modal with Escape while submitting", async () => {
    let resolveRequest!: (value: unknown) => void;

    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }) as ReturnType<typeof api.post>
    );

    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await screen.findByRole("button", { name: "Salvando..." });

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();

    resolveRequest({
      data: {
        data: createdStudent,
      },
    });

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("should not close the modal by clicking the backdrop while submitting", async () => {
    let resolveRequest!: (value: unknown) => void;

    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }) as ReturnType<typeof api.post>
    );

    render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    fillRequiredFields();

    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await screen.findByRole("button", { name: "Salvando..." });

    fireEvent.mouseDown(screen.getByRole("presentation"));

    expect(onClose).not.toHaveBeenCalled();

    resolveRequest({
      data: {
        data: createdStudent,
      },
    });

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it("should remove the Escape event listener when unmounted", () => {
    const { unmount } = render(
      <NewStudentModal
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );

    unmount();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
  });
});
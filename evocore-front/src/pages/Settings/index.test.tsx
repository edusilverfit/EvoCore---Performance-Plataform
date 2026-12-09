import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { ReactNode } from "react";

import Settings from "./index";

vi.mock("../../components/ManagementLayout", () => ({
  default: ({
    title,
    description,
    children,
  }: {
    title: string;
    description: string;
    children: ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </main>
  ),
}));

function LocationDisplay() {
  const location = useLocation();

  return <div data-testid="location">{location.pathname}</div>;
}

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={["/settings"]}>
      <Settings />
      <LocationDisplay />
    </MemoryRouter>
  );
}

function setUser(
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT",
  name = "Eduardo Machado",
  email = "eduardo@email.com"
) {
  localStorage.setItem("token", "fake-token");
  localStorage.setItem(
    "user",
    JSON.stringify({ name, email, role })
  );
}

describe("Settings", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("should render the page title and description", () => {
    renderSettings();

    expect(
      screen.getByRole("heading", { name: "Configurações" })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Consulte os dados da conta e gerencie sua sessão."
      )
    ).toBeInTheDocument();
  });

  it("should render the account section", () => {
    renderSettings();

    expect(
      screen.getByRole("heading", { name: "Minha conta" })
    ).toBeInTheDocument();
  });

  it("should display the stored user information", () => {
    setUser("ADMIN");
    renderSettings();

    expect(screen.getByText("Eduardo Machado")).toBeInTheDocument();
    expect(screen.getByText("eduardo@email.com")).toBeInTheDocument();
    expect(screen.getByText("Administrador")).toBeInTheDocument();
  });

  it.each([
    ["ADMIN", "Administrador"],
    ["INSTRUCTOR", "Instrutor"],
    ["STUDENT", "Aluno"],
  ] as const)(
    "should display the correct label for the %s role",
    (role, label) => {
      setUser(role);
      renderSettings();

      expect(screen.getByText(label)).toBeInTheDocument();
    }
  );

  it("should display default information when no user exists", () => {
    renderSettings();

    const notInformed = screen.getAllByText("Não informado");

    expect(notInformed).toHaveLength(3);
  });

  it("should display default information when name and email are empty", () => {
    setUser("ADMIN", "", "");
    renderSettings();

    const notInformed = screen.getAllByText("Não informado");

    expect(notInformed).toHaveLength(2);
    expect(screen.getByText("Administrador")).toBeInTheDocument();
  });

  it("should render the account update information", () => {
    renderSettings();

    expect(
      screen.getByText(
        /Para alterar seus dados cadastrais, solicite a atualização a um administrador do sistema./
      )
    ).toBeInTheDocument();
  });

  it("should render the session section", () => {
    renderSettings();

    expect(
      screen.getByRole("heading", { name: "Sessão" })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Encerre o acesso à sua conta neste dispositivo."
      )
    ).toBeInTheDocument();
  });

  it("should render the logout button", () => {
    renderSettings();

    expect(
      screen.getByRole("button", { name: "Sair da conta" })
    ).toBeInTheDocument();
  });

  it("should remove authentication data and redirect after logout", () => {
    setUser("ADMIN");
    renderSettings();

    fireEvent.click(
      screen.getByRole("button", { name: "Sair da conta" })
    );

    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/");
  });
});
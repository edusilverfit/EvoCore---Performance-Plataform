import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  act,
} from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

import Sidebar, { SidebarNavigation } from "./sidebar";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

function LocationDisplay() {
  const location = useLocation();

  return <div data-testid="location">{location.pathname}</div>;
}

function renderSidebar(initialRoute = "/dashboard") {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <Sidebar />
      <LocationDisplay />
    </MemoryRouter>
  );
}

function setUser(
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT",
  name = "Eduardo",
  email = "eduardo@email.com"
) {
  localStorage.setItem("token", "fake-token");
  localStorage.setItem(
    "user",
    JSON.stringify({ name, email, role })
  );
}

describe("SidebarNavigation", () => {
  it("should display navigation items for ADMIN", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="ADMIN"
          unreadCount={0}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("Financeiro")).toBeInTheDocument();
    expect(screen.getByText("Minha academia")).toBeInTheDocument();
    expect(screen.getByText("Alunos")).toBeInTheDocument();
    expect(screen.getByText("Treinos")).toBeInTheDocument();
    expect(screen.getByText("Avaliações")).toBeInTheDocument();
    expect(screen.getByText("Agenda de Avaliações")).toBeInTheDocument();
    expect(screen.getByText("Notificações")).toBeInTheDocument();
    expect(screen.getByText("Evolução")).toBeInTheDocument();
    expect(screen.getByText("Relatórios")).toBeInTheDocument();
    expect(screen.getByText("EvoCore AI")).toBeInTheDocument();
    expect(screen.getByText("Configurações")).toBeInTheDocument();
  });

  it("should display only permitted navigation items for INSTRUCTOR", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="INSTRUCTOR"
          unreadCount={0}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("Treinos")).toBeInTheDocument();
    expect(screen.getByText("Avaliações")).toBeInTheDocument();
    expect(screen.getByText("Notificações")).toBeInTheDocument();
    expect(screen.getByText("Evolução")).toBeInTheDocument();
    expect(screen.getByText("EvoCore AI")).toBeInTheDocument();
    expect(screen.getByText("Configurações")).toBeInTheDocument();
    expect(screen.queryByText("Minha academia")).not.toBeInTheDocument();

    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
    expect(screen.queryByText("Financeiro")).not.toBeInTheDocument();
    expect(screen.queryByText("Alunos")).not.toBeInTheDocument();
    expect(screen.queryByText("Relatórios")).not.toBeInTheDocument();
  });

  it("should display only permitted navigation items for STUDENT", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="STUDENT"
          unreadCount={0}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("Notificações")).toBeInTheDocument();
    expect(screen.getByText("Configurações")).toBeInTheDocument();

    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
    expect(screen.queryByText("Alunos")).not.toBeInTheDocument();
    expect(screen.queryByText("Treinos")).not.toBeInTheDocument();
    expect(screen.queryByText("Relatórios")).not.toBeInTheDocument();
  });

  it("should not display navigation items when role is null", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role={null}
          unreadCount={0}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("navigation", {
        name: "Navegação principal",
      })
    ).toBeEmptyDOMElement();
  });

  it("should display the unread notification count", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="ADMIN"
          unreadCount={5}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByLabelText("5 não lidas")).toBeInTheDocument();
  });

  it("should display 99+ when unread count is greater than 99", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="ADMIN"
          unreadCount={150}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("99+")).toBeInTheDocument();
  });

  it("should not display the unread badge when count is zero", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="ADMIN"
          unreadCount={0}
          notificationsUnavailable={false}
        />
      </MemoryRouter>
    );

    expect(screen.queryByLabelText(/não lidas/)).not.toBeInTheDocument();
  });

  it("should display the unavailable notifications indicator", () => {
    render(
      <MemoryRouter>
        <SidebarNavigation
          role="ADMIN"
          unreadCount={null}
          notificationsUnavailable={true}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByLabelText("Não foi possível carregar notificações")
    ).toBeInTheDocument();
  });
});

describe("Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: {
          count: 3,
        },
      },
    });
  });

  it("should render the EvoCore brand", () => {
    setUser("ADMIN");
    renderSidebar();

    expect(screen.getByText("EVOCORE")).toBeInTheDocument();
    expect(screen.getByText("Performance Platform")).toBeInTheDocument();
  });

  it("should display the stored user information", () => {
  setUser("ADMIN", "Eduardo Machado", "eduardo@email.com");
  renderSidebar();

  expect(screen.getByText("Eduardo Machado")).toBeInTheDocument();
  expect(screen.getByText("eduardo@email.com")).toBeInTheDocument();

  const initials = screen.getAllByText("E");
  expect(initials).toHaveLength(2);
});

  it("should display default user information when no user exists", () => {
    renderSidebar();

    expect(screen.getByText("Usuário")).toBeInTheDocument();
    expect(screen.getByText("Conta Evocore")).toBeInTheDocument();
  });

  it("should load the unread notification count", async () => {
    setUser("ADMIN");
    renderSidebar();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/notifications/unread-count"
      );
    });

    expect(
      await screen.findByLabelText("3 não lidas")
    ).toBeInTheDocument();
  });

  it("should display an error indicator when notification loading fails", async () => {
    setUser("ADMIN");

    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao carregar notificações")
    );

    renderSidebar();

    expect(
      await screen.findByLabelText(
        "Não foi possível carregar notificações"
      )
    ).toBeInTheDocument();
  });

  it("should display an error indicator when the API response is invalid", async () => {
    setUser("ADMIN");

    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: {
          count: "inválido",
        },
      },
    });

    renderSidebar();

    expect(
      await screen.findByLabelText(
        "Não foi possível carregar notificações"
      )
    ).toBeInTheDocument();
  });

  it("should reload notifications when the update event is dispatched", async () => {
    setUser("ADMIN");
    renderSidebar();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(1);
    });

    window.dispatchEvent(
      new Event("evocore:notifications-updated")
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("should logout and redirect to the home page", () => {
    setUser("ADMIN");
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Sair" }));

    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent("/");
  });

  it("não deve atualizar o estado quando a requisição falhar após a desmontagem", async () => {
  let rejectRequest!: (reason: unknown) => void;

  vi.mocked(api.get).mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectRequest = reject;
    }) as never
  );

  setUser("ADMIN");

  const { unmount } = renderSidebar();

  expect(api.get).toHaveBeenCalledWith(
    "/notifications/unread-count"
  );

  unmount();

  await act(async () => {
    rejectRequest(new Error("Erro após desmontagem"));
  });

  expect(
    screen.queryByLabelText(
      "Não foi possível carregar notificações"
    )
  ).not.toBeInTheDocument();
});
});
import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";

import AccessControl from "./index";
import { api } from "../../services/api";

const {
  mockStart,
  mockStop,
  mockClear,
  mockInstances,
  mockDecode,
} = vi.hoisted(() => ({
  mockStart: vi.fn(),
  mockStop: vi.fn(),
  mockClear: vi.fn(),
  mockInstances: [] as any[],
  mockDecode: {
    callback: null as ((decodedText: string) => void) | null,
  },
}));

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("../../components/sidebar", () => ({
  default: () => <div data-testid="sidebar">Sidebar</div>,
}));

vi.mock("html5-qrcode", () => ({
  Html5Qrcode: vi.fn().mockImplementation(function () {
    const instance = {
      start: mockStart,
      stop: mockStop,
      clear: mockClear,
    };

    mockInstances.push(instance);

    return instance;
  }),
}));

const mockAttendances = [
  {
    id: "attendance-1",
    checkInAt: "2026-12-13T10:30:00.000Z",
    student: {
      id: "student-1",
      user: {
        name: "Eduardo Machado",
        email: "eduardo@email.com",
      },
    },
  },
];

describe("AccessControl", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockInstances.length = 0;
    mockDecode.callback = null;

   mockStart.mockImplementation(
  async (
    _camera: unknown,
    _config: unknown,
    onSuccess: (decodedText: string) => void,
    _onError: (errorMessage: string) => void
  ) => {
    mockDecode.callback = onSuccess;
  }
);

    mockStop.mockResolvedValue(undefined);
    mockClear.mockResolvedValue(undefined);

    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: mockAttendances,
      },
    } as never);

    vi.mocked(api.post).mockResolvedValue({
      data: {
        data: {},
      },
    } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("deve renderizar a página de controle de acesso", async () => {
    render(<AccessControl />);

    expect(
      screen.getByRole("heading", {
        name: "Controle de Acesso",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Leitor de QR Code",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Entradas de hoje",
      })
    ).toBeInTheDocument();

    expect(screen.getByTestId("sidebar")).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith("/attendance/today");
    });
  });

  it("deve exibir as entradas carregadas pela API", async () => {
    render(<AccessControl />);

    expect(
      await screen.findByText("Eduardo Machado")
    ).toBeInTheDocument();

    expect(
      screen.getByText("eduardo@email.com")
    ).toBeInTheDocument();

    expect(screen.getByText("1 entradas")).toBeInTheDocument();
  });

  it("deve exibir mensagem quando não houver entradas", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [],
      },
    } as never);

    render(<AccessControl />);

    expect(
      await screen.findByText("0 entradas")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Nenhuma entrada registrada.")
    ).toBeInTheDocument();
  });

  it("deve apresentar erro quando falhar ao carregar entradas", async () => {
    vi.mocked(api.get).mockRejectedValue(
      new Error("Erro na API")
    );

    render(<AccessControl />);

    expect(
      await screen.findByText("Erro ao carregar entradas")
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Não foi possível carregar as frequências de hoje."
      )
    ).toBeInTheDocument();
  });

  it("deve atualizar as entradas ao clicar no botão Atualizar", async () => {
    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Atualizar/i,
      })
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("deve iniciar a câmera com sucesso", async () => {
    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
  screen.getByRole("button", {
    name: /Iniciar câmera/i,
  })
);


await waitFor(() => {
  expect(mockStart).toHaveBeenCalledTimes(1);
});

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalledTimes(1);
    });

    expect(
      await screen.findByText(
        "Câmera ativa. Aponte para o QR Code do aluno."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /Parar câmera/i,
      })
    ).toBeInTheDocument();
  });

  it("deve apresentar erro quando não conseguir iniciar a câmera", async () => {
    mockStart.mockRejectedValue(
      new Error("Camera unavailable")
    );

    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    );

    expect(
      await screen.findByText(
        "Não foi possível acessar a câmera. Verifique as permissões do navegador."
      )
    ).toBeInTheDocument();
  });

  it("deve parar a câmera ao clicar no botão Parar câmera", async () => {
    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    );

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Parar câmera/i,
      })
    );

    await waitFor(() => {
      expect(mockStop).toHaveBeenCalledTimes(1);
      expect(mockClear).toHaveBeenCalledTimes(1);
    });

    expect(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    ).toBeInTheDocument();
  });

  it("deve autorizar o acesso quando o QR Code for válido", async () => {
    vi.mocked(api.post).mockResolvedValue({
      data: {
        data: {
          student: {
            id: "student-1",
            name: "Eduardo Machado",
            email: "eduardo@email.com",
          },
          attendance: mockAttendances[0],
        },
      },
    } as never);

    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    );

    await waitFor(() => {
      expect(mockDecode.callback).not.toBeNull();
    });

    mockDecode.callback?.("token-valido");

    expect(
      await screen.findByText("Acesso autorizado")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Entrada autorizada com sucesso!")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Aluno: Eduardo Machado")
    ).toBeInTheDocument();

    expect(api.post).toHaveBeenCalledWith(
      "/attendance/qr-check-in",
      {
        token: "token-valido",
      }
    );
  });

  it("deve negar o acesso quando o QR Code for inválido", async () => {
    vi.mocked(api.post).mockRejectedValue({
      response: {
        data: {
          message: "QR Code inválido ou expirado.",
        },
      },
    });

    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    );

    await waitFor(() => {
      expect(mockDecode.callback).not.toBeNull();
    });

    mockDecode.callback?.("token-invalido");

    expect(
      await screen.findByText("Acesso negado")
    ).toBeInTheDocument();

    expect(
      screen.getByText("QR Code inválido ou expirado.")
    ).toBeInTheDocument();
  });

  it("deve utilizar mensagem padrão quando a API não retornar mensagem de erro", async () => {
    vi.mocked(api.post).mockRejectedValue(
      new Error("Erro desconhecido")
    );

    render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    );

    await waitFor(() => {
      expect(mockDecode.callback).not.toBeNull();
    });

    mockDecode.callback?.("token-invalido");

    expect(
      await screen.findByText(
        "Não foi possível autorizar a entrada."
      )
    ).toBeInTheDocument();
  });

  it("deve limpar a câmera ao desmontar o componente", async () => {
    const { unmount } = render(<AccessControl />);

    await screen.findByText("Eduardo Machado");

    fireEvent.click(
      screen.getByRole("button", {
        name: /Iniciar câmera/i,
      })
    );

    await waitFor(() => {
      expect(mockStart).toHaveBeenCalled();
    });

    unmount();

    await waitFor(() => {
      expect(mockStop).toHaveBeenCalled();
      expect(mockClear).toHaveBeenCalled();
    });
  });
});
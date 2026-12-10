import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useInstructors } from "./useInstructors";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

const mockInstructors = [
  {
    id: "1",
    user: {
      name: "Carlos Silva",
    },
  },
  {
    id: "2",
    user: {
      name: "Mariana Souza",
    },
  },
];

describe("useInstructors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve carregar os instrutores ao inicializar o hook", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: mockInstructors,
      },
    } as never);

    const { result } = renderHook(() => useInstructors());

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.instructors).toEqual(mockInstructors);
    expect(result.current.error).toBe("");
    expect(api.get).toHaveBeenCalledWith("/api/instructors");
  });

  it("deve apresentar erro quando a resposta da API for inválida", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: null,
      },
    } as never);

    const { result } = renderHook(() => useInstructors());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.instructors).toEqual([]);
    expect(result.current.error).toBe(
      "Resposta inválida ao carregar instrutores."
    );
  });

  it("deve apresentar a mensagem de erro quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao buscar instrutores.")
    );

    const { result } = renderHook(() => useInstructors());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe("Erro ao buscar instrutores.");
    expect(result.current.instructors).toEqual([]);
  });

  it("deve apresentar mensagem padrão quando o erro não for uma instância de Error", async () => {
    vi.mocked(api.get).mockRejectedValueOnce("Erro desconhecido");

    const { result } = renderHook(() => useInstructors());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe(
      "Não foi possível carregar os instrutores."
    );
  });

  it("não deve atualizar o estado após a desmontagem do hook", async () => {
    let resolveRequest!: (value: unknown) => void;

    vi.mocked(api.get).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }) as never
    );

    const { result, unmount } = renderHook(() => useInstructors());

    expect(result.current.loading).toBe(true);

    unmount();

    resolveRequest({
      data: {
        data: mockInstructors,
      },
    });

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(1);
    });
  });

  it("não deve atualizar o estado quando a requisição falhar após a desmontagem", async () => {
  let rejectRequest!: (reason: unknown) => void;

  vi.mocked(api.get).mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectRequest = reject;
    }) as never
  );

  const { result, unmount } = renderHook(() => useInstructors());

  expect(result.current.loading).toBe(true);

  unmount();

  await act(async () => {
    rejectRequest(new Error("Erro após desmontagem"));
  });

  expect(result.current.loading).toBe(true);
  expect(result.current.error).toBe("");
  expect(result.current.instructors).toEqual([]);
});
});
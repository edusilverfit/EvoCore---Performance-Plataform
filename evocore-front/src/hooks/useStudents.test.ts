import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useStudents } from "./useStudents";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

const mockStudents = [
  {
    id: "1",
    active: true,
    phone: "11999999999",
    user: {
      name: "João Silva",
      email: "joao@email.com",
      active: true,
    },
  },
  {
    id: "2",
    active: true,
    phone: "11888888888",
    user: {
      name: "Maria Silva",
      email: "maria@email.com",
      active: true,
    },
  },
];

describe("useStudents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve carregar os alunos ao inicializar o hook", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: mockStudents,
      },
    } as never);

    const { result } = renderHook(() => useStudents());

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.students).toEqual(mockStudents);
    expect(result.current.error).toBe("");
    expect(api.get).toHaveBeenCalledWith("/students");
  });

  it("deve apresentar erro quando a resposta da API for inválida", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: null,
      },
    } as never);

    const { result } = renderHook(() => useStudents());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.students).toEqual([]);
    expect(result.current.error).toBe(
      "Resposta inválida ao carregar alunos."
    );
  });

  it("deve apresentar a mensagem de erro quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao buscar alunos.")
    );

    const { result } = renderHook(() => useStudents());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe("Erro ao buscar alunos.");
    expect(result.current.students).toEqual([]);
  });

  it("deve apresentar mensagem padrão quando o erro não for uma instância de Error", async () => {
    vi.mocked(api.get).mockRejectedValueOnce("Erro desconhecido");

    const { result } = renderHook(() => useStudents());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe(
      "Não foi possível carregar os alunos."
    );
  });

  it("deve recarregar os alunos quando reload for chamado", async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: {
          data: mockStudents,
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: [mockStudents[0]],
        },
      } as never);

    const { result } = renderHook(() => useStudents());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.students).toEqual(mockStudents);

    await act(async () => {
      await result.current.reload();
    });

    expect(result.current.students).toEqual([mockStudents[0]]);
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it("não deve permitir que uma requisição antiga sobrescreva uma mais recente", async () => {
    let resolveFirst!: (value: unknown) => void;

    const firstRequest = new Promise((resolve) => {
      resolveFirst = resolve;
    });

    vi.mocked(api.get)
      .mockReturnValueOnce(firstRequest as never)
      .mockResolvedValueOnce({
        data: {
          data: [mockStudents[1]],
        },
      } as never);

    const { result } = renderHook(() => useStudents());

    await act(async () => {
      await result.current.reload();
    });

    expect(result.current.students).toEqual([mockStudents[1]]);

    await act(async () => {
      resolveFirst({
        data: {
          data: [mockStudents[0]],
        },
      });

      await firstRequest;
    });

    expect(result.current.students).toEqual([mockStudents[1]]);
  });

  it("não deve apresentar erro de uma requisição antiga após uma mais recente ser concluída", async () => {
  let rejectFirst!: (reason: Error) => void;

  const firstRequest = new Promise((_, reject) => {
    rejectFirst = reject;
  });

  vi.mocked(api.get)
    .mockReturnValueOnce(firstRequest as never)
    .mockResolvedValueOnce({
      data: {
        data: [mockStudents[1]],
      },
    } as never);

  const { result } = renderHook(() => useStudents());

  await act(async () => {
    await result.current.reload();
  });

  expect(result.current.students).toEqual([mockStudents[1]]);
  expect(result.current.error).toBe("");

  await act(async () => {
    rejectFirst(new Error("Erro na requisição antiga."));
    await Promise.resolve();
  });

  expect(result.current.students).toEqual([mockStudents[1]]);
  expect(result.current.error).toBe("");
  expect(result.current.loading).toBe(false);
});
});
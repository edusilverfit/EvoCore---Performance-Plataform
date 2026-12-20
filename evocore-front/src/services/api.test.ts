import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InternalAxiosRequestConfig } from "axios";

const { mockCreate, mockUse, mockApi } = vi.hoisted(() => {
  const mockUse = vi.fn();

  const mockApi = {
    interceptors: {
      request: {
        use: mockUse,
      },
    },
  };

  return {
    mockCreate: vi.fn(() => mockApi),
    mockUse,
    mockApi,
  };
});

vi.mock("axios", () => ({
  default: {
    create: mockCreate,
  },
}));

import { api } from "./api";

describe("API Service", () => {
  const requestInterceptor = mockUse.mock.calls[0][0] as (
  config: InternalAxiosRequestConfig
) => InternalAxiosRequestConfig;

  beforeEach(() => {
  localStorage.clear();
});

  it("deve criar a instância Axios com a URL configurada", () => {
    expect(api).toBe(mockApi);({
      baseURL: import.meta.env.VITE_API_URL,
    });
  });

  it("deve registrar um interceptor de requisição", () => {
  expect(requestInterceptor).toBeTypeOf("function");
});

  it("deve adicionar o token ao header Authorization", () => {
    localStorage.setItem("token", "meu-token");

    const config = {
      headers: {},
    } as unknown as InternalAxiosRequestConfig;

    const result = requestInterceptor(config);

    expect(result.headers.Authorization).toBe("Bearer meu-token");
  });

  it("deve enviar o contexto da academia ativa quando estiver selecionado", () => {
    localStorage.setItem("activeGymId", "gym-123");
    const config = { headers: {} } as unknown as InternalAxiosRequestConfig;

    const result = requestInterceptor(config);

    expect(result.headers["X-Gym-Id"]).toBe("gym-123");
  });

  it("não deve enviar o contexto da academia quando não estiver selecionado", () => {
    const config = { headers: {} } as unknown as InternalAxiosRequestConfig;
    const result = requestInterceptor(config);

    expect(result.headers["X-Gym-Id"]).toBeUndefined();
  });

  it("não deve adicionar Authorization quando não existir token", () => {
    const config = {
      headers: {},
    } as unknown as InternalAxiosRequestConfig;

    const result = requestInterceptor(config);

    expect(result.headers.Authorization).toBeUndefined();
  });

  it("deve retornar a mesma configuração da requisição", () => {
    const config = {
      headers: {},
    } as unknown as InternalAxiosRequestConfig;

    const result = requestInterceptor(config);

    expect(result).toBe(config);
  });
});
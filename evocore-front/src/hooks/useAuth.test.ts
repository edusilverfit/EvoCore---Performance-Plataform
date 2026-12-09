import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useAuth } from "./useAuth";

describe("useAuth", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("deve iniciar como não autenticado quando não existir token", async () => {
    const { result } = renderHook(() => useAuth());

    expect(result.current.isAuthenticated).toBe(false);

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(false);
    });

    expect(localStorage.getItem("token")).toBeNull();
  });

  it("deve identificar usuário autenticado quando existir token", async () => {
    localStorage.setItem("token", "fake-token");

    const { result } = renderHook(() => useAuth());

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });
  });

  it("deve realizar login e armazenar o token", () => {
    const { result } = renderHook(() => useAuth());

    act(() => {
      result.current.login("novo-token");
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(localStorage.getItem("token")).toBe("novo-token");
  });

  it("deve realizar logout e remover o token", () => {
    localStorage.setItem("token", "fake-token");

    const { result } = renderHook(() => useAuth());

    act(() => {
      result.current.logout();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("deve permitir realizar login após o logout", () => {
    const { result } = renderHook(() => useAuth());

    act(() => {
      result.current.login("token-inicial");
    });

    expect(result.current.isAuthenticated).toBe(true);

    act(() => {
      result.current.logout();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem("token")).toBeNull();

    act(() => {
      result.current.login("novo-token");
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(localStorage.getItem("token")).toBe("novo-token");
  });
});
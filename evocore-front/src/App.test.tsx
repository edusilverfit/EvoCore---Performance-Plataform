import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";
import { showUnexpectedError } from "./utils/toast";

vi.mock("./routes", () => ({
  AppRoutes: () => <div data-testid="app-routes">Rotas da aplicação</div>,
}));

vi.mock("./utils/toast", () => ({
  showUnexpectedError: vi.fn(),
}));

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve renderizar as rotas da aplicação", () => {
    render(<App />);

    expect(screen.getByTestId("app-routes")).toBeInTheDocument();
  });

  it("deve exibir erro inesperado quando ocorrer um ErrorEvent", () => {
    render(<App />);

    window.dispatchEvent(new ErrorEvent("error"));

    expect(showUnexpectedError).toHaveBeenCalledTimes(1);
  });

  it("não deve exibir erro inesperado quando ocorrer um evento error comum", () => {
    render(<App />);

    window.dispatchEvent(new Event("error"));

    expect(showUnexpectedError).not.toHaveBeenCalled();
  });

  it("deve exibir erro inesperado quando ocorrer uma rejeição não tratada", () => {
    render(<App />);

    window.dispatchEvent(new Event("unhandledrejection"));

    expect(showUnexpectedError).toHaveBeenCalledTimes(1);
  });

  it("deve remover os listeners ao desmontar o componente", () => {
    const { unmount } = render(<App />);

    unmount();

    window.dispatchEvent(new ErrorEvent("error"));
    window.dispatchEvent(new Event("unhandledrejection"));

    expect(showUnexpectedError).not.toHaveBeenCalled();
  });
});
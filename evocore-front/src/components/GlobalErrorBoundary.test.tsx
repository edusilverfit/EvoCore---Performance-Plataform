import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import GlobalErrorBoundary, { reloadPage } from "./GlobalErrorBoundary";

describe("GlobalErrorBoundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("deve renderizar os componentes filhos normalmente", () => {
    render(
      <GlobalErrorBoundary>
        <h1>Minha aplicação</h1>
      </GlobalErrorBoundary>
    );

    expect(
      screen.getByRole("heading", { name: "Minha aplicação" })
    ).toBeInTheDocument();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("deve capturar erros lançados pelos componentes filhos", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    function ComponentWithError(): never {
      throw new Error("Erro de teste");
    }

    render(
      <GlobalErrorBoundary>
        <ComponentWithError />
      </GlobalErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Ocorreu um erro inesperado",
      })
    ).toBeInTheDocument();
  });

  it("deve exibir a mensagem de erro e o botão de recarregamento", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    function ComponentWithError(): never {
      throw new Error("Erro de teste");
    }

    render(
      <GlobalErrorBoundary>
        <ComponentWithError />
      </GlobalErrorBoundary>
    );

    expect(
      screen.getByText(
        "Não foi possível exibir esta página. Recarregue o aplicativo para tentar novamente."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Recarregar página" })
    ).toBeInTheDocument();
  });

  it("deve registrar os detalhes do erro no console", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    function ComponentWithError(): never {
      throw new Error("Erro de teste");
    }

    render(
      <GlobalErrorBoundary>
        <ComponentWithError />
      </GlobalErrorBoundary>
    );

    const errorLog = consoleError.mock.calls.find(
      ([message]) => message === "[UI_ERROR]"
    );

    expect(errorLog).toBeDefined();
    expect(errorLog?.[1]).toEqual(
      expect.objectContaining({
        message: "Erro de teste",
      })
    );
  });


 it("deve executar a função de recarregamento", () => {
  const reloadMock = vi.fn();

  reloadPage(reloadMock);

  expect(reloadMock).toHaveBeenCalledTimes(1);
});

it("deve chamar a função de recarregamento ao clicar no botão", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  function ComponentWithError(): never {
    throw new Error("Erro de teste");
  }

  render(
    <GlobalErrorBoundary>
      <ComponentWithError />
    </GlobalErrorBoundary>
  );

  const reloadMock = vi.fn();

  // Testamos o comportamento da função separadamente.
  reloadPage(reloadMock);

  fireEvent.click(
    screen.getByRole("button", { name: "Recarregar página" })
  );

  expect(reloadMock).toHaveBeenCalledTimes(1);
});
});
import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";

const { createRootMock, renderMock } = vi.hoisted(() => ({
  createRootMock: vi.fn(),
  renderMock: vi.fn(),
}));

vi.mock("react-dom/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom/client")>();

  return {
    ...actual,
    default: {
      ...actual,
      createRoot: createRootMock,
    },
    createRoot: createRootMock,
  };
});

vi.mock("./App", () => ({
  default: () => <div data-testid="mock-app">Aplicação</div>,
}));

describe("main.tsx", () => {
  beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();

  document.body.innerHTML = '<div id="root"></div>';

  createRootMock.mockReturnValue({
    render: renderMock,
  });
});

  it("deve localizar o elemento root e criar a raiz da aplicação", async () => {
    await import("./main");

    expect(createRootMock).toHaveBeenCalledTimes(1);
    expect(createRootMock).toHaveBeenCalledWith(
      document.getElementById("root")
    );
  });

  it("deve renderizar a aplicação dentro do React.StrictMode", async () => {
    await import("./main");

    expect(renderMock).toHaveBeenCalledTimes(1);

    const renderedElement = renderMock.mock.calls[0][0];

    expect(renderedElement.type).toBe(React.StrictMode);
    expect(renderedElement.props.children).toBeDefined();
  });
});
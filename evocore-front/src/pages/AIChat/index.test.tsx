import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AIChat from "./index";

const { postMock, showErrorMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  showErrorMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: { post: postMock },
}));

vi.mock("../../components/ManagementLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  showError: showErrorMock,
}));

vi.mock("lucide-react", () => {
  const Icon = () => null;
  return { Bot: Icon, Send: Icon, Sparkles: Icon, Trash2: Icon, UserRound: Icon };
});

describe("AIChat", () => {
  beforeEach(() => {
    postMock.mockReset();
    showErrorMock.mockReset();
  });

  it("sends a natural-language message and displays the assistant response", async () => {
    postMock.mockResolvedValue({
      data: { success: true, data: { message: "Encontrei Ana." } },
    });

    render(<AIChat />);
    fireEvent.change(screen.getByRole("textbox", { name: "Sua mensagem" }), {
      target: { value: "Encontre Ana" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    expect(await screen.findByText("Encontrei Ana.")).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledWith("/ai/chat", {
      messages: [{ role: "user", content: "Encontre Ana" }],
    });
  });

  it("shows a clear error when the chat request fails", async () => {
    postMock.mockRejectedValue(new Error("request failed"));

    render(<AIChat />);
    fireEvent.change(screen.getByRole("textbox", { name: "Sua mensagem" }), {
      target: { value: "Qual a receita?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Não foi possível enviar sua mensagem. Tente novamente."
      );
    });
    expect(showErrorMock).toHaveBeenCalled();
  });
});

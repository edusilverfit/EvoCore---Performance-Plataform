import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  fireEvent,
  render,
  screen,
} from "@testing-library/react";


import AIChat from ".";

const {
  mockPost,
  mockGetErrorMessage,
  mockShowError,
} = vi.hoisted(() => ({
  mockPost: vi.fn(),
  mockGetErrorMessage: vi.fn(),
  mockShowError: vi.fn(),
}));

vi.mock("../../components/ManagementLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    
    <div data-testid="management-layout">
      {children}
    </div>
  ),
}));

vi.mock("../../services/api", () => ({
  api: {
    post: mockPost,
  },
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: mockGetErrorMessage,
  showError: mockShowError,
}));

describe("AIChat", () => {
  beforeEach(() => {
    mockPost.mockReset();
    mockGetErrorMessage.mockReset();
    mockShowError.mockReset();
  });

  it("deve renderizar o layout e as informações do assistente", () => {
    render(<AIChat />);

    expect(screen.getByTestId("management-layout")).toBeInTheDocument();

    expect(
      screen.getByText("Assistente EvoCore")
    ).toBeInTheDocument();

    expect(
      screen.getByText("OpenAI · consultas somente leitura")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Como posso ajudar?")
    ).toBeInTheDocument();
  });

  it("deve exibir as perguntas sugeridas", () => {
    render(<AIChat />);

    expect(
      screen.getByText("Quais alunos estão inadimplentes?")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Qual foi a receita recebida neste mês?")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Encontre um aluno e resuma sua evolução física.")
    ).toBeInTheDocument();
  });

  it("deve iniciar com o botão de nova conversa desabilitado", () => {
    render(<AIChat />);

    expect(
      screen.getByRole("button", { name: /nova conversa/i })
    ).toBeDisabled();
  });

  it("deve iniciar com o botão de envio desabilitado", () => {
    render(<AIChat />);

    expect(
      screen.getByRole("button", { name: "Enviar mensagem" })
    ).toBeDisabled();
  });

  it("deve preencher o campo ao clicar em uma pergunta sugerida", () => {
  render(<AIChat />);

  const suggestion = screen.getByRole("button", {
    name: "Quais alunos estão inadimplentes?",
  });

  fireEvent.click(suggestion);

  expect(
    screen.getByLabelText("Sua mensagem")
  ).toHaveValue("Quais alunos estão inadimplentes?");
});

it("deve habilitar o botão de envio após preencher a mensagem", () => {
  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: {
      value: "Quais alunos estão inadimplentes?",
    },
  });

  expect(
    screen.getByRole("button", { name: "Enviar mensagem" })
  ).toBeEnabled();
});


it("deve enviar a mensagem para a API e exibir a resposta do assistente", async () => {
  mockPost.mockResolvedValue({
    data: {
      data: {
        message: "Existem 3 alunos inadimplentes.",
      },
    },
  });

  render(<AIChat />);

  fireEvent.change(screen.getByLabelText("Sua mensagem"), {
    target: {
      value: "Quais alunos estão inadimplentes?",
    },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  expect(
    await screen.findByText("Existem 3 alunos inadimplentes.")
  ).toBeInTheDocument();

  expect(mockPost).toHaveBeenCalledWith("/ai/chat", {
    messages: [
      {
        role: "user",
        content: "Quais alunos estão inadimplentes?",
      },
    ],
  });
});

it("deve limpar o campo após enviar uma mensagem", async () => {
  mockPost.mockResolvedValue({
    data: {
      data: {
        message: "Olá! Como posso ajudar?",
      },
    },
  });

  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: {
      value: "Olá!",
    },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  await screen.findByText("Olá! Como posso ajudar?");

  expect(textarea).toHaveValue("");
});

it("deve enviar a mensagem ao pressionar Enter", async () => {
  mockPost.mockResolvedValue({
    data: {
      data: {
        message: "Resposta pelo Enter.",
      },
    },
  });

  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: {
      value: "Teste de teclado",
    },
  });

  fireEvent.keyDown(textarea, {
    key: "Enter",
    shiftKey: false,
  });

  expect(
    await screen.findByText("Resposta pelo Enter.")
  ).toBeInTheDocument();

  expect(mockPost).toHaveBeenCalledTimes(1);
});


it("não deve enviar mensagem vazia", () => {
  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: { value: "   " },
  });

  expect(
    screen.getByRole("button", { name: "Enviar mensagem" })
  ).toBeDisabled();

  expect(mockPost).not.toHaveBeenCalled();
});

it("deve exibir erro quando a API retornar uma resposta inválida", async () => {
  mockPost.mockResolvedValue({
    data: {
      data: {
        message: "   ",
      },
    },
  });

  mockGetErrorMessage.mockReturnValue(
    "O assistente retornou uma resposta inválida."
  );

  render(<AIChat />);

  fireEvent.change(screen.getByLabelText("Sua mensagem"), {
    target: { value: "Olá!" },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  expect(
    await screen.findByRole("alert")
  ).toHaveTextContent("O assistente retornou uma resposta inválida.");

  expect(mockShowError).toHaveBeenCalledWith(
    "O assistente retornou uma resposta inválida."
  );
});

it("deve exibir erro quando a requisição falhar", async () => {
  const requestError = new Error("Erro de conexão");

  mockPost.mockRejectedValue(requestError);

  mockGetErrorMessage.mockReturnValue("Erro de conexão");

  render(<AIChat />);

  fireEvent.change(screen.getByLabelText("Sua mensagem"), {
    target: { value: "Olá!" },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  expect(
    await screen.findByRole("alert")
  ).toHaveTextContent("Erro de conexão");

  expect(mockGetErrorMessage).toHaveBeenCalledWith(
    requestError,
    "Não foi possível enviar sua mensagem. Tente novamente."
  );

  expect(mockShowError).toHaveBeenCalledWith("Erro de conexão");
});

it("deve permitir iniciar uma nova conversa após uma resposta", async () => {
  mockPost.mockResolvedValue({
    data: {
      data: {
        message: "Resposta do assistente.",
      },
    },
  });

  render(<AIChat />);

  fireEvent.change(screen.getByLabelText("Sua mensagem"), {
    target: { value: "Olá!" },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  expect(
    await screen.findByText("Resposta do assistente.")
  ).toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", { name: /nova conversa/i })
  );

  expect(
    screen.getByText("Como posso ajudar?")
  ).toBeInTheDocument();

  expect(
    screen.queryByText("Resposta do assistente.")
  ).not.toBeInTheDocument();
});

it("deve exibir o indicador de carregamento durante o envio", async () => {
  let resolveRequest!: (value: unknown) => void;

  mockPost.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
  );

  render(<AIChat />);

  fireEvent.change(screen.getByLabelText("Sua mensagem"), {
    target: { value: "Olá!" },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  expect(
    screen.getByRole("status")
  ).toHaveTextContent("EvoCore AI está pensando...");

  expect(
    screen.getByRole("button", { name: "Enviar mensagem" })
  ).toBeDisabled();

  resolveRequest({
    data: {
      data: {
        message: "Olá! Como posso ajudar?",
      },
    },
  });

  expect(
    await screen.findByText("Olá! Como posso ajudar?")
  ).toBeInTheDocument();

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});


it("não deve enviar a mensagem ao pressionar Shift + Enter", () => {
  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: { value: "Primeira linha" },
  });

  fireEvent.keyDown(textarea, {
    key: "Enter",
    shiftKey: true,
  });

  expect(mockPost).not.toHaveBeenCalled();

  expect(textarea).toHaveValue("Primeira linha");
});

it("deve enviar o histórico da conversa para a API", async () => {
  mockPost
    .mockResolvedValueOnce({
      data: { data: { message: "Resposta 1" } },
    })
    .mockResolvedValueOnce({
      data: { data: { message: "Resposta 2" } },
    });

  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");
  const sendButton = screen.getByRole("button", {
    name: "Enviar mensagem",
  });

  fireEvent.change(textarea, {
    target: { value: "Primeira pergunta" },
  });
  fireEvent.click(sendButton);

  await screen.findByText("Resposta 1");

  fireEvent.change(textarea, {
    target: { value: "Segunda pergunta" },
  });
  fireEvent.click(sendButton);

  await screen.findByText("Resposta 2");

  expect(mockPost).toHaveBeenLastCalledWith("/ai/chat", {
  messages: [
    { role: "user", content: "Primeira pergunta" },
    { role: "assistant", content: "Resposta 1" },
    { role: "user", content: "Segunda pergunta" },
  ],
});

});

it("deve limitar o histórico enviado à API às últimas 20 mensagens", async () => {
  mockPost.mockImplementation(async () => {
    const callNumber = mockPost.mock.calls.length;

    return {
      data: {
        data: {
          message: `Resposta ${callNumber}`,
        },
      },
    };
  });

  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");
  const sendButton = screen.getByRole("button", {
    name: "Enviar mensagem",
  });

  for (let i = 1; i <= 11; i++) {
    fireEvent.change(textarea, {
      target: { value: `Pergunta ${i}` },
    });

    fireEvent.click(sendButton);

    await screen.findByText(`Resposta ${i}`);
  }

  const lastRequest = mockPost.mock.calls[10][1];

  expect(lastRequest.messages).toHaveLength(20);

  expect(lastRequest.messages[0]).toEqual({
    role: "assistant",
    content: "Resposta 1",
  });

  expect(lastRequest.messages[19]).toEqual({
    role: "user",
    content: "Pergunta 11",
  });
});

it("deve limpar o erro ao iniciar uma nova conversa", async () => {
  mockPost.mockRejectedValueOnce(new Error("Erro de conexão"));

  mockGetErrorMessage.mockReturnValue("Erro de conexão");

  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: { value: "Olá!" },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  expect(
    await screen.findByRole("alert")
  ).toHaveTextContent("Erro de conexão");

  fireEvent.click(
    screen.getByRole("button", { name: /nova conversa/i })
  );

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  expect(
    screen.getByText("Como posso ajudar?")
  ).toBeInTheDocument();
});

it("não deve enviar quando o formulário é submetido vazio", () => {
  render(<AIChat />);

  const form = screen.getByLabelText("Sua mensagem").closest("form");

  fireEvent.submit(form!);

  expect(mockPost).not.toHaveBeenCalled();
});

it("não deve permitir envios duplicados durante uma requisição", () => {
  mockPost.mockImplementation(
    () => new Promise(() => {})
  );

  render(<AIChat />);

  const textarea = screen.getByLabelText("Sua mensagem");

  fireEvent.change(textarea, {
    target: { value: "Primeira mensagem" },
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Enviar mensagem" })
  );

  fireEvent.change(textarea, {
    target: { value: "Segunda mensagem" },
  });

  fireEvent.keyDown(textarea, {
    key: "Enter",
    shiftKey: false,
  });

  expect(mockPost).toHaveBeenCalledTimes(1);
});

it("deve rolar automaticamente para o final das mensagens", () => {
  const scrollIntoView = vi.fn();

  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });

  render(<AIChat />);

  expect(scrollIntoView).toHaveBeenCalledWith({
    behavior: "smooth",
  });

  delete (HTMLElement.prototype as any).scrollIntoView;
});
});
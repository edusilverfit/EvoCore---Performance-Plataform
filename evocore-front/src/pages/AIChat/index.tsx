import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Bot, Send, Sparkles, Trash2, UserRound } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";
import { getErrorMessage, showError } from "../../utils/toast";

type ChatMessage = {
  id: number;
  role: "user" | "assistant";
  content: string;
};

const suggestedQuestions = [
  "Quais alunos estão inadimplentes?",
  "Qual foi a receita recebida neste mês?",
  "Encontre um aluno e resuma sua evolução física.",
];

export default function AIChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const nextId = useRef(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const messagesEnd = messagesEndRef.current;
    if (typeof messagesEnd?.scrollIntoView === "function") {
      messagesEnd.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending]);

  async function sendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;

    const userMessage: ChatMessage = {
      id: ++nextId.current,
      role: "user",
      content,
    };
    const nextMessages = [...messages, userMessage].slice(-20);
    setMessages(nextMessages);
    setDraft("");
    setError("");
    setSending(true);

    try {
      const response = await api.post("/ai/chat", {
        messages: nextMessages.map(({ role, content: messageContent }) => ({
          role,
          content: messageContent,
        })),
      });
      const answer = response.data?.data?.message;
      if (typeof answer !== "string" || answer.trim().length === 0) {
        throw new Error("O assistente retornou uma resposta inválida.");
      }
      setMessages((current) => [
        ...current,
        { id: ++nextId.current, role: "assistant", content: answer },
      ]);
    } catch (requestError) {
      const message = getErrorMessage(
        requestError,
        "Não foi possível enviar sua mensagem. Tente novamente."
      );
      setError(message);
      showError(message);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function clearConversation() {
    setMessages([]);
    setError("");
  }

  return (
    <ManagementLayout
      title="EvoCore AI"
      description="Converse com seus dados de gestão usando linguagem natural."
    >
      <section className="mx-auto flex min-h-[min(72vh,760px)] max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
              <Sparkles size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold text-white">Assistente EvoCore</h2>
              <p className="text-xs text-slate-400">OpenAI · consultas somente leitura</p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearConversation}
            disabled={messages.length === 0 || sending}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={16} aria-hidden="true" />
            <span className="hidden sm:inline">Nova conversa</span>
          </button>
        </div>

        <div
          className="flex-1 space-y-5 overflow-y-auto p-4 md:p-6"
          aria-live="polite"
          aria-relevant="additions"
        >
          {messages.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-300">
                <Bot size={28} aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-white">
                Como posso ajudar?
              </h3>
              <p className="mt-2 max-w-md text-sm text-slate-400">
                Pergunte sobre alunos, pagamentos, receita ou evolução física.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {suggestedQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => setDraft(question)}
                    className="rounded-full border border-slate-700 px-3 py-2 text-left text-xs text-slate-300 transition hover:border-sky-500/60 hover:text-white"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => {
              const isUser = message.role === "user";
              const Icon = isUser ? UserRound : Bot;
              return (
                <article
                  key={message.id}
                  className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isUser
                        ? "bg-slate-800 text-slate-300"
                        : "bg-sky-500/15 text-sky-300"
                    }`}
                  >
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <p
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                      isUser
                        ? "bg-sky-500 text-slate-950"
                        : "border border-slate-800 bg-slate-900 text-slate-100"
                    }`}
                  >
                    {message.content}
                  </p>
                </article>
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-3 text-sm text-slate-400" role="status">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                <Bot size={18} aria-hidden="true" />
              </span>
              EvoCore AI está pensando...
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {error && (
          <p role="alert" className="mx-4 mb-3 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-300 md:mx-6">
            {error}
          </p>
        )}

        <form onSubmit={(event) => void sendMessage(event)} className="border-t border-slate-800 p-4 md:p-6">
          <label htmlFor="ai-chat-message" className="sr-only">
            Sua mensagem
          </label>
          <div className="flex items-end gap-3 rounded-2xl border border-slate-700 bg-slate-900 p-2 focus-within:border-sky-500/70">
            <textarea
              id="ai-chat-message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Pergunte sobre alunos, pagamentos ou avaliações..."
              maxLength={4000}
              rows={2}
              className="max-h-36 min-h-12 flex-1 resize-y bg-transparent px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Enviar mensagem"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send size={18} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">
            Consultas e resultados necessários podem ser processados pela OpenAI,
            incluindo dados financeiros e avaliações físicas. Confirme dados
            importantes no sistema; as respostas podem conter erros.
          </p>
        </form>
      </section>
    </ManagementLayout>
  );
}

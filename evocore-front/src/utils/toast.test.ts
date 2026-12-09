import { beforeEach, describe, expect, it, vi } from "vitest";
import { showSuccess, showError, showUnexpectedError, getErrorMessage } from "./toast";
import toast from "react-hot-toast";
import axios from "axios";

vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("Toast Utils", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("showSuccess", () => {
    it("deve exibir uma notificação de sucesso", () => {
      showSuccess("Operação realizada!");

      expect(toast.success).toHaveBeenCalledWith(
        "Operação realizada!",
        expect.objectContaining({
          duration: 4000,
          iconTheme: {
            primary: "#34d399",
            secondary: "#052e2b",
          },
        })
      );
    });

    it("deve disparar o evento de atualização das notificações", () => {
      const listener = vi.fn();

      window.addEventListener("evocore:notifications-updated", listener);

      showSuccess("Sucesso!");

      expect(listener).toHaveBeenCalledTimes(1);

      window.removeEventListener("evocore:notifications-updated", listener);
    });
  });

  describe("showError", () => {
    it("deve exibir uma notificação de erro", () => {
      showError("Falha ao salvar!");

      expect(toast.error).toHaveBeenCalledWith(
        "Falha ao salvar!",
        expect.objectContaining({
          duration: 6000,
          iconTheme: {
            primary: "#fb7185",
            secondary: "#4c0519",
          },
        })
      );
    });
  });

  describe("showUnexpectedError", () => {
    it("deve exibir uma mensagem de erro inesperado", () => {
      showUnexpectedError();

      expect(toast.error).toHaveBeenCalledWith(
        "Ocorreu um erro inesperado. Tente novamente.",
        expect.objectContaining({
          id: "evocore-global-runtime-error",
          duration: 6000,
        })
      );
    });
  });

  describe("getErrorMessage", () => {
    it("deve retornar a mensagem de um erro Axios", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(true);

      const error = {
        response: {
          data: {
            message: "Usuário não encontrado.",
          },
        },
      };

      expect(getErrorMessage(error, "Erro padrão")).toBe(
        "Usuário não encontrado."
      );
    });

    it("deve retornar o campo error quando message não existir", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(true);

      const error = {
        response: {
          data: {
            error: "Acesso negado.",
          },
        },
      };

      expect(getErrorMessage(error, "Erro padrão")).toBe("Acesso negado.");
    });

    it("deve retornar fallback quando a resposta Axios não possuir mensagem válida", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(true);

      const error = {
        response: {
          data: {
            message: 123,
            error: false,
          },
        },
      };

      expect(getErrorMessage(error, "Erro padrão")).toBe("Erro padrão");
    });

    it("deve retornar fallback quando a resposta Axios não possuir data", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(true);

      const error = {};

      expect(getErrorMessage(error, "Erro padrão")).toBe("Erro padrão");
    });

    it("deve retornar a mensagem de um erro comum", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(false);

      const error = new Error("Erro de conexão");

      expect(getErrorMessage(error, "Erro padrão")).toBe(
        "Erro de conexão"
      );
    });

    it("deve retornar fallback quando o erro comum não possuir mensagem", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(false);

      const error = new Error("");

      expect(getErrorMessage(error, "Erro padrão")).toBe("Erro padrão");
    });

    it("deve retornar fallback quando receber um valor que não seja Error", () => {
      vi.spyOn(axios, "isAxiosError").mockReturnValue(false);

      expect(getErrorMessage("erro", "Erro padrão")).toBe("Erro padrão");
    });
  });
});
import axios from "axios";
import toast from "react-hot-toast";

const toastOptions = {
  duration: 4000,
  style: {
    background: "#0f172a",
    color: "#f8fafc",
    border: "1px solid #334155",
    borderRadius: "14px",
    boxShadow: "0 16px 40px rgb(2 6 23 / 0.45)",
    padding: "14px 16px",
    fontSize: "14px",
    fontWeight: 600,
  },
};

export function showSuccess(message: string) {
  window.dispatchEvent(new Event("evocore:notifications-updated"));
  return toast.success(message, {
    ...toastOptions,
    iconTheme: {
      primary: "#34d399",
      secondary: "#052e2b",
    },
  });
}

export function showError(message: string) {
  return toast.error(message, {
    ...toastOptions,
    duration: 6000,
    iconTheme: {
      primary: "#fb7185",
      secondary: "#4c0519",
    },
  });
}

export function showUnexpectedError() {
  return toast.error("Ocorreu um erro inesperado. Tente novamente.", {
    ...toastOptions,
    id: "evocore-global-runtime-error",
    duration: 6000,
    iconTheme: {
      primary: "#fb7185",
      secondary: "#4c0519",
    },
  });
}

export function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data;
    if (data && typeof data === "object") {
      const payload = data as { message?: unknown; error?: unknown };
      if (typeof payload.message === "string") return payload.message;
      if (typeof payload.error === "string") return payload.error;
    }
    return fallback;
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

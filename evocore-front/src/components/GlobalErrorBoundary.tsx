import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  children: ReactNode;
};

type State = {
  hasError: boolean;
};

export const reloadPage = (
  reload: () => void = () => window.location.reload()) => { reload(); };

export default class GlobalErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[UI_ERROR]", {
      message: error.message,
      componentStack: errorInfo.componentStack,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-white"
        >
          <h1 className="text-2xl font-semibold">Ocorreu um erro inesperado</h1>
          <p className="max-w-lg text-slate-400">
            Não foi possível exibir esta página. Recarregue o aplicativo para tentar novamente.
          </p>
          <button
            type="button"
            onClick={() => reloadPage()}
            className="rounded-lg bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Recarregar página
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}

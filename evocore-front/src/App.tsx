import { useEffect } from "react";
import { AppRoutes }
from "./routes";
import { Toaster } from "react-hot-toast";
import GlobalErrorBoundary from "./components/GlobalErrorBoundary";
import { showUnexpectedError } from "./utils/toast";

function GlobalRuntimeErrorHandler() {
  useEffect(() => {
    const handleError = (event: Event) => {
      if (event instanceof ErrorEvent) {
        showUnexpectedError();
      }
    };
    const handleUnhandledRejection = () => showUnexpectedError();

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleUnhandledRejection);

    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleUnhandledRejection);
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <>
      <GlobalErrorBoundary>
        <AppRoutes />
      </GlobalErrorBoundary>
      <GlobalRuntimeErrorHandler />
      <Toaster
        position="bottom-right"
        gutter={12}
        toastOptions={{
          duration: 4000,
          style: {
            background: "#0f172a",
            color: "#f8fafc",
            border: "1px solid #334155",
            borderRadius: "14px",
            boxShadow: "0 16px 40px rgb(2 6 23 / 0.45)",
          },
        }}
      />
    </>
  );
}
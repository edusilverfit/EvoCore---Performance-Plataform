import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProtectedRoute } from "./ProtectedRoute";

vi.mock("react-router-dom", () => ({
  Navigate: ({ to }: { to: string }) => <p>Redirected to {to}</p>,
}));

function renderProtectedRoute(user: { role: string } | null) {
  if (user) {
    localStorage.setItem("token", "test-token");
    localStorage.setItem("user", JSON.stringify(user));
  }

  render(
    <ProtectedRoute allowedRoles={["ADMIN"]}>
      <p>Protected content</p>
    </ProtectedRoute>
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("redirects unauthenticated users to login", () => {
    renderProtectedRoute(null);

    expect(screen.getByText("Redirected to /login")).toBeInTheDocument();
  });

  it("redirects authenticated users without permission to their default route", () => {
    renderProtectedRoute({ role: "STUDENT" });

    expect(screen.getByText("Redirected to /student-portal")).toBeInTheDocument();
  });

  it("renders the protected content for an allowed role", () => {
    renderProtectedRoute({ role: "ADMIN" });

    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });
});

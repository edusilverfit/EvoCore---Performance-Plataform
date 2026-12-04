import { render, screen } from "@testing-library/react";
import type { ReactNode, SVGProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { SidebarNavigation } from "./sidebar";

vi.mock("react-router-dom", () => ({
  NavLink: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: ReactNode;
    className?: string | ((state: { isActive: boolean }) => string);
  }) => (
    <a
      href={to}
      className={typeof className === "function" ? className({ isActive: false }) : className}
    >
      {children}
    </a>
  ),
  useLocation: () => ({ pathname: "/" }),
  useNavigate: () => vi.fn(),
}));

vi.mock("lucide-react", () => {
  const Icon = (props: SVGProps<SVGSVGElement>) => <svg {...props} />;
  return {
    LayoutDashboard: Icon,
    Users: Icon,
    Dumbbell: Icon,
    Activity: Icon,
    Camera: Icon,
    FileText: Icon,
    Settings: Icon,
    LogOut: Icon,
    Bell: Icon,
    CalendarDays: Icon,
    Sparkles: Icon,
  };
});

function renderNavigation(role: "ADMIN" | "INSTRUCTOR" | "STUDENT") {
  return render(
    <SidebarNavigation
      role={role}
      unreadCount={null}
      notificationsUnavailable={false}
    />
  );
}

describe("Sidebar role-based navigation", () => {
  it("shows all navigation items to administrators", () => {
    renderNavigation("ADMIN");

    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Alunos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Relatórios" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "EvoCore AI" })).toBeInTheDocument();
  });

  it("hides administrative navigation from instructors", () => {
    renderNavigation("INSTRUCTOR");

    expect(screen.getByRole("link", { name: "Treinos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Avaliações" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "EvoCore AI" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Alunos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Relatórios" })).not.toBeInTheDocument();
  });

  it("shows only notifications and settings to students", () => {
    renderNavigation("STUDENT");

    expect(screen.getByRole("link", { name: "Notificações" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Configurações" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Treinos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Avaliações" })).not.toBeInTheDocument();
  });
});

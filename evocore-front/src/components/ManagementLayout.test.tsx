import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ManagementLayout from "./ManagementLayout";

vi.mock("./sidebar", () => ({
  default: () => <aside data-testid="sidebar">Sidebar</aside>,
}));

describe("ManagementLayout", () => {
  it("should render the page title", () => {
    render(
      <ManagementLayout
        title="Dashboard"
        description="Visão geral da academia"
      >
        <div>Conteúdo da página</div>
      </ManagementLayout>
    );

    expect(
      screen.getByRole("heading", { name: "Dashboard" })
    ).toBeInTheDocument();
  });

  it("should render the page description", () => {
    render(
      <ManagementLayout
        title="Dashboard"
        description="Visão geral da academia"
      >
        <div>Conteúdo da página</div>
      </ManagementLayout>
    );

    expect(
      screen.getByText("Visão geral da academia")
    ).toBeInTheDocument();
  });

  it("should render the Sidebar", () => {
    render(
      <ManagementLayout
        title="Dashboard"
        description="Visão geral"
      >
        <div>Conteúdo</div>
      </ManagementLayout>
    );

    expect(screen.getByTestId("sidebar")).toBeInTheDocument();
  });

  it("should render children correctly", () => {
    render(
      <ManagementLayout
        title="Dashboard"
        description="Visão geral"
      >
        <div>Conteúdo personalizado</div>
      </ManagementLayout>
    );

    expect(
      screen.getByText("Conteúdo personalizado")
    ).toBeInTheDocument();
  });

  it("should render the main element", () => {
    render(
      <ManagementLayout
        title="Dashboard"
        description="Visão geral"
      >
        <div>Conteúdo</div>
      </ManagementLayout>
    );

    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("should apply the main layout classes", () => {
    render(
      <ManagementLayout
        title="Dashboard"
        description="Visão geral"
      >
        <div>Conteúdo</div>
      </ManagementLayout>
    );

    expect(screen.getByRole("main")).toHaveClass(
      "min-w-0",
      "flex-1",
      "text-white"
    );
  });
});
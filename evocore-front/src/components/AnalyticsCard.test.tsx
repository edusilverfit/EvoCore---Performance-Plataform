import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import AnalyticsCard from "./AnalyticsCard";

describe("AnalyticsCard", () => {
  it("deve renderizar o título corretamente", () => {
    render(
      <AnalyticsCard
        title="Total de alunos"
        value="250"
        icon={<span>Ícone</span>}
        color="sky"
      />
    );

    expect(screen.getByText("Total de alunos")).toBeInTheDocument();
  });

  it("deve renderizar o valor corretamente", () => {
    render(
      <AnalyticsCard
        title="Receita mensal"
        value="R$ 15.000"
        icon={<span>Ícone</span>}
        color="green"
      />
    );

    expect(screen.getByRole("heading", { name: "R$ 15.000" }))
      .toBeInTheDocument();
  });

  it("deve renderizar o ícone recebido por propriedade", () => {
    render(
      <AnalyticsCard
        title="Treinos"
        value="120"
        icon={<span data-testid="card-icon">Ícone</span>}
        color="violet"
      />
    );

    expect(screen.getByTestId("card-icon")).toBeInTheDocument();
  });

  it("deve aplicar a cor sky corretamente", () => {
    const { container } = render(
      <AnalyticsCard
        title="Alunos"
        value="100"
        icon={<span>Ícone</span>}
        color="sky"
      />
    );

    expect(container.querySelector(".from-sky-500")).toBeInTheDocument();
    expect(container.querySelector(".to-cyan-400")).toBeInTheDocument();
  });

  it("deve aplicar a cor green corretamente", () => {
    const { container } = render(
      <AnalyticsCard
        title="Receita"
        value="R$ 500"
        icon={<span>Ícone</span>}
        color="green"
      />
    );

    expect(container.querySelector(".from-green-500")).toBeInTheDocument();
    expect(container.querySelector(".to-emerald-400")).toBeInTheDocument();
  });

  it("deve aplicar as cores violet e red corretamente", () => {
    const { container: violetContainer } = render(
      <AnalyticsCard
        title="Avaliações"
        value="50"
        icon={<span>Ícone</span>}
        color="violet"
      />
    );

    expect(
      violetContainer.querySelector(".from-violet-500")
    ).toBeInTheDocument();

    const { container: redContainer } = render(
      <AnalyticsCard
        title="Pendências"
        value="10"
        icon={<span>Ícone</span>}
        color="red"
      />
    );

    expect(redContainer.querySelector(".from-red-500")).toBeInTheDocument();
    expect(redContainer.querySelector(".to-rose-400")).toBeInTheDocument();
  });
});
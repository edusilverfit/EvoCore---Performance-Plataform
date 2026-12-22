import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import EvoCoreLanding from ".";

describe("Página comercial EvoCore", () => {
  it("presents the offer and links to gym registration", () => {
    render(<MemoryRouter><EvoCoreLanding /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("A rotina da sua academia em um só lugar.");
    expect(screen.getByText("R$ 350,00", { exact: false, selector: "p.mt-4" })).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: /Cadastrar academia/ })) {
      expect(link).toHaveAttribute("href", "/register-gym");
    }
  });
});

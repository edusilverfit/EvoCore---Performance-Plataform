import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import Logo from "./Logo";

describe("Logo", () => {
  it("should render the EVOCORE brand name", () => {
    render(<Logo />);

    expect(
      screen.getByRole("heading", { name: "EVOCORE" })
    ).toBeInTheDocument();
  });

  it("should render the brand slogan", () => {
    render(<Logo />);

    expect(
      screen.getByText("PERFORMANCE INTELLIGENCE")
    ).toBeInTheDocument();
  });

  it("should render the logo symbol", () => {
    render(<Logo />);

    expect(
      screen.getByText("↗")
    ).toBeInTheDocument();
  });

  it("should render the logo container", () => {
    const { container } = render(<Logo />);

    expect(container.firstChild).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("flex", "flex-col", "items-center");
  });
});
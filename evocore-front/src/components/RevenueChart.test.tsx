import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import RevenueChart from "./RevenueChart";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => (
    <div data-testid="responsive-container">
      {children}
    </div>
  ),

  AreaChart: ({ children }: any) => (
    <div data-testid="area-chart">
      {children}
    </div>
  ),

  Area: ({ dataKey }: any) => (
    <div data-testid="area" data-key={dataKey} />
  ),

  XAxis: ({ dataKey }: any) => (
    <div data-testid="x-axis" data-key={dataKey} />
  ),

  YAxis: () => <div data-testid="y-axis" />,

  Tooltip: () => <div data-testid="tooltip" />,

  CartesianGrid: () => (
    <div data-testid="cartesian-grid" />
  ),
}));

describe("RevenueChart", () => {
  const mockData = [
    { month: "Janeiro", revenue: 5000 },
    { month: "Fevereiro", revenue: 7500 },
    { month: "Março", revenue: 10000 },
  ];

  it("should render the chart title", () => {
    render(<RevenueChart data={mockData} />);

    expect(
      screen.getByText("Receita Mensal")
    ).toBeInTheDocument();
  });

  it("should render the chart components", () => {
    render(<RevenueChart data={mockData} />);

    expect(screen.getByTestId("responsive-container")).toBeInTheDocument();
    expect(screen.getByTestId("area-chart")).toBeInTheDocument();
    expect(screen.getByTestId("area")).toBeInTheDocument();
    expect(screen.getByTestId("x-axis")).toBeInTheDocument();
    expect(screen.getByTestId("y-axis")).toBeInTheDocument();
    expect(screen.getByTestId("tooltip")).toBeInTheDocument();
    expect(screen.getByTestId("cartesian-grid")).toBeInTheDocument();
  });

  it("should configure the correct chart data keys", () => {
    render(<RevenueChart data={mockData} />);

    expect(screen.getByTestId("x-axis")).toHaveAttribute(
      "data-key",
      "month"
    );

    expect(screen.getByTestId("area")).toHaveAttribute(
      "data-key",
      "revenue"
    );
  });

  it("should render with an empty data array", () => {
    render(<RevenueChart data={[]} />);

    expect(screen.getByText("Receita Mensal")).toBeInTheDocument();
    expect(screen.getByTestId("area-chart")).toBeInTheDocument();
  });
});
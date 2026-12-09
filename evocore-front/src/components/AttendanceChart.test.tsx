import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AttendanceChart from "./AttendanceChart";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => (
    <div data-testid="responsive-container">
      {children}
    </div>
  ),

  BarChart: ({ children }: any) => (
    <div data-testid="bar-chart">
      {children}
    </div>
  ),

  Bar: ({ dataKey }: any) => (
    <div data-testid="bar" data-key={dataKey} />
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

describe("AttendanceChart", () => {
  const mockData = [
    { day: "Segunda", attendances: 25 },
    { day: "Terça", attendances: 30 },
    { day: "Quarta", attendances: 45 },
  ];

  it("should render the chart title", () => {
    render(<AttendanceChart data={mockData} />);

    expect(
      screen.getByText("Frequência da Academia")
    ).toBeInTheDocument();
  });

  it("should render the chart components", () => {
    render(<AttendanceChart data={mockData} />);

    expect(screen.getByTestId("responsive-container")).toBeInTheDocument();
    expect(screen.getByTestId("bar-chart")).toBeInTheDocument();
    expect(screen.getByTestId("bar")).toBeInTheDocument();
    expect(screen.getByTestId("x-axis")).toBeInTheDocument();
    expect(screen.getByTestId("y-axis")).toBeInTheDocument();
    expect(screen.getByTestId("tooltip")).toBeInTheDocument();
    expect(screen.getByTestId("cartesian-grid")).toBeInTheDocument();
  });

  it("should configure the correct chart data keys", () => {
    render(<AttendanceChart data={mockData} />);

    expect(screen.getByTestId("x-axis")).toHaveAttribute(
      "data-key",
      "day"
    );

    expect(screen.getByTestId("bar")).toBeInTheDocument();

});

it("should render the chart components", () => {
render(<AttendanceChart data={mockData} />);

expect(screen.getByTestId("responsive-container")).toBeInTheDocument();
expect(screen.getByTestId("bar-chart")).toBeInTheDocument();
expect(screen.getByTestId("bar")).toBeInTheDocument();
expect(screen.getByTestId("x-axis")).toBeInTheDocument();
expect(screen.getByTestId("y-axis")).toBeInTheDocument();
expect(screen.getByTestId("tooltip")).toBeInTheDocument();
expect(screen.getByTestId("cartesian-grid")).toBeInTheDocument();

});

it("should configure the correct chart data keys", () => {
render(<AttendanceChart data={mockData} />);

expect(screen.getByTestId("x-axis")).toHaveAttribute(
  "data-key",
  "day"
);

expect(screen.getByTestId("bar")).toHaveAttribute(
  "data-key",
  "attendances"
);

});

it("should render with an empty data array", () => {
render(<AttendanceChart data={[]} />);

expect(
  screen.getByText("Frequência da Academia")
).toBeInTheDocument();

expect(screen.getByTestId("bar-chart")).toBeInTheDocument();
});
});
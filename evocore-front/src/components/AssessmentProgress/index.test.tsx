import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AssessmentProgress from ".";

describe("AssessmentProgress", () => {
  it("shows chronological progress and switches indicators", () => {
    render(<AssessmentProgress assessments={[
      { id: "2", createdAt: "2026-06-10T12:00:00Z", weight: "78", bodyFatPercentage: 19, muscleMass: null },
      { id: "1", createdAt: "2026-05-10T12:00:00Z", weight: 80, bodyFatPercentage: 20, muscleMass: null },
    ]} />);
    expect(screen.getByRole("img", { name: "Evolução de peso" })).toBeInTheDocument();
    expect(screen.getByText(/-2 kg/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Indicador"), { target: { value: "bodyFatPercentage" } });
    expect(screen.getByText(/-1 p.p./)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Indicador"), { target: { value: "muscleMass" } });
    expect(screen.getByText(/pelo menos dois registros/)).toBeInTheDocument();
  });

  it("ignores invalid dates and missing values", () => {
    render(<AssessmentProgress assessments={[
      { id: "1", createdAt: "invalid", weight: 80, bodyFatPercentage: null, muscleMass: null },
      { id: "2", createdAt: "2026-06-10T12:00:00Z", weight: null, bodyFatPercentage: null, muscleMass: null },
    ]} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

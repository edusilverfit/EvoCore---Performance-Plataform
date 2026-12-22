import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudentAttendanceHistory from ".";
import { api } from "../../services/api";
import { downloadCsv } from "../../utils/download-csv";

vi.mock("../../services/api", () => ({ api: { get: vi.fn() } }));
vi.mock("../../utils/download-csv", () => ({ downloadCsv: vi.fn() }));

describe("StudentAttendanceHistory", () => {
  beforeEach(() => vi.resetAllMocks());

  it("shows check-ins and filters by month", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: [
      { id: "1", checkInAt: "2026-05-10T12:00:00Z" },
      { id: "2", checkInAt: "2026-06-10T12:00:00Z" },
    ] } });
    render(<StudentAttendanceHistory studentId="student-1" />);
    await screen.findByText("2 check-ins");
    expect(api.get).toHaveBeenCalledWith("/attendance/student/student-1");
    fireEvent.change(screen.getByLabelText("Mês"), { target: { value: "2026-06" } });
    expect(screen.getByText("1 check-in")).toBeInTheDocument();
    expect(screen.getAllByText("Check-in")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Exportar frequência CSV" }));
    expect(downloadCsv).toHaveBeenCalledWith(
      expect.stringContaining("Data;Horário\r\n"),
      "frequencia-2026-06.csv"
    );
    const csv = vi.mocked(downloadCsv).mock.calls[0][0];
    expect(csv.split("\r\n")).toHaveLength(2);
  });

  it("allows retry after a failed request", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ data: { data: [] } });
    render(<StudentAttendanceHistory studentId="student-1" />);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(screen.getByText("Nenhum check-in registrado.")).toBeInTheDocument());
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("axios", () => ({
  default: { get: mocks.get },
}));

import { ReportPdfService } from "./ReportPdfService";

describe("ReportPdfService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({
      data: Buffer.from("valid-image"),
      headers: { "content-type": "image/jpeg" },
    });
  });

  it.each([
    "http://res.cloudinary.com/demo/image/upload/photo.jpg",
    "https://127.0.0.1/latest/meta-data",
    "https://localhost/internal",
    "https://attacker.example/image.jpg",
    "https://user:pass@res.cloudinary.com/demo/image/upload/photo.jpg",
    "https://res.cloudinary.com:8443/demo/image/upload/photo.jpg",
  ])("rejects an untrusted report image URL: %s", async (url) => {
    await expect(new ReportPdfService().imageFromUrl(url))
      .rejects.toMatchObject({ statusCode: 400, code: "INVALID_REPORT_IMAGE_URL" });
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it("downloads only from Cloudinary over HTTPS without following redirects", async () => {
    const result = await new ReportPdfService().imageFromUrl(
      "https://res.cloudinary.com/demo/image/upload/photo.jpg",
    );

    expect(result).toEqual(Buffer.from("valid-image"));
    expect(mocks.get).toHaveBeenCalledWith(
      "https://res.cloudinary.com/demo/image/upload/photo.jpg",
      expect.objectContaining({
        responseType: "arraybuffer",
        timeout: 8000,
        maxContentLength: 5 * 1024 * 1024,
        maxBodyLength: 5 * 1024 * 1024,
        maxRedirects: 0,
      }),
    );
  });

  it("rejects non-raster image content types", async () => {
    mocks.get.mockResolvedValue({
      data: Buffer.from("<svg></svg>"),
      headers: { "content-type": "image/svg+xml" },
    });

    await expect(new ReportPdfService().imageFromUrl(
      "https://res.cloudinary.com/demo/image/upload/photo.svg",
    )).rejects.toMatchObject({ statusCode: 400, code: "INVALID_REPORT_IMAGE_TYPE" });
  });

  it("rejects empty image responses", async () => {
    mocks.get.mockResolvedValue({
      data: Buffer.alloc(0),
      headers: { "content-type": "image/png" },
    });

    await expect(new ReportPdfService().imageFromUrl(
      "https://res.cloudinary.com/demo/image/upload/photo.png",
    )).rejects.toMatchObject({ statusCode: 400, code: "INVALID_REPORT_IMAGE_SIZE" });
  });

  it("normalizes upstream failures without exposing internal request details", async () => {
    mocks.get.mockRejectedValue(new Error("connection refused to 169.254.169.254"));

    await expect(new ReportPdfService().imageFromUrl(
      "https://res.cloudinary.com/demo/image/upload/photo.jpg",
    )).rejects.toMatchObject({ statusCode: 502, code: "REPORT_IMAGE_FETCH_FAILED" });
  });
});

import PDFDocument from "pdfkit";
import axios from "axios";
import { AppError } from "../errors/AppError";

const MAX_REPORT_IMAGE_BYTES = 5 * 1024 * 1024;
const REPORT_IMAGE_TIMEOUT_MS = 8_000;
const ALLOWED_IMAGE_HOSTS = new Set(["res.cloudinary.com"]);

export class ReportPdfService {
  async imageFromUrl(value: string) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new AppError("URL da foto inválida.", 400, "INVALID_REPORT_IMAGE_URL");
    }

    // Progress photos are hosted by Cloudinary. Never let report generation
    // become a server-side request proxy to arbitrary or internal destinations.
    if (
      url.protocol !== "https:" ||
      !ALLOWED_IMAGE_HOSTS.has(url.hostname.toLowerCase()) ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443")
    ) {
      throw new AppError("A foto do relatório não está em um domínio permitido.", 400, "INVALID_REPORT_IMAGE_URL");
    }

    try {
      const response = await axios.get<ArrayBuffer>(url.toString(), {
        responseType: "arraybuffer",
        timeout: REPORT_IMAGE_TIMEOUT_MS,
        maxContentLength: MAX_REPORT_IMAGE_BYTES,
        maxBodyLength: MAX_REPORT_IMAGE_BYTES,
        // Do not follow redirects: a trusted host must not redirect the server
        // to localhost, a private network, or a cloud metadata endpoint.
        maxRedirects: 0,
      });

      const contentType = String(response.headers["content-type"] ?? "")
        .split(";")[0]
        .trim()
        .toLowerCase();
      if (contentType !== "image/jpeg" && contentType !== "image/png") {
        throw new AppError("A foto do relatório deve ser JPEG ou PNG.", 400, "INVALID_REPORT_IMAGE_TYPE");
      }

      const buffer = Buffer.from(response.data);
      if (buffer.length === 0 || buffer.length > MAX_REPORT_IMAGE_BYTES) {
        throw new AppError("A foto do relatório excede o tamanho permitido.", 400, "INVALID_REPORT_IMAGE_SIZE");
      }
      return buffer;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("Não foi possível carregar uma foto do relatório.", 502, "REPORT_IMAGE_FETCH_FAILED");
    }
  }

  createDocument() {
    return new PDFDocument({
      margin: 40,
      size: "A4",
    });
  }
}

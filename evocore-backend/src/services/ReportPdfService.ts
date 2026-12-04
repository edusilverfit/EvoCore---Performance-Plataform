import PDFDocument from "pdfkit";
import axios from "axios";

export class ReportPdfService {

  async imageFromUrl(
    url: string
  ) {

    const response =
      await axios.get(url, {
        responseType: "arraybuffer"
      });

    return Buffer.from(
      response.data
    );
  }

  createDocument() {

    return new PDFDocument({
      margin: 40,
      size: "A4"
    });
  }
}
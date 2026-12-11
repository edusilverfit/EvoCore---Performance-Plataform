import { Resend } from "resend";
import { AppError } from "../errors/AppError";

interface SendEmailData {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export class EmailService {
  static async send(data: SendEmailData) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;

    if (!apiKey || !from) {
      throw new AppError(
        "Configuração de e-mail não encontrada.",
        500,
        "EMAIL_CONFIG_ERROR"
      );
    }

    const resend = new Resend(apiKey);

    const { data: result, error } =
      await resend.emails.send({
        from,
        to: data.to,
        subject: data.subject,
        html: data.html,
        text: data.text,
      });

    if (error) {
      console.error("Erro ao enviar e-mail:", error);

      throw new AppError(
        "Não foi possível enviar o e-mail.",
        502,
        "EMAIL_SEND_FAILED"
      );
    }

    return result;
  }
}
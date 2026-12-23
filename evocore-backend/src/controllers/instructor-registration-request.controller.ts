
import { Request, Response } from "express";

import {
  instructorRegistrationRequestSchema,
} from "../validators/instructor-registration-request.validator";

import {
  createInstructorRegistrationRequest,
} from "../services/instructor-registration-request.service";

import {
  listInstructorRegistrationRequests,
} from "../services/list-instructor-registration-requests.service";

import {
  approveInstructorRegistrationRequest,
} from "../services/approve-instructor-registration-request.service";

import {
  correctApprovedInstructorEmail,
} from "../services/correct-approved-instructor-email.service";

import {
  rejectInstructorRegistrationRequest,
} from "../services/reject-instructor-registration-request.service";

import { EmailService } from "../services/EmailService";
import { AppError } from "../errors/AppError";
import {
  resendInstructorInvitation,
} from "../services/resend-instructor-invitation.service";




function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export class InstructorRegistrationRequestController {
  static async create(req: Request, res: Response) {
    const data = instructorRegistrationRequestSchema.parse(req.body);

    const request = await createInstructorRegistrationRequest(data);

    return res.status(201).json({
      success: true,
      message: "Solicitação de cadastro enviada com sucesso.",
      data: request,
    });
  }

  static async list(req: Request, res: Response) {
    const requests = await listInstructorRegistrationRequests(req.tenant?.gymId ?? null);

    return res.status(200).json({
      success: true,
      data: requests,
    });
  }

  static async resendInvitation(req: Request, res: Response) {
  const requestId = req.params.id;

  if (typeof requestId !== "string") {
    throw new AppError(
      "ID da solicitação inválido.",
      400,
      "INVALID_REQUEST_ID"
    );
  }

  const frontendUrl = process.env.FRONTEND_URL;

  if (!frontendUrl) {
    throw new AppError(
      "URL do frontend não configurada.",
      500,
      "FRONTEND_URL_NOT_CONFIGURED"
    );
  }

  const result = await resendInstructorInvitation({ requestId, gymId: req.tenant?.gymId ?? "" });
  const safeName = escapeHtml(result.user.name);
  const safeInvitationUrl = escapeHtml(invitationUrl.toString());

  const invitationUrl = new URL(
    "/accept-invitation",
    frontendUrl
  );

  invitationUrl.searchParams.set(
    "token",
    result.invitationToken
  );

  await EmailService.send({
    to: result.user.email,
    subject: "Seu novo convite para o EvoCore",
    html: `
      <h2>Olá, ${safeName}!</h2>
      <p>Você recebeu um novo convite para acessar o EvoCore.</p>
      <p>
        <a href="${safeInvitationUrl}">
          Ativar minha conta
        </a>
      </p>
      <p>Este convite expira em 24 horas.</p>
    `,
    text: `
      Olá, ${safeName}!

      Acesse o link abaixo para ativar sua conta no EvoCore:

      ${safeInvitationUrl}

      Este convite expira em 24 horas.
    `,
  });

  return res.status(200).json({
    success: true,
    message: "Novo convite enviado com sucesso.",
    data: {
      email: result.user.email,
      expiresAt: result.expiresAt,
    },
  });
}

  static async approve(req: Request, res: Response) {
    const frontendUrl = process.env.FRONTEND_URL;

    

    if (!frontendUrl) {
      throw new AppError(
        "URL do frontend não configurada.",
        500,
        "FRONTEND_URL_NOT_CONFIGURED"
      );
      }

    

    if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
      throw new AppError(
        "Configuração de e-mail não encontrada.",
        500,
        "EMAIL_CONFIG_ERROR"
      );
    }

    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new AppError(
        "ID da solicitação inválido.",
        400,
        "INVALID_REQUEST_ID"
      );
    }

    const result = await approveInstructorRegistrationRequest({
      requestId,
      reviewedById: req.user!.id,
      gymId: req.tenant?.gymId ?? "",
    });

    const invitationUrl = new URL(
      "/accept-invitation",
      frontendUrl
    );

    invitationUrl.searchParams.set(
      "token",
      result.invitationToken
    );

    const safeName = escapeHtml(result.user.name);
    const safeInvitationUrl = escapeHtml(invitationUrl.toString());

    await EmailService.send({
      to: result.user.email,
      subject: "Seu cadastro no EvoCore foi aprovado!",
      html: `
        <h2>Olá, ${result.user.name}!</h2>

        <p>Sua solicitação para fazer parte do EvoCore foi aprovada.</p>

        <p>Para ativar sua conta e definir sua senha, clique no botão abaixo:</p>

        <a href="${invitationUrl.toString()}">
          Definir minha senha
        </a>

        <p>Este convite é válido por 24 horas.</p>
      `,
      text: `
        Olá, ${result.user.name}!

        Sua solicitação para fazer parte do EvoCore foi aprovada.

        Acesse o link abaixo para definir sua senha:
        ${invitationUrl.toString()}

        Este convite é válido por 24 horas.
      `,
    });

    return res.status(200).json({
      success: true,
      message: "Solicitação aprovada e convite enviado por e-mail.",
      data: {
        user: result.user,
        instructor: result.instructor,
        expiresAt: result.expiresAt,
      },
    });
  }

  static async reject(req: Request, res: Response) {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new AppError(
        "ID da solicitação inválido.",
        400,
        "INVALID_REQUEST_ID"
      );
    }

    const result = await rejectInstructorRegistrationRequest({
      requestId,
      reviewedById: req.user!.id,
      gymId: req.tenant?.gymId ?? "",
    });

    return res.status(200).json({
      success: true,
      message: "Solicitação rejeitada com sucesso.",
      data: result,
    });
  }

  static async correctEmail(req: Request, res: Response) {
    const requestId = req.params.id;

    if (typeof requestId !== "string") {
      throw new AppError(
        "ID da solicitação inválido.",
        400,
        "INVALID_REQUEST_ID"
      );
    }

    const newEmail = req.body.email;

    if (typeof newEmail !== "string" || !newEmail.trim()) {
      throw new AppError(
        "Informe um e-mail válido.",
        400,
        "INVALID_EMAIL"
      );
    }

    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      throw new AppError(
        "URL do frontend não configurada.",
        500,
        "FRONTEND_URL_NOT_CONFIGURED"
      );
    }

    const result = await correctApprovedInstructorEmail({
      requestId,
      newEmail,
      reviewedById: req.user!.id,
      gymId: req.tenant?.gymId ?? "",
    });

    const invitationUrl = new URL(
      "/accept-invitation",
      frontendUrl
    );

    invitationUrl.searchParams.set(
      "token",
      result.invitationToken
    );
    const safeName = escapeHtml(result.name);
    const safeInvitationUrl = escapeHtml(invitationUrl.toString());

    await EmailService.send({
      to: result.email,
      subject: "Seu novo convite para o EvoCore",
      html: `
        <h2>Olá, ${safeName}!</h2>
        <p>Seu cadastro foi atualizado.</p>
        <p>Utilize o link abaixo para definir sua senha:</p>
        <a href="${invitationUrl.toString()}">Definir minha senha</a>
        <p>Este convite é válido por 24 horas.</p>
      `,
      text: `
        Olá, ${result.name}!

        Seu cadastro foi atualizado.
        Acesse o link para definir sua senha:
        ${invitationUrl.toString()}

        Este convite é válido por 24 horas.
      `,
    });

    return res.status(200).json({
      success: true,
      message: "E-mail atualizado e novo convite enviado.",
      data: {
        email: result.email,
        expiresAt: result.expiresAt,
      },
    });
  }
}

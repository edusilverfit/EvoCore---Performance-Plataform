import { Prisma } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { AppError } from "../errors/AppError";

type NormalizedError = {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
};

function normalizeError(error: unknown): NormalizedError {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Dados inválidos. Verifique os campos enviados.",
      details: error.flatten().fieldErrors,
    };
  }

  if (error instanceof MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return {
        statusCode: 413,
        code: "FILE_TOO_LARGE",
        message: "O arquivo enviado excede o limite permitido.",
      };
    }

    return {
      statusCode: 400,
      code: "INVALID_UPLOAD",
      message: "O arquivo enviado não é válido.",
    };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return {
        statusCode: 409,
        code: "DUPLICATE_RESOURCE",
        message: "Já existe um registro com esses dados.",
      };
    }

    if (error.code === "P2025") {
      return {
        statusCode: 404,
        code: "RESOURCE_NOT_FOUND",
        message: "O registro solicitado não foi encontrado.",
      };
    }

    if (error.code === "P2003" || error.code === "P2014") {
      return {
        statusCode: 409,
        code: "RELATED_RESOURCE_CONFLICT",
        message: "A operação conflita com outros registros.",
      };
    }
  }

  if (error instanceof Error && error.message === "Formato não suportado") {
    return {
      statusCode: 400,
      code: "INVALID_FILE_TYPE",
      message: "Formato de imagem não suportado.",
    };
  }

  const parserError = error as Error & { type?: string };
  if (parserError?.type === "entity.parse.failed") {
    return {
      statusCode: 400,
      code: "INVALID_JSON",
      message: "O corpo da requisição contém JSON inválido.",
    };
  }

  return {
    statusCode: 500,
    code: "INTERNAL_SERVER_ERROR",
    message: "Erro interno do servidor.",
  };
}

export function errorMiddleware(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (res.headersSent) {
    return next(error);
  }

  const normalized = normalizeError(error);
  const requestId = String(res.locals.requestId ?? "unknown");
  const logContext = {
    requestId,
    method: req.method,
    path: req.path,
    statusCode: normalized.statusCode,
    code: normalized.code,
  };

  if (normalized.statusCode >= 500) {
    console.error("[API_ERROR]", {
      ...logContext,
      error:
        error instanceof Error
          ? { name: error.name, message: error.message, stack: error.stack }
          : String(error),
    });
  } else {
    console.warn("[API_REQUEST_ERROR]", logContext);
  }

  return res.status(normalized.statusCode).json({
    success: false,
    code: normalized.code,
    message: normalized.message,
    requestId,
    ...(normalized.details ? { details: normalized.details } : {}),
  });
}
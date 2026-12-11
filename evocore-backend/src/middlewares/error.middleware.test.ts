import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { MulterError } from "multer";
import { z } from "zod";
import type { Request, Response, NextFunction } from "express";

import { errorMiddleware } from "./error.middleware";
import { AppError } from "../errors/AppError";

describe("errorMiddleware", () => {
  let req: Request;
  let res: Response;
  let next: NextFunction;

  const status = vi.fn();
  const json = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});

    req = {
      method: "POST",
      path: "/test",
    } as Request;

    res = {
      headersSent: false,
      locals: {
        requestId: "request-123",
      },
      status,
      json,
    } as unknown as Response;

    next = vi.fn();

    status.mockReturnValue(res);
    json.mockReturnValue(res);
  });

  it("handles AppError", () => {
    const error = new AppError("Erro personalizado", 403, "ACCESS_DENIED");

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith({
      success: false,
      code: "ACCESS_DENIED",
      message: "Erro personalizado",
      requestId: "request-123",
    });

    expect(console.warn).toHaveBeenCalled();
  });

  it("handles Zod validation errors", () => {
    const result = z.object({
      name: z.string(),
    }).safeParse({ name: 123 });

    if (result.success) {
      throw new Error("O teste deveria gerar um erro de validação.");
    }

    errorMiddleware(result.error, req, res, next);

    expect(status).toHaveBeenCalledWith(400);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        code: "VALIDATION_ERROR",
        message: "Dados inválidos. Verifique os campos enviados.",
        requestId: "request-123",
        details: expect.any(Object),
      })
    );
  });

  it("handles Multer file size errors", () => {
    const error = new MulterError("LIMIT_FILE_SIZE", "file");

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "FILE_TOO_LARGE",
        message: "O arquivo enviado excede o limite permitido.",
      })
    );
  });

  it("handles other Multer errors", () => {
    const error = new MulterError("LIMIT_UNEXPECTED_FILE", "file");

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "INVALID_UPLOAD",
        message: "O arquivo enviado não é válido.",
      })
    );
  });

  it("handles Prisma duplicate resource errors", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed",
      {
        code: "P2002",
        clientVersion: "test",
      }
    );

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "DUPLICATE_RESOURCE",
      })
    );
  });

  it("handles Prisma resource not found errors", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Record not found",
      {
        code: "P2025",
        clientVersion: "test",
      }
    );

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "RESOURCE_NOT_FOUND",
      })
    );
  });

  it.each(["P2003", "P2014"])(
    "handles Prisma related resource conflict %s",
    (code) => {
      const error = new Prisma.PrismaClientKnownRequestError(
        "Related resource conflict",
        {
          code,
          clientVersion: "test",
        }
      );

      errorMiddleware(error, req, res, next);

      expect(status).toHaveBeenCalledWith(409);
      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "RELATED_RESOURCE_CONFLICT",
        })
      );
    }
  );

  it("handles unsupported image format errors", () => {
    const error = new Error("Formato não suportado");

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "INVALID_FILE_TYPE",
        message: "Formato de imagem não suportado.",
      })
    );
  });

  it("handles invalid JSON errors", () => {
    const error = Object.assign(new Error("Invalid JSON"), {
      type: "entity.parse.failed",
    });

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "INVALID_JSON",
        message: "O corpo da requisição contém JSON inválido.",
      })
    );
  });

  it("handles unknown errors", () => {
    const error = new Error("Unexpected error");

    errorMiddleware(error, req, res, next);

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        code: "INTERNAL_SERVER_ERROR",
        message: "Erro interno do servidor.",
        requestId: "request-123",
      })
    );

    expect(console.error).toHaveBeenCalled();
  });

  it("uses unknown when requestId is not available", () => {
    res.locals.requestId = undefined;

    errorMiddleware(new Error("Unexpected error"), req, res, next);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: "unknown",
      })
    );
  });

  it("passes the error to next when headers have already been sent", () => {
    res.headersSent = true;

    const error = new Error("Headers already sent");

    errorMiddleware(error, req, res, next);

    expect(next).toHaveBeenCalledWith(error);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });
});
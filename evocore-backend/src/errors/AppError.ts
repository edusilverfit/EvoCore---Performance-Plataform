export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(
    message: string,
    statusCode = 400,
    code = AppError.defaultCode(statusCode)
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.name = "AppError";
    Object.setPrototypeOf(this, AppError.prototype);
  }

  private static defaultCode(statusCode: number) {
    const codes: Record<number, string> = {
      400: "BAD_REQUEST",
      401: "UNAUTHENTICATED",
      403: "FORBIDDEN",
      404: "NOT_FOUND",
      409: "CONFLICT",
      422: "VALIDATION_ERROR",
      429: "TOO_MANY_REQUESTS",
    };

    return codes[statusCode] ?? (
      statusCode >= 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR"
    );
  }
}
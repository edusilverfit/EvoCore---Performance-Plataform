import type { Request, RequestHandler } from "express";

type RateLimitOptions = {
  windowMs: number;
  maxRequests: number;
  message: string;
  code?: string;
};

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

const MAX_TRACKED_CLIENTS = 10_000;

function getClientKey(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

export function createRateLimiter({
  windowMs,
  maxRequests,
  message,
  code = "RATE_LIMIT_EXCEEDED",
}: RateLimitOptions): RequestHandler {
  if (!Number.isInteger(windowMs) || windowMs <= 0) {
    throw new Error("windowMs must be a positive integer.");
  }
  if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
    throw new Error("maxRequests must be a positive integer.");
  }

  const buckets = new Map<string, RateLimitBucket>();

  return (req, res, next) => {
    const now = Date.now();
    const clientKey = getClientKey(req);
    let bucket = buckets.get(clientKey);

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(clientKey, bucket);
    }

    bucket.count += 1;

    if (buckets.size > MAX_TRACKED_CLIENTS) {
      for (const [key, value] of buckets) {
        if (value.resetAt <= now || key !== clientKey) {
          buckets.delete(key);
        }
        if (buckets.size <= MAX_TRACKED_CLIENTS) break;
      }
    }

    const remaining = Math.max(0, maxRequests - bucket.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > maxRequests) {
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        code,
        message,
      });
    }

    return next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Muitas tentativas de login. Aguarde antes de tentar novamente.",
  code: "LOGIN_RATE_LIMITED",
});

export const publicRegistrationRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: "Muitas solicitações de cadastro. Tente novamente mais tarde.",
  code: "REGISTRATION_RATE_LIMITED",
});

export const invitationRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Muitas tentativas de ativação. Tente novamente mais tarde.",
  code: "INVITATION_RATE_LIMITED",
});

export const adminAccountRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: "Muitas contas criadas em sequência. Aguarde antes de continuar.",
  code: "ACCOUNT_CREATION_RATE_LIMITED",
});


export const passwordResetRequestRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: "Muitas solicitações de redefinição. Tente novamente mais tarde.",
  code: "PASSWORD_RESET_RATE_LIMITED",
});

export const passwordResetConfirmRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Muitas tentativas de redefinição. Aguarde antes de tentar novamente.",
  code: "PASSWORD_RESET_CONFIRM_RATE_LIMITED",
});

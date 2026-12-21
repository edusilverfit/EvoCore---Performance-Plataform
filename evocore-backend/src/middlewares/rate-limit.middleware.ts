import { createHmac } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { prisma } from "../lib/prisma";

type RateLimitOptions = {
  windowMs: number;
  maxRequests: number;
  message: string;
  code?: string;
  scope: string;
  keyGenerator?: (req: Request) => string[];
};

type RateLimitBucket = {
  count: number;
  window_started_at: Date;
};

const MAX_TRACKED_CLIENTS = 10_000;
let cleanupCounter = 0;

function getClientKey(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

function hashKey(scope: string, key: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required to protect rate-limit identifiers.");
  return createHmac("sha256", secret).update(`${scope}:${key}`).digest("hex");
}

async function incrementBucket(key: string, windowMs: number): Promise<RateLimitBucket> {
  const rows = await prisma.$queryRaw<RateLimitBucket[]>`
    INSERT INTO auth_rate_limit_buckets (key, count, window_started_at, expires_at)
    VALUES (${key}, 1, NOW(), NOW() + (${windowMs} * INTERVAL '1 millisecond'))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN auth_rate_limit_buckets.window_started_at <= NOW() - (${windowMs} * INTERVAL '1 millisecond')
          THEN 1
        ELSE auth_rate_limit_buckets.count + 1
      END,
      window_started_at = CASE
        WHEN auth_rate_limit_buckets.window_started_at <= NOW() - (${windowMs} * INTERVAL '1 millisecond')
          THEN NOW()
        ELSE auth_rate_limit_buckets.window_started_at
      END,
      expires_at = NOW() + (${windowMs} * INTERVAL '1 millisecond')
    RETURNING count, window_started_at
  `;

  if (!rows[0]) throw new Error("Rate limit bucket was not returned.");
  return { count: Number(rows[0].count), window_started_at: new Date(rows[0].window_started_at) };
}

export function createRateLimiter({
  windowMs,
  maxRequests,
  message,
  code = "RATE_LIMIT_EXCEEDED",
  scope,
  keyGenerator,
}: RateLimitOptions): RequestHandler {
  if (!Number.isInteger(windowMs) || windowMs <= 0) {
    throw new Error("windowMs must be a positive integer.");
  }
  if (!Number.isInteger(maxRequests) || maxRequests <= 0) {
    throw new Error("maxRequests must be a positive integer.");
  }
  if (!scope || !/^[a-z0-9_-]+$/i.test(scope)) {
    throw new Error("scope must be a non-empty alphanumeric identifier.");
  }

  return async (req, res, next) => {
    try {
      const rawKeys = keyGenerator ? keyGenerator(req) : [`ip:${getClientKey(req)}`];
      const keys = [...new Set(rawKeys.filter((key) => typeof key === "string" && key.length > 0))]
        .map((key) => hashKey(scope, key));

      if (keys.length === 0) {
      return res.status(503).json({
        success: false,
        code: "RATE_LIMIT_UNAVAILABLE",
        message: "Não foi possível validar a solicitação. Tente novamente.",
      });
      }

      const now = Date.now();
      const buckets = await Promise.all(keys.map((key) => incrementBucket(key, windowMs)));

      let blocked: { count: number; resetAt: number } | undefined;
      let remaining = maxRequests;
      for (const bucket of buckets) {
        const resetAt = bucket.window_started_at.getTime() + windowMs;
        remaining = Math.min(remaining, Math.max(0, maxRequests - bucket.count));
        if (bucket.count > maxRequests && (!blocked || resetAt > blocked.resetAt)) {
          blocked = { count: bucket.count, resetAt };
        }
      }

      if (blocked) {
        const retryAfterSeconds = Math.max(1, Math.ceil((blocked.resetAt - now) / 1000));
        res.setHeader("X-RateLimit-Limit", String(maxRequests));
        res.setHeader("X-RateLimit-Remaining", "0");
        res.setHeader("X-RateLimit-Reset", String(Math.ceil(blocked.resetAt / 1000)));
        res.setHeader("Retry-After", String(retryAfterSeconds));
        return res.status(429).json({ success: false, code, message });
      }

      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader(
        "X-RateLimit-Reset",
        String(Math.ceil(Math.min(...buckets.map((bucket) => bucket.window_started_at.getTime() + windowMs)) / 1000))
      );

      cleanupCounter += 1;
      if (cleanupCounter >= 100) {
        cleanupCounter = 0;
        void prisma.$executeRaw`DELETE FROM auth_rate_limit_buckets WHERE expires_at <= NOW()`.catch(() => {
          // Cleanup is best-effort; request enforcement remains atomic in PostgreSQL.
        });
      }

      return next();
    } catch {
      // Fail closed: auth endpoints must not become unthrottled during a database outage.
      return res.status(503).json({
        success: false,
        code: "RATE_LIMIT_UNAVAILABLE",
        message: "Não foi possível validar a solicitação. Tente novamente.",
      });
    }
  };
}

function ipAndEmailKeys(req: Request): string[] {
  const keys = [`ip:${getClientKey(req)}`];
  const email = req.body && typeof req.body.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";
  if (email && email.length <= 254) keys.push(`email:${email}`);
  return keys;
}

function ipAndResetTokenKeys(req: Request): string[] {
  const keys = [`ip:${getClientKey(req)}`];
  const token = req.body && typeof req.body.token === "string" ? req.body.token : "";
  if (/^[a-f0-9]{64}$/i.test(token)) keys.push(`reset-token:${token.toLowerCase()}`);
  return keys;
}

export const loginRateLimiter = createRateLimiter({
  scope: "login",
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Muitas tentativas de login. Aguarde antes de tentar novamente.",
  code: "LOGIN_RATE_LIMITED",
  keyGenerator: ipAndEmailKeys,
});

export const publicRegistrationRateLimiter = createRateLimiter({
  scope: "public-registration",
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: "Muitas solicitações de cadastro. Tente novamente mais tarde.",
  code: "REGISTRATION_RATE_LIMITED",
});

export const invitationRateLimiter = createRateLimiter({
  scope: "invitation",
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Muitas tentativas de ativação. Tente novamente mais tarde.",
  code: "INVITATION_RATE_LIMITED",
});

export const adminAccountRateLimiter = createRateLimiter({
  scope: "admin-account",
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: "Muitas contas criadas em sequência. Aguarde antes de continuar.",
  code: "ACCOUNT_CREATION_RATE_LIMITED",
});

export const passwordResetRequestRateLimiter = createRateLimiter({
  scope: "password-reset-request",
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: "Muitas solicitações de redefinição. Tente novamente mais tarde.",
  code: "PASSWORD_RESET_RATE_LIMITED",
  keyGenerator: ipAndEmailKeys,
});

export const passwordResetConfirmRateLimiter = createRateLimiter({
  scope: "password-reset-confirm",
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: "Muitas tentativas de redefinição. Aguarde antes de tentar novamente.",
  code: "PASSWORD_RESET_CONFIRM_RATE_LIMITED",
  keyGenerator: ipAndResetTokenKeys,
});

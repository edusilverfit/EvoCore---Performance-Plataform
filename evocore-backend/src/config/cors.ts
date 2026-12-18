const DEFAULT_ALLOWED_ORIGINS = [
  "https://evocore-performance-plataform-evocore-front-vq2o-eduardo-akere.vercel.app",
];

export function resolveAllowedOrigins(
  configuredOrigins = process.env.CORS_ORIGINS
): ReadonlySet<string> {
  const origins = configuredOrigins === undefined
    ? DEFAULT_ALLOWED_ORIGINS
    : configuredOrigins.split(",");

  return new Set(
    origins
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
  );
}

export function isOriginAllowed(
  origin: string | undefined,
  allowedOrigins: ReadonlySet<string>
): boolean {
  // Non-browser clients and health probes may not send an Origin header.
  return origin === undefined || allowedOrigins.has(origin);
}

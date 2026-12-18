import { describe, expect, it } from "vitest";
import { isOriginAllowed, resolveAllowedOrigins } from "./cors";

describe("CORS origin allowlist", () => {
  it("uses the production frontend origin when no value is configured", () => {
    const origins = resolveAllowedOrigins(undefined);

    expect(
      isOriginAllowed(
        "https://evocore-performance-plataform-evocore-front-vq2o-eduardo-akere.vercel.app",
        origins
      )
    ).toBe(true);
  });

  it("parses comma-separated origins and trims whitespace", () => {
    const origins = resolveAllowedOrigins(
      " https://app.example.com, http://localhost:5174 "
    );

    expect(origins.has("https://app.example.com")).toBe(true);
    expect(origins.has("http://localhost:5174")).toBe(true);
    expect(origins.has("https://attacker.example")).toBe(false);
  });

  it("rejects origins that are not explicitly allowed", () => {
    const origins = resolveAllowedOrigins("https://app.example.com");

    expect(isOriginAllowed("https://attacker.example", origins)).toBe(false);
  });

  it("allows requests without an Origin header", () => {
    expect(isOriginAllowed(undefined, new Set())).toBe(true);
  });

  it("does not silently fall back when an empty allowlist is configured", () => {
    expect(resolveAllowedOrigins("")).toEqual(new Set());
  });
});

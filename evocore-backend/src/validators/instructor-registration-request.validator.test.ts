import { describe, expect, it } from "vitest";
import { instructorRegistrationRequestSchema } from "./instructor-registration-request.validator";

const validRequest = {
  name: "Professor de Musculação",
  email: "professor@example.test",
  specialty: "Musculação",
  gymSlug: "academia-centro",
};

describe("instructorRegistrationRequestSchema", () => {
  it("accepts valid data and normalizes whitespace and email casing", () => {
    const parsed = instructorRegistrationRequestSchema.parse({
      ...validRequest,
      name: "  Professor Teste  ",
      email: " PROFESSOR@EXAMPLE.TEST ",
      specialty: "  Musculação  ",
    });

    expect(parsed).toMatchObject({
      name: "Professor Teste",
      email: "professor@example.test",
      specialty: "Musculação",
    });
  });

  it.each([
    ["name", "N".repeat(121)],
    ["email", `${"a".repeat(243)}@test.com`],
    ["specialty", "S".repeat(121)],
  ])("rejects oversized %s", (field, value) => {
    expect(
      instructorRegistrationRequestSchema.safeParse({
        ...validRequest,
        [field]: value,
      }).success
    ).toBe(false);
  });

  it("allows accented characters and punctuation in names", () => {
    expect(
      instructorRegistrationRequestSchema.safeParse({
        ...validRequest,
        name: "João D'Ávila-Silva",
      }).success
    ).toBe(true);
  });
});

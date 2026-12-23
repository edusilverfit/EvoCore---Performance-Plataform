import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  list: vi.fn(),
  approve: vi.fn(),
  correctEmail: vi.fn(),
  reject: vi.fn(),
  resend: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("../services/instructor-registration-request.service", () => ({
  createInstructorRegistrationRequest: mocks.create,
}));
vi.mock("../services/list-instructor-registration-requests.service", () => ({
  listInstructorRegistrationRequests: mocks.list,
}));
vi.mock("../services/approve-instructor-registration-request.service", () => ({
  approveInstructorRegistrationRequest: mocks.approve,
}));
vi.mock("../services/correct-approved-instructor-email.service", () => ({
  correctApprovedInstructorEmail: mocks.correctEmail,
}));
vi.mock("../services/reject-instructor-registration-request.service", () => ({
  rejectInstructorRegistrationRequest: mocks.reject,
}));
vi.mock("../services/resend-instructor-invitation.service", () => ({
  resendInstructorInvitation: mocks.resend,
}));
vi.mock("../services/EmailService", () => ({
  EmailService: { send: mocks.sendEmail },
}));

import { InstructorRegistrationRequestController as Controller } from "./instructor-registration-request.controller";

const maliciousName = 'João "Teste" <img src=x onerror=alert(1)> & O\'Neil';
const escapedName = "João &quot;Teste&quot; &lt;img src=x onerror=alert(1)&gt; &amp; O&#39;Neil";

function responseMock() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res as unknown as Response;
}

function requestMock(overrides: Record<string, unknown> = {}) {
  return {
    params: { id: "request-123" },
    body: { email: "new-instructor@example.test" },
    user: { id: "admin-123" },
    tenant: { gymId: "gym-123" },
    ...overrides,
  } as unknown as Request;
}

describe("InstructorRegistrationRequestController email HTML escaping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("FRONTEND_URL", "https://app.evocore.test");
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "EvoCore <onboarding@resend.dev>");
    mocks.sendEmail.mockResolvedValue({ id: "email-123" });
  });

  it("escapes instructor name and invitation href when approving", async () => {
    mocks.approve.mockResolvedValue({
      user: { id: "user-123", name: maliciousName, email: "instructor@example.test", role: "INSTRUCTOR", active: false },
      instructor: { id: "instructor-123" },
      invitationToken: "token-123",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });

    await Controller.approve(requestMock() , responseMock());

    const email = mocks.sendEmail.mock.calls[0][0];
    expect(email.html).toContain(escapedName);
    expect(email.html).not.toContain(maliciousName);
    expect(email.html).toContain('href="https://app.evocore.test/accept-invitation?token=token-123"');
    expect(email.text).toContain(maliciousName);
  });

  it("escapes instructor name and invitation href when resending", async () => {
    mocks.resend.mockResolvedValue({
      user: { id: "user-123", name: maliciousName, email: "instructor@example.test" },
      invitationToken: "token-456",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });

    await Controller.resendInvitation(requestMock(), responseMock());

    const email = mocks.sendEmail.mock.calls[0][0];
    expect(email.html).toContain(escapedName);
    expect(email.html).not.toContain(maliciousName);
    expect(email.html).toContain('href="https://app.evocore.test/accept-invitation?token=token-456"');
    expect(email.text).toContain(maliciousName);
  });

  it("escapes instructor name and invitation href when correcting email", async () => {
    mocks.correctEmail.mockResolvedValue({
      name: maliciousName,
      email: "new-instructor@example.test",
      invitationToken: "token-789",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });

    await Controller.correctEmail(requestMock(), responseMock());

    const email = mocks.sendEmail.mock.calls[0][0];
    expect(email.html).toContain(escapedName);
    expect(email.html).not.toContain(maliciousName);
    expect(email.html).toContain('href="https://app.evocore.test/accept-invitation?token=token-789"');
    expect(email.text).toContain(maliciousName);
  });
});

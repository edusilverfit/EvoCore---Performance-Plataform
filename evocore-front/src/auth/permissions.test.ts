import { describe, expect, it } from "vitest";
import {
  getDefaultRoute,
  roleCanAccess,
  routePermissions,
} from "./permissions";

describe("role permissions", () => {
  it("allows instructors to access workout and assessment workflows", () => {
    expect(roleCanAccess(routePermissions.workouts, "INSTRUCTOR")).toBe(true);
    expect(roleCanAccess(routePermissions.assessments, "INSTRUCTOR")).toBe(true);
    expect(roleCanAccess(routePermissions.reports, "INSTRUCTOR")).toBe(false);
  });

  it("restricts students to student-facing pages", () => {
    expect(roleCanAccess(routePermissions.notifications, "STUDENT")).toBe(true);
    expect(roleCanAccess(routePermissions.settings, "STUDENT")).toBe(true);
    expect(roleCanAccess(routePermissions.students, "STUDENT")).toBe(false);
    expect(roleCanAccess(routePermissions.workouts, "STUDENT")).toBe(false);
    expect(roleCanAccess(routePermissions.aiChat, "STUDENT")).toBe(false);
  });

  it("allows administrators and instructors to access the AI chat", () => {
    expect(roleCanAccess(routePermissions.aiChat, "ADMIN")).toBe(true);
    expect(roleCanAccess(routePermissions.aiChat, "INSTRUCTOR")).toBe(true);
  });

  it("sends each role to an allowed default page", () => {
    expect(getDefaultRoute("ADMIN")).toBe("/dashboard");
    expect(getDefaultRoute("INSTRUCTOR")).toBe("/workouts");
    expect(getDefaultRoute("STUDENT")).toBe("/notifications");
  });
});

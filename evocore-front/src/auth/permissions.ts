export const roles = ["ADMIN", "INSTRUCTOR", "STUDENT"] as const;

export type AppRole = (typeof roles)[number];

export type StoredUser = {
  name?: string;
  email?: string;
  role: AppRole;
};

export const roleLabels: Record<AppRole, string> = {
  ADMIN: "Administrador",
  INSTRUCTOR: "Instrutor",
  STUDENT: "Aluno",
};

function isAppRole(value: unknown): value is AppRole {
  return roles.some((role) => role === value);
}

export const routePermissions = {
  dashboard: ["ADMIN"],
  financialDashboard: ["ADMIN"],
  operationsHealth: ["ADMIN"],
  students: ["ADMIN"],
  studentPortal: ["STUDENT"],
  studentProfile: ["ADMIN"],
  workouts: ["ADMIN", "INSTRUCTOR"],
  assessments: ["ADMIN", "INSTRUCTOR"],
  assessmentAgenda: ["ADMIN"],
  instructorRequests: ["ADMIN"],
  notifications: ["ADMIN", "INSTRUCTOR", "STUDENT"],
  evolution: ["ADMIN", "INSTRUCTOR"],
  reports: ["ADMIN"],
  aiChat: ["ADMIN", "INSTRUCTOR"],
  settings: ["ADMIN", "INSTRUCTOR", "STUDENT"],
  accessControl: ["ADMIN", "INSTRUCTOR"],
} as const satisfies Record<string, readonly AppRole[]>;

const defaultRoutes: Record<AppRole, string> = {
  ADMIN: "/dashboard",
  INSTRUCTOR: "/workouts",
  STUDENT: "/student-portal",
};

export function roleCanAccess(allowedRoles: readonly AppRole[], role: AppRole) {
  return allowedRoles.some((allowedRole) => allowedRole === role);
}

export function getDefaultRoute(role: AppRole) {
  return defaultRoutes[role];
}

export function getStoredUser(): StoredUser | null {
  if (!localStorage.getItem("token")) return null;

  try {
    const storedUser: unknown = JSON.parse(localStorage.getItem("user") ?? "null");
    if (!storedUser || typeof storedUser !== "object") return null;
    const user = storedUser as Record<string, unknown>;
    if (!isAppRole(user.role)) return null;

    return {
      name: typeof user.name === "string" ? user.name : undefined,
      email: typeof user.email === "string" ? user.email : undefined,
      role: user.role,
    };
  } catch {
    return null;
  }
}

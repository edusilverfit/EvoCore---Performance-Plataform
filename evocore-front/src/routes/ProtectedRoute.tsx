import { Navigate } from "react-router-dom";
import type { ReactNode } from "react";
import {
  getDefaultRoute,
  getStoredUser,
  roleCanAccess,
  type AppRole,
} from "../auth/permissions";

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly AppRole[];
  children: ReactNode;
}) {
  const user = getStoredUser();
  if (!user) return <Navigate to="/login" replace />;
  if (!roleCanAccess(allowedRoles, user.role)) {
    return <Navigate to={getDefaultRoute(user.role)} replace />;
  }

  return children;
}

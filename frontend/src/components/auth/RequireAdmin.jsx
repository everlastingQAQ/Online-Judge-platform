import { Navigate, Outlet } from "react-router-dom";

import { getStoredUser } from "../../services/authStorage";

export function RequireAdmin() {
  const user = getStoredUser();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== "admin") {
    return <Navigate to="/problems" replace />;
  }

  return <Outlet />;
}

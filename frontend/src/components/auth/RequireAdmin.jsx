import { Navigate, Outlet } from "react-router-dom";

import { getStoredUser } from "../../services/authStorage";
import { isAdminRole } from "../../utils/roles";

export function RequireAdmin() {
  const user = getStoredUser();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdminRole(user.role)) {
    return <Navigate to="/problems" replace />;
  }

  return <Outlet />;
}

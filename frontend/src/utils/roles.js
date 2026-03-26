export function isAdminRole(role) {
  return role === "admin";
}

export function isSuperAdminRole(userOrRole, isSuperAdmin = false) {
  if (typeof userOrRole === "object" && userOrRole !== null) {
    return userOrRole.role === "admin" && Boolean(userOrRole.is_super_admin);
  }
  return userOrRole === "admin" && Boolean(isSuperAdmin);
}

export function formatRoleLabel(role, isSuperAdmin = false) {
  if (role === "admin" && isSuperAdmin) {
    return "Super 管理员";
  }
  if (role === "admin") {
    return "管理员";
  }
  return "普通用户";
}

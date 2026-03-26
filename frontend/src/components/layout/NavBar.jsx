import { NavLink, useNavigate } from "react-router-dom";

import { AvatarBadge } from "../user/AvatarBadge";
import { useAuth } from "../../hooks/useAuth";
import { clearAuthSession } from "../../services/authStorage";
import { isAdminRole } from "../../utils/roles";

const navLinks = [
  { to: "/problems", label: "题目" },
  { to: "/contests", label: "比赛" },
  { to: "/leaderboard", label: "排行榜" },
  { to: "/submissions", label: "提交记录", requiresAuth: true },
  { to: "/judge", label: "判题监控" },
];
const adminLinks = [
  { to: "/admin/problems", label: "题目管理" },
  { to: "/admin/contests", label: "比赛管理" },
  { to: "/admin/users", label: "用户管理" },
];

function navTabClassName() {
  return ({ isActive }) =>
    [
      "nav-tab",
      isActive ? "nav-tab-active" : "",
    ]
      .filter(Boolean)
      .join(" ");
}

export function NavBar() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const navLinkClassName = navTabClassName();
  const mainLinks = navLinks.filter((link) => !link.requiresAuth || isAuthenticated);
  const managementLinks = isAuthenticated && isAdminRole(user?.role) ? adminLinks : [];
  const authLinks = isAuthenticated
    ? []
    : [
        { to: "/login", label: "登录" },
        { to: "/register", label: "注册" },
      ];

  return (
    <header className="nav-header sticky top-0 z-20 border-b">
      <div className="mx-auto w-full max-w-7xl px-4 py-1.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <NavLink className="flex min-w-fit items-center gap-3" to="/">
            <div className="nav-brand-badge flex h-9 w-9 items-center justify-center rounded-xl border text-[13px] font-bold tracking-[0.24em]">
              OJ
            </div>
            <div>
              <div className="nav-brand-title text-[13px] font-semibold uppercase tracking-[0.3em]">
                WUSTACM OJ
              </div>
              <div className="nav-brand-copy text-xs">WUSTACM OJ</div>
            </div>
          </NavLink>

          <nav className="nav-strip flex-1" aria-label="Primary">
            {mainLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={navLinkClassName}>
                {link.label}
              </NavLink>
            ))}

            {managementLinks.length > 0 ? <div className="nav-divider" aria-hidden="true" /> : null}

            {managementLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={navLinkClassName}>
                {link.label}
              </NavLink>
            ))}

            <div className="ml-auto flex items-center gap-1">
              <div className="nav-divider" aria-hidden="true" />
              {isAuthenticated ? (
                <div className="nav-account-menu">
                  <NavLink
                    to="/profile"
                    className={`${navLinkClassName} nav-account-trigger`}
                    aria-haspopup="menu"
                  >
                    <span>{user?.username ?? "已登录"}</span>
                    <AvatarBadge avatarKey={user?.avatar_key} username={user?.username} size={32} className="rounded-xl" />
                  </NavLink>
                  <div className="nav-account-popup" role="menu" aria-label="账号菜单">
                    <NavLink
                      to="/profile"
                      className="nav-account-item"
                      role="menuitem"
                    >
                      个人主页
                    </NavLink>
                    <NavLink
                      to="/settings"
                      className="nav-account-item"
                      role="menuitem"
                    >
                      账户设置
                    </NavLink>
                    <button
                      className="nav-account-item"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        clearAuthSession();
                        navigate("/");
                      }}
                    >
                      退出登录
                    </button>
                  </div>
                </div>
              ) : (
                authLinks.map((link) => (
                  <NavLink key={link.to} to={link.to} className={navLinkClassName}>
                    {link.label}
                  </NavLink>
                ))
              )}
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}

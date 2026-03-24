import { NavLink } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";

const publicLinks = [
  { to: "/problems", label: "题目" },
  { to: "/contests", label: "比赛" },
  { to: "/submissions", label: "提交记录", requiresAuth: true },
  { to: "/judge", label: "判题监控" },
];
const privateLinks = [
  { to: "/settings", label: "设置" },
];
const adminLinks = [
  { to: "/admin/problems", label: "题目管理" },
  { to: "/admin/contests", label: "比赛管理" },
];

export function NavBar() {
  const { isAuthenticated, logout, user } = useAuth();

  return (
    <header className="sticky top-0 z-20 border-b border-[color:var(--theme-border)] bg-[color:var(--theme-nav-bg)] backdrop-blur-xl">
      <div className="page-shell flex items-center justify-between py-4">
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[color:var(--theme-accent-border)] bg-[color:var(--theme-accent-surface)] text-sm font-bold tracking-[0.24em] text-[color:var(--theme-accent-strong)]">
            OJ
          </div>
          <div>
            <div className="text-sm font-semibold uppercase tracking-[0.32em] text-[color:var(--theme-accent-soft)]">
              Contest Demo
            </div>
            <div className="text-xs text-[color:var(--theme-text-muted)]">教学演示版 Online Judge</div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-1 rounded-2xl border border-[color:var(--theme-border)] bg-[color:var(--theme-nav-pill)] p-1">
          {publicLinks
            .filter((link) => !link.requiresAuth || isAuthenticated)
            .map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                [
                  "rounded-xl px-4 py-2 text-sm font-medium transition",
                  isActive
                    ? "bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                    : "text-[color:var(--theme-text)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
                ].join(" ")
              }
            >
              {link.label}
            </NavLink>
          ))}

          {isAuthenticated
            ? privateLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    [
                      "rounded-xl px-4 py-2 text-sm font-medium transition",
                      isActive
                        ? "bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                        : "text-[color:var(--theme-text)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
                    ].join(" ")
                  }
                >
                  {link.label}
                </NavLink>
              ))
            : null}
          </nav>

          {isAuthenticated && user?.role === "admin"
            ? adminLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    [
                      "rounded-xl px-4 py-2 text-sm transition",
                      isActive
                        ? "bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                        : "text-[color:var(--theme-text)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
                    ].join(" ")
                  }
                >
                  {link.label}
                </NavLink>
              ))
            : null}

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <NavLink
                to="/profile"
                className="hidden rounded-full border border-[color:var(--theme-border)] px-4 py-2 text-sm text-[color:var(--theme-text)] transition hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)] md:block"
              >
                {user?.username ?? "已登录"}
              </NavLink>
              <button
                className="rounded-full bg-[color:var(--theme-tab-active-bg)] px-4 py-2 text-sm font-medium text-[color:var(--theme-tab-active-text)] transition hover:opacity-90"
                onClick={logout}
                type="button"
              >
                退出
              </button>
            </div>
          ) : (
            <>
              <NavLink
                to="/login"
                className={({ isActive }) =>
                  [
                    "rounded-xl px-4 py-2 text-sm transition",
                    isActive
                      ? "bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                      : "text-[color:var(--theme-text)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
                  ].join(" ")
                }
              >
                登录
              </NavLink>
              <NavLink
                to="/register"
                className={({ isActive }) =>
                  [
                    "rounded-xl px-4 py-2 text-sm transition",
                    isActive
                      ? "bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                      : "text-[color:var(--theme-text)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
                  ].join(" ")
                }
              >
                注册
              </NavLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

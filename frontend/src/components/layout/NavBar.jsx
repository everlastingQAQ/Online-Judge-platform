import { NavLink } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";
import { useTheme } from "../theme/ThemeProvider";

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
];

function navTabClassName(isLight) {
  return ({ isActive }) =>
    [
      "nav-tab",
      isLight ? "nav-tab-light" : "nav-tab-dark",
      isActive ? (isLight ? "nav-tab-active-light" : "nav-tab-active-dark") : "",
    ]
      .filter(Boolean)
      .join(" ");
}

export function NavBar() {
  const { isAuthenticated, user } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const navLinkClassName = navTabClassName(isLight);
  const headerClassName = [
    "sticky top-0 z-20 border-b",
    isLight ? "nav-header-light" : "nav-header-dark",
  ].join(" ");
  const navStripClassName = [
    "nav-strip flex-1",
    isLight ? "nav-strip-light" : "nav-strip-dark",
  ].join(" ");
  const brandTitleClassName = isLight
    ? "text-[13px] font-semibold uppercase tracking-[0.3em] text-sky-700"
    : "text-[13px] font-semibold uppercase tracking-[0.3em] text-[color:var(--theme-accent-soft)]";
  const brandCopyClassName = isLight ? "text-xs text-slate-600" : "text-xs text-[color:var(--theme-text-muted)]";
  const brandBadgeClassName = [
    "flex h-9 w-9 items-center justify-center rounded-xl border text-[13px] font-bold tracking-[0.24em]",
    isLight
      ? "border-sky-200 bg-sky-50 text-slate-900"
      : "border-[color:var(--theme-accent-border)] bg-[color:var(--theme-accent-surface)] text-[color:var(--theme-accent-strong)]",
  ].join(" ");
  const mainLinks = navLinks.filter((link) => !link.requiresAuth || isAuthenticated);
  const managementLinks = isAuthenticated && user?.role === "admin" ? adminLinks : [];
  const authLinks = isAuthenticated
    ? [
        { to: "/profile", label: user?.username ?? "已登录" },
      ]
    : [
        { to: "/login", label: "登录" },
        { to: "/register", label: "注册" },
      ];

  return (
    <header className={headerClassName}>
      <div className="mx-auto w-full max-w-7xl px-4 py-1.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <NavLink className="flex min-w-fit items-center gap-3" to="/">
            <div className={brandBadgeClassName}>
              OJ
            </div>
            <div>
              <div className={brandTitleClassName}>
                Contest Demo
              </div>
              <div className={brandCopyClassName}>教学演示版 Online Judge</div>
            </div>
          </NavLink>

          <nav className={navStripClassName} aria-label="Primary">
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
              {authLinks.map((link) => (
                <NavLink key={link.to} to={link.to} className={navLinkClassName}>
                  {link.label}
                </NavLink>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}

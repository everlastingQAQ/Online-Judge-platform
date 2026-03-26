import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

const quickLinks = [
  {
    title: "题目库",
    copy: "查看所有题目，可通过所搜名称或标签来查找",
    to: "/problems",
    cta: "开始找题",
  },
  {
    title: "比赛",
    copy: "查看正在进行或已发布比赛，进入榜单和比赛题面。",
    to: "/contests",
    cta: "查看比赛",
  },
  {
    title: "判题监控",
    copy: "查看判题状态",
    to: "/judge",
    cta: "打开监控",
  },
];

export function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="grid gap-8">
      <section className={["home-hero", isAuthenticated ? "home-hero-single" : ""].filter(Boolean).join(" ")}>
        <div className="home-hero-copy">
          <div className="home-eyebrow">WUSTACM OJ</div>
          <h1 className={["home-title", isAuthenticated ? "home-title-inline" : ""].filter(Boolean).join(" ")}>
            <span className="home-title-main">欢迎来到 WUSTACM OnlineJudge</span>
          </h1>
        </div>

        {!isAuthenticated ? (
          <aside className="home-sidecard">
            <div className="home-preview-label">账户入口</div>
            <div className="home-sidecard-title">登录 / 注册</div>
            <p className="home-sidecard-copy">登录后可以查看个人主页、提交记录，并参加比赛。</p>
            <div className="home-sidecard-list">
              <Link className="primary-button w-full justify-center" to="/login">
                登录
              </Link>
              <Link className="ghost-button w-full justify-center" to="/register">
                注册
              </Link>
            </div>
          </aside>
        ) : null}
      </section>

      <section className="home-link-grid">
        {quickLinks.map((item) => (
          <article key={item.to} className="home-link-card">
            <div>
              <div className="home-preview-label">Quick Link</div>
              <h2 className="mt-4 text-2xl font-semibold text-[color:var(--theme-title)]">{item.title}</h2>
              <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text-muted)]">{item.copy}</p>
            </div>
            <Link className="ghost-button mt-6 w-fit" to={item.to}>
              {item.cta}
            </Link>
          </article>
        ))}
      </section>
    </div>
  );
}

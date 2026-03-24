import { Link } from "react-router-dom";

import { useTheme } from "../components/theme/ThemeProvider";

const quickLinks = [
  {
    title: "题目库",
    copy: "按难度、标签和通过状态找题，直接进入日常刷题路径。",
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
    copy: "所有人都可以查看判题概览，管理员还能追踪失败提交。",
    to: "/judge",
    cta: "打开监控",
  },
];

const featureRows = [
  ["本地用户、题库、比赛和排行榜管理", "Redis 队列 + worker + Docker 沙箱真实判题"],
  ["题库标签筛选、分页和已通过状态", "比赛榜单、封榜、揭榜和历史快照"],
];

export function HomePage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="grid gap-8">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="home-eyebrow">Online Judge</div>
          <h1 className="home-title">题库、比赛与判题，放在一个更顺手的首页里。</h1>
          <p className="home-subtitle">
            这套首页保留原来 OJ 的深色工作流质感，同时补上可读性更高的浅色模式。进入题库、比赛、判题监控和个人主页都在同一条路径里。
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="primary-button" to="/problems">
              进入题目库
            </Link>
            <button className="ghost-button" type="button" onClick={toggleTheme}>
              切换到{theme === "dark" ? "浅色" : "深色"}模式
            </button>
          </div>
        </div>

        <aside className="home-sidecard">
          <div className="home-preview-label">当前模式</div>
          <div className="home-sidecard-title">{theme === "dark" ? "深色主题" : "浅色主题"}</div>
          <p className="home-sidecard-copy">
            深色延续原站的深底网格工作台风格；浅色则提升正文、按钮和卡片的对比度，适合白天浏览。
          </p>
          <div className="home-sidecard-list">
            <div className="home-sidecard-item">
              <span>题库</span>
              <strong>分页 / 标签 / 已通过</strong>
            </div>
            <div className="home-sidecard-item">
              <span>判题</span>
              <strong>Redis + Worker + Docker</strong>
            </div>
            <div className="home-sidecard-item">
              <span>比赛</span>
              <strong>报名 / 榜单 / 封榜</strong>
            </div>
            <div className="home-sidecard-item">
              <span>监控</span>
              <strong>所有人可看概览</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="home-link-grid">
        {quickLinks.map((item) => (
          <article key={item.to} className="home-link-card">
            <div className="home-preview-label">Quick Link</div>
            <h2 className="mt-4 text-2xl font-semibold text-[color:var(--theme-title)]">{item.title}</h2>
            <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text-muted)]">{item.copy}</p>
            <Link className="ghost-button mt-6 w-fit" to={item.to}>
              {item.cta}
            </Link>
          </article>
        ))}
      </section>

      <section className="home-feature-panel">
        <div className="home-eyebrow">What Is Included</div>
        <div className="home-feature-grid">
          {featureRows.flat().map((item) => (
            <div key={item} className="home-feature-item">
              <div className="home-feature-dot" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

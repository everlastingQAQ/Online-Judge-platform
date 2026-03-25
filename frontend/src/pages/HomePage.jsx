import { Link } from "react-router-dom";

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
  return (
    <div className="grid gap-8">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="home-eyebrow">Online Judge</div>
          <h1 className="home-title">题库、比赛与判题，放在一个更顺手的首页里。</h1>
          <p className="home-subtitle">
            这套首页保留原来 OJ 的工作台质感，同时把题库、比赛、提交记录和判题监控整理进顶部栏目。主题模式、邮箱和密码维护统一收进个人主页。
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="primary-button" to="/problems">
              进入题目库
            </Link>
            <Link className="ghost-button" to="/profile">
              打开个人主页
            </Link>
          </div>
        </div>

        <aside className="home-sidecard">
          <div className="home-preview-label">账户入口</div>
          <div className="home-sidecard-title">个人主页</div>
          <p className="home-sidecard-copy">
            深浅模式切换、修改邮箱和修改密码现在都在个人主页里。点击右上角用户名即可进入。
          </p>
          <div className="home-sidecard-list">
            <div className="home-sidecard-item">
              <span>个人主页</span>
              <strong>主题 / 邮箱 / 密码</strong>
            </div>
            <div className="home-sidecard-item">
              <span>入口</span>
              <strong>点击右上角用户名进入</strong>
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

import { Link } from "react-router-dom";

import { PageHeader } from "../components/ui/PageHeader";

const batchCards = [
  {
    to: "/admin/users/import",
    eyebrow: "Import",
    title: "导入用户",
  },
  {
    to: "/admin/users/generate",
    eyebrow: "Generate",
    title: "生成用户",
  },
];

export function AdminUserBatchPage() {
  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Admin"
        title="批量处理用户"
        actions={
          <Link className="ghost-button" to="/admin/users">
            返回用户管理
          </Link>
        }
      />

      <section className="panel p-6">
        <div className="grid gap-4 md:grid-cols-2">
          {batchCards.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5 transition hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]"
            >
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">{item.eyebrow}</div>
              <div className="mt-2 text-lg font-semibold text-[color:var(--theme-title)]">{item.title}</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

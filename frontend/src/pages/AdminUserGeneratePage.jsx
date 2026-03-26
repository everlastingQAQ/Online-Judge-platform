import { useState } from "react";
import { Link } from "react-router-dom";

import { PageHeader } from "../components/ui/PageHeader";
import { generateAdminUsers } from "../services/admin";

export function AdminUserGeneratePage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [generatedUsers, setGeneratedUsers] = useState([]);
  const [generateForm, setGenerateForm] = useState({
    prefix: "user",
    count: 10,
    start_index: 1,
    email_domain: "users.local",
    password_length: 10,
  });

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow="Admin" title="生成用户" />

      {message ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}

      <section className="panel p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">批量生成</div>
          <Link className="ghost-button" to="/admin/users">返回用户管理</Link>
        </div>
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setMessage("");
            setError("");
            try {
              const result = await generateAdminUsers({
                ...generateForm,
                count: Number(generateForm.count),
                start_index: Number(generateForm.start_index),
                password_length: Number(generateForm.password_length),
                role: "user",
              });
              setGeneratedUsers(result.created_items);
              setMessage(`成功生成 ${result.created_items.length} 个账号。`);
            } catch (submitError) {
              setError(submitError.message);
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <input className="input-field" placeholder="前缀" value={generateForm.prefix} onChange={(event) => setGenerateForm((current) => ({ ...current, prefix: event.target.value }))} />
            <input className="input-field" placeholder="数量" type="number" min="1" max="200" value={generateForm.count} onChange={(event) => setGenerateForm((current) => ({ ...current, count: event.target.value }))} />
            <input className="input-field" placeholder="起始编号" type="number" min="1" value={generateForm.start_index} onChange={(event) => setGenerateForm((current) => ({ ...current, start_index: event.target.value }))} />
            <input className="input-field" placeholder="邮箱域名" value={generateForm.email_domain} onChange={(event) => setGenerateForm((current) => ({ ...current, email_domain: event.target.value }))} />
            <input className="input-field col-span-2" placeholder="密码长度" type="number" min="6" max="32" value={generateForm.password_length} onChange={(event) => setGenerateForm((current) => ({ ...current, password_length: event.target.value }))} />
          </div>
          <div>
            <button className="primary-button" type="submit">生成用户</button>
          </div>
        </form>
      </section>

      {generatedUsers.length ? (
        <section className="panel p-4">
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">生成结果</div>
          <div className="grid gap-2">
            {generatedUsers.map((item) => (
              <div key={item.id} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
                {item.username} / {item.email} / 初始密码：<span className="font-semibold text-[color:var(--theme-title)]">{item.generated_password}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

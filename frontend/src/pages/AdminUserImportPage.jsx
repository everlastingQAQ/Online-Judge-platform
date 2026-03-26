import { useState } from "react";
import { Link } from "react-router-dom";

import { PageHeader } from "../components/ui/PageHeader";
import { importAdminUsers } from "../services/admin";

function parseImportText(raw) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [username = "", email = "", password = ""] = line.split(",").map((part) => part.trim());
      return { username, email, password, role: "user" };
    });
}

export function AdminUserImportPage() {
  const [importText, setImportText] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [importErrors, setImportErrors] = useState([]);

  return (
    <div className="grid gap-4">
      <PageHeader eyebrow="Admin" title="导入用户" />

      {message ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}
      {importErrors.length ? (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">
          <div className="mb-2 font-semibold">导入错误</div>
          <div className="grid gap-1">
            {importErrors.map((item, index) => (
              <div key={`${item.username ?? "user"}-${index}`}>
                第 {item.index} 条{item.username ? ` / ${item.username}` : ""}{item.field ? ` / ${item.field}` : ""}：{item.message}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <section className="panel p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">批量导入</div>
          <Link className="ghost-button" to="/admin/users">返回用户管理</Link>
        </div>
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setMessage("");
            setError("");
            setImportErrors([]);
            try {
              const items = parseImportText(importText);
              const result = await importAdminUsers({ items });
              setImportText("");
              setMessage(`成功导入 ${result.created_items.length} 个账号。`);
            } catch (submitError) {
              setError(submitError.message);
              setImportErrors(submitError.details ?? []);
            }
          }}
        >
          <textarea
            className="input-field min-h-40"
            placeholder="每行一个：username,email,password"
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
          />
          <div>
            <button className="primary-button" type="submit">导入用户</button>
          </div>
        </form>
      </section>
    </div>
  );
}

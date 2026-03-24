import { useState } from "react";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { updateMyEmail, updateMyPassword } from "../services/auth";
import { getAccessToken, persistAuthSession } from "../services/authStorage";
import { useTheme } from "../components/theme/ThemeProvider";

export function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [emailForm, setEmailForm] = useState({
    email: user?.email ?? "",
    current_password: "",
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  if (!user) {
    return <EmptyState title="需要登录" description="登录后才能修改账户设置。" />;
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Settings"
        title="设置"
        description="在这里维护账户信息和界面偏好。"
      />

      {message ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      ) : null}

      <section className="panel p-6">
        <div className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Theme</div>
          <h2 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">界面主题</h2>
        </div>
        <div className="flex gap-3">
          <button
            className={["ghost-button", theme === "light" ? "border-[color:var(--theme-accent-border)] bg-[color:var(--theme-accent-surface)]" : ""].join(" ")}
            type="button"
            onClick={() => setTheme("light")}
          >
            浅色模式
          </button>
          <button
            className={["ghost-button", theme === "dark" ? "border-[color:var(--theme-accent-border)] bg-[color:var(--theme-accent-surface)]" : ""].join(" ")}
            type="button"
            onClick={() => setTheme("dark")}
          >
            深色模式
          </button>
        </div>
      </section>

      <section className="panel p-6">
        <div className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Account</div>
          <h2 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">修改邮箱</h2>
        </div>
        <form
          className="grid gap-4 md:max-w-xl"
          onSubmit={async (event) => {
            event.preventDefault();
            setMessage("");
            setError("");
            try {
              const nextUser = await updateMyEmail(emailForm);
              persistAuthSession(getAccessToken(), nextUser);
              setEmailForm((current) => ({ ...current, current_password: "" }));
              setMessage("邮箱已更新。");
            } catch (submitError) {
              setError(submitError.message);
            }
          }}
        >
          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">新邮箱</span>
            <input
              className="input-field"
              type="email"
              value={emailForm.email}
              onChange={(event) => setEmailForm((current) => ({ ...current, email: event.target.value }))}
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">当前密码</span>
            <input
              className="input-field"
              type="password"
              value={emailForm.current_password}
              onChange={(event) => setEmailForm((current) => ({ ...current, current_password: event.target.value }))}
            />
          </label>
          <div>
            <button className="primary-button" type="submit">保存邮箱</button>
          </div>
        </form>
      </section>

      <section className="panel p-6">
        <div className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Security</div>
          <h2 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">修改密码</h2>
        </div>
        <form
          className="grid gap-4 md:max-w-xl"
          onSubmit={async (event) => {
            event.preventDefault();
            setMessage("");
            setError("");
            if (passwordForm.new_password !== passwordForm.confirm_password) {
              setError("两次输入的新密码不一致。");
              return;
            }
            try {
              const response = await updateMyPassword({
                current_password: passwordForm.current_password,
                new_password: passwordForm.new_password,
              });
              setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
              setMessage(response.message);
            } catch (submitError) {
              setError(submitError.message);
            }
          }}
        >
          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">当前密码</span>
            <input
              className="input-field"
              type="password"
              value={passwordForm.current_password}
              onChange={(event) => setPasswordForm((current) => ({ ...current, current_password: event.target.value }))}
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">新密码</span>
            <input
              className="input-field"
              type="password"
              value={passwordForm.new_password}
              onChange={(event) => setPasswordForm((current) => ({ ...current, new_password: event.target.value }))}
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">确认新密码</span>
            <input
              className="input-field"
              type="password"
              value={passwordForm.confirm_password}
              onChange={(event) => setPasswordForm((current) => ({ ...current, confirm_password: event.target.value }))}
            />
          </label>
          <div>
            <button className="primary-button" type="submit">保存密码</button>
          </div>
        </form>
      </section>
    </div>
  );
}

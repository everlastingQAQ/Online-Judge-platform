import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { PageHeader } from "../components/ui/PageHeader";
import { loginUser } from "../services/auth";
import { persistAuthSession } from "../services/authStorage";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const sessionExpired = searchParams.get("expired") === "1";
  const redirectTarget = searchParams.get("from") || location.state?.from || "/problems";
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const result = await loginUser(form);
      persistAuthSession(result.access_token, result.user);
      navigate(redirectTarget, { replace: true });
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        eyebrow="Auth"
        title="登录演示账号"
        description="使用现有 backend 的 JWT 登录接口，登录后会把 token 保存到本地浏览器存储中。"
      />

      <form className="panel p-8" onSubmit={handleSubmit}>
        <div className="grid gap-5">
          {sessionExpired ? (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
              登录状态已失效，请重新登录后继续操作。
            </div>
          ) : null}

          <label className="grid gap-2">
            <span className="text-sm text-slate-300">用户名</span>
            <input
              className="input-field"
              placeholder="请输入用户名"
              value={form.username}
              onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-slate-300">密码</span>
            <input
              className="input-field"
              type="password"
              placeholder="请输入密码"
              value={form.password}
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            />
          </label>

          {error ? <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button className="primary-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? "登录中..." : "登录"}
            </button>
            <Link className="ghost-button" to="/register">
              去注册
            </Link>
          </div>
        </div>
      </form>
    </div>
  );
}

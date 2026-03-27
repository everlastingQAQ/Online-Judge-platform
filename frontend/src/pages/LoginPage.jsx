import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { PageHeader } from "../components/ui/PageHeader";
import { loginUser } from "../services/auth";
import { persistAuthSession } from "../services/authStorage";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const searchParams = new URLSearchParams(location.search);
  const sessionExpired = searchParams.get("expired") === "1";
  const redirectTarget = searchParams.get("from") || location.state?.from || "/problems";
  const [form, setForm] = useState({ login: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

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
        title="登录"
      />

      <form className="panel p-8" onSubmit={handleSubmit}>
        <div className="grid gap-5">
          {sessionExpired ? (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
              登录状态已失效，请重新登录后继续操作。
            </div>
          ) : null}

          <label className="grid gap-2">
            <span className="text-sm text-slate-300">用户名或邮箱</span>
            <input
              className="input-field"
              type="text"
              placeholder="请输入用户名或邮箱"
              value={form.login}
              onChange={(event) => setForm((current) => ({ ...current, login: event.target.value }))}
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

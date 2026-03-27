import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { PageHeader } from "../components/ui/PageHeader";
import { registerUser } from "../services/auth";

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const searchParams = new URLSearchParams(location.search);
  const redirectTarget = searchParams.get("from") || location.state?.from || "/problems";
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm_password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (form.password !== form.confirm_password) {
      setError("两次输入的密码不一致");
      return;
    }

    setIsSubmitting(true);

    try {
      await registerUser({
        username: form.username,
        email: form.email,
        password: form.password,
      });
      navigate("/login", { replace: true });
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
        title="创建参赛账号"
        description="接入现有 backend 注册接口。注册成功后会直接跳转到登录页。"
      />

      <form className="panel p-8" onSubmit={handleSubmit}>
        <div className="grid gap-5">
          <label className="grid gap-2">
            <span className="text-sm text-slate-300">用户名</span>
            <input
              className="input-field"
              placeholder="例如 team_alpha"
              value={form.username}
              onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-slate-300">邮箱</span>
            <input
              className="input-field"
              placeholder="example@campus.edu"
              value={form.email}
              onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-slate-300">密码</span>
            <input
              className="input-field"
              type="password"
              placeholder="至少 6 位"
              value={form.password}
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-slate-300">确认密码</span>
            <input
              className="input-field"
              type="password"
              placeholder="请再次输入密码"
              value={form.confirm_password}
              onChange={(event) => setForm((current) => ({ ...current, confirm_password: event.target.value }))}
            />
          </label>

          {error ? <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{error}</div> : null}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button className="primary-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? "注册中..." : "注册"}
            </button>
            <Link className="ghost-button" to="/login">
              返回登录
            </Link>
          </div>
        </div>
      </form>
    </div>
  );
}

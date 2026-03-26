import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useActionFeedback } from "../ui/ActionFeedbackProvider";
import { AvatarBadge } from "../user/AvatarBadge";
import { useAuth } from "../../hooks/useAuth";
import { updateMyAvatar, updateMyEmail, updateMyPassword, uploadMyAvatar } from "../../services/auth";
import { clearAuthSession, getAccessToken, persistAuthSession } from "../../services/authStorage";
import { useTheme } from "../theme/ThemeProvider";
import { resolveAvatarName } from "../../utils/avatars";

const themeOptions = [
  { id: "light", label: "浅色模式", description: "更适合白天浏览，正文和卡片层级更清楚。" },
  { id: "dark", label: "深色模式", description: "保留 OJ 工作台观感，适合长时间刷题和看提交。" },
];

export function ProfileSettingsSections() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { showFeedback } = useActionFeedback();
  const [emailForm, setEmailForm] = useState({
    email: user?.email ?? "",
    current_password: "",
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [avatarFileName, setAvatarFileName] = useState("");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const avatarInputRef = useRef(null);

  if (!user) {
    return null;
  }

  return (
    <>
      {message ? (
        <div className="mb-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="mb-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6">
        <section id="avatar" className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
          <div className="mb-5">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Avatar</div>
            <h3 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">修改头像</h3>
          </div>
          <div className="mb-5 flex items-center gap-4">
            <AvatarBadge avatarKey={user.avatar_key} username={user.username} size={72} className="rounded-3xl" />
          </div>
          <div className="md:max-w-xl">
            <input
              ref={avatarInputRef}
              className="hidden"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={async (event) => {
                const file = event.target.files?.[0] ?? null;
                setMessage("");
                setError("");
                if (!file) {
                  setAvatarFileName("");
                  return;
                }
                setAvatarFileName(file.name);
                setIsUploadingAvatar(true);
                try {
                  const nextUser = await uploadMyAvatar(file);
                  persistAuthSession(getAccessToken(), nextUser);
                  setAvatarFileName("");
                  setMessage("头像已更新。");
                  showFeedback("头像已更新。", { tone: "success" });
                } catch (submitError) {
                  setError(submitError.message);
                  showFeedback(submitError.message, { tone: "error", duration: 2200 });
                } finally {
                  setIsUploadingAvatar(false);
                  if (avatarInputRef.current) {
                    avatarInputRef.current.value = "";
                  }
                }
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-3.5 py-4 text-left transition hover:bg-[color:var(--theme-hover-bg)]"
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
              >
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-accent-soft)]">上传头像</div>
                <div className="mt-1.5 text-sm font-semibold text-[color:var(--theme-title)]">
                  {isUploadingAvatar ? "上传中..." : avatarFileName || "选择图片文件"}
                </div>
              </button>
              <button
                className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-3.5 py-4 text-left transition hover:bg-[color:var(--theme-hover-bg)]"
                type="button"
                disabled={isUploadingAvatar}
                onClick={async () => {
                  setMessage("");
                  setError("");
                  try {
                    const nextUser = await updateMyAvatar({ avatar_key: user.username });
                    persistAuthSession(getAccessToken(), nextUser);
                    setAvatarFileName("");
                    if (avatarInputRef.current) {
                      avatarInputRef.current.value = "";
                    }
                    setMessage("已恢复默认头像。");
                    showFeedback("已恢复默认头像。", { tone: "success" });
                  } catch (submitError) {
                    setError(submitError.message);
                    showFeedback(submitError.message, { tone: "error", duration: 2200 });
                  }
                }}
              >
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-accent-soft)]">默认头像</div>
                <div className="mt-1.5 text-sm font-semibold text-[color:var(--theme-title)]">恢复默认头像</div>
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
          <div className="mb-5">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Theme</div>
            <h3 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">界面主题</h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {themeOptions.map((option) => {
              const isActive = theme === option.id;
              return (
                <button
                  key={option.id}
                  className={[
                    "rounded-3xl border p-5 text-left transition",
                    isActive
                      ? "border-[color:var(--theme-accent-border)] bg-[color:var(--theme-accent-surface)]"
                      : "border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] hover:bg-[color:var(--theme-hover-bg)]",
                  ].join(" ")}
                  type="button"
                  onClick={() => {
                    setTheme(option.id);
                    showFeedback(`已切换到${option.label}。`, { tone: "success" });
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-lg font-semibold text-[color:var(--theme-title)]">{option.label}</div>
                    <span
                      className={[
                        "rounded-full px-3 py-1 text-xs font-semibold",
                        isActive
                          ? "bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                          : "border border-[color:var(--theme-panel-border)] text-[color:var(--theme-text-muted)]",
                      ].join(" ")}
                    >
                      {isActive ? "当前使用" : "点击切换"}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text-muted)]">{option.description}</p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6">
          <section className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Account</div>
              <h3 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">修改邮箱</h3>
            </div>
            <form
              className="grid gap-4"
              onSubmit={async (event) => {
                event.preventDefault();
                setMessage("");
                setError("");
                try {
                  const nextUser = await updateMyEmail(emailForm);
                  persistAuthSession(getAccessToken(), nextUser);
                  setEmailForm((current) => ({ ...current, current_password: "" }));
                  setMessage("邮箱已更新。");
                  showFeedback("邮箱已更新。", { tone: "success" });
                } catch (submitError) {
                  setError(submitError.message);
                  showFeedback(submitError.message, { tone: "error", duration: 2200 });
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
        </div>

        <div className="grid gap-6">
          <section className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Security</div>
              <h3 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">修改密码</h3>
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
                  showFeedback(response.message, { tone: "success" });
                } catch (submitError) {
                  setError(submitError.message);
                  showFeedback(submitError.message, { tone: "error", duration: 2200 });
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

          <section className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Session</div>
              <h3 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">退出登录</h3>
            </div>
            <button
              className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
              type="button"
              onClick={() => {
                clearAuthSession();
                showFeedback("已退出当前账号。", { tone: "success" });
                navigate("/");
              }}
            >
              退出账号
            </button>
          </section>
        </div>
      </div>
    </>
  );
}

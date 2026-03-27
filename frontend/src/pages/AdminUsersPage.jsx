import { useEffect, useMemo, useState } from "react";

import { AvatarBadge } from "../components/user/AvatarBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { SelectField } from "../components/ui/SelectField";
import { useAuth } from "../hooks/useAuth";
import { bulkSetAdminUsersActive, deleteAdminUser, fetchAdminUsers, updateAdminUser } from "../services/admin";
import { formatRoleLabel, isAdminRole, isSuperAdminRole } from "../utils/roles";

function formatDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

function getRoleSelectValue(role, isSuperAdmin) {
  return role === "admin" && isSuperAdmin ? "super_admin" : role;
}

function mapRoleSelectValue(value) {
  if (value === "super_admin") {
    return { role: "admin", is_super_admin: true };
  }
  if (value === "admin") {
    return { role: "admin", is_super_admin: false };
  }
  return { role: "user", is_super_admin: false };
}

export function AdminUsersPage() {
  const pageSize = 50;
  const { user: currentUser } = useAuth();
  const canManageAdminRoles = isSuperAdminRole(currentUser);
  const [users, setUsers] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [editingUserId, setEditingUserId] = useState(null);
  const [editForm, setEditForm] = useState({
    username: "",
    email: "",
    role: "user",
    is_super_admin: false,
    is_active: true,
    new_password: "",
  });

  async function loadUsers(search = keyword) {
    setIsLoading(true);
    try {
      const data = await fetchAdminUsers(search);
      setUsers(data);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadUsers("");
  }, []);

  const totalPages = Math.max(1, Math.ceil(users.length / pageSize));
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return users.slice(start, start + pageSize);
  }, [currentPage, users]);

  useEffect(() => {
    setCurrentPage(1);
  }, [users.length]);

  useEffect(() => {
    setSelectedUserIds([]);
  }, [currentPage, users.length]);

  const selectableCurrentPageUserIds = paginatedUsers
    .filter((user) => canManageAdminRoles || !isAdminRole(user.role))
    .map((user) => user.id);
  const isAllCurrentPageSelected =
    selectableCurrentPageUserIds.length > 0 && selectableCurrentPageUserIds.every((userId) => selectedUserIds.includes(userId));
  const roleOptions = useMemo(
    () => (canManageAdminRoles
      ? [
          { value: "user", label: "普通用户" },
          { value: "admin", label: "管理员" },
          { value: "super_admin", label: "Super 管理员" },
        ]
      : [{ value: "user", label: "普通用户" }]),
    [canManageAdminRoles],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="用户管理"
      />

      {message ? <div className="mb-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
      {error ? <div className="mb-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}
      {!canManageAdminRoles ? (
        <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-100">
          当前账号不是 super 管理员。你可以维护普通用户，但不能设置、修改或停用管理员账号。
        </div>
      ) : null}

      <section className="panel p-4">
        <div className="mb-4 grid gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <label className="grid gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">搜索</span>
            <input className="input-field" placeholder="按用户名、邮箱、角色搜索" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
          </label>
          <div className="flex items-end gap-3">
            <button className="ghost-button" type="button" onClick={() => loadUsers(keyword)}>搜索</button>
            <button className="ghost-button" type="button" onClick={() => { setKeyword(""); loadUsers(""); }}>清空</button>
          </div>
        </div>
        {isLoading ? (
          <div className="p-6 text-sm text-[color:var(--theme-text)]">用户列表加载中...</div>
        ) : users.length === 0 ? (
          <EmptyState title="还没有用户" />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
              <div>共 {users.length} 个用户 / 第 {currentPage} / {totalPages} 页</div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => setSelectedUserIds(isAllCurrentPageSelected ? [] : selectableCurrentPageUserIds)}
                  disabled={!selectableCurrentPageUserIds.length}
                >
                  {isAllCurrentPageSelected ? "取消全选" : "全选本页"}
                </button>
                <button
                  className="ghost-button"
                  type="button"
                  disabled={!selectedUserIds.length}
                  onClick={async () => {
                    try {
                      const result = await bulkSetAdminUsersActive(selectedUserIds, true);
                      setUsers((current) =>
                        current.map((item) => (result.updated_ids.includes(item.id) ? { ...item, is_active: true } : item)),
                      );
                      setSelectedUserIds([]);
                      setMessage(`已批量启用 ${result.updated_count} 个账号。`);
                      setError("");
                    } catch (submitError) {
                      setError(submitError.message);
                    }
                  }}
                >
                  批量启用
                </button>
                <button
                  className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                  type="button"
                  disabled={!selectedUserIds.length}
                  onClick={async () => {
                    try {
                      const result = await bulkSetAdminUsersActive(selectedUserIds, false);
                      setUsers((current) =>
                        current.map((item) => (result.updated_ids.includes(item.id) ? { ...item, is_active: false } : item)),
                      );
                      setSelectedUserIds([]);
                      setMessage(`已批量停用 ${result.updated_count} 个账号。`);
                      setError("");
                    } catch (submitError) {
                      setError(submitError.message);
                    }
                  }}
                >
                  批量停用
                </button>
              </div>
            </div>
            <div className="grid gap-3">
              {paginatedUsers.map((user) => {
                const isEditing = editingUserId === user.id;
                const canEditThisUser = canManageAdminRoles || !isAdminRole(user.role);
                const canSelectThisUser = canManageAdminRoles || !isAdminRole(user.role);
                const canDeleteThisUser = canEditThisUser && currentUser?.id !== user.id;
                return (
                  <div key={user.id} className="grid gap-3">
                    <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-4">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-4">
                          <label className="flex items-center justify-center">
                            <input
                              className="admin-selection-checkbox"
                              type="checkbox"
                              checked={selectedUserIds.includes(user.id)}
                              disabled={!canSelectThisUser}
                              onChange={(event) => {
                                setSelectedUserIds((current) =>
                                  event.target.checked ? [...current, user.id] : current.filter((id) => id !== user.id),
                                );
                              }}
                            />
                          </label>
                          <AvatarBadge avatarKey={user.avatar_key} username={user.username} size={44} className="rounded-2xl" />
                          <div className="min-w-0">
                            <div className="font-semibold text-[color:var(--theme-title)]">{user.username}</div>
                            <div className="mt-1 text-sm text-[color:var(--theme-text-muted)]">{user.email}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-[color:var(--theme-text)]">
                          <span>{formatRoleLabel(user.role, user.is_super_admin)}</span>
                          <span>{user.is_active ? "启用" : "停用"}</span>
                          <span>{formatDateTime(user.created_at)}</span>
                          <button
                            className="ghost-button whitespace-nowrap"
                            type="button"
                            disabled={!canEditThisUser}
                            onClick={() => {
                              if (!canEditThisUser) {
                                return;
                              }
                              setEditingUserId(user.id);
                              setEditForm({
                                username: user.username,
                                email: user.email,
                                role: user.role,
                                is_super_admin: Boolean(user.is_super_admin),
                                is_active: user.is_active,
                                new_password: "",
                              });
                            }}
                          >
                            编辑账号
                          </button>
                          <button
                            className="ghost-button whitespace-nowrap border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                            type="button"
                            disabled={!canDeleteThisUser}
                            onClick={async () => {
                              if (!canDeleteThisUser) {
                                return;
                              }
                              const confirmed = window.confirm(`确定要删除用户“${user.username}”吗？此操作不可撤销。`);
                              if (!confirmed) {
                                return;
                              }
                              try {
                                const result = await deleteAdminUser(user.id);
                                setUsers((current) => current.filter((item) => item.id !== user.id));
                                setSelectedUserIds((current) => current.filter((id) => id !== user.id));
                                if (editingUserId === user.id) {
                                  setEditingUserId(null);
                                }
                                setMessage(result.message || "用户已删除。");
                                setError("");
                              } catch (submitError) {
                                setError(submitError.message);
                              }
                            }}
                          >
                            删除用户
                          </button>
                        </div>
                      </div>
                    </div>

                    {isEditing ? (
                      <section className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-4">
                        <div className="mb-4 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">编辑账号</div>
                        <form
                          className="grid gap-4 md:grid-cols-2"
                          onSubmit={async (event) => {
                            event.preventDefault();
                            setMessage("");
                            setError("");
                            try {
                              await updateAdminUser(user.id, editForm);
                              setMessage("账号已更新。");
                              setEditingUserId(null);
                              await loadUsers(keyword);
                            } catch (submitError) {
                              setError(submitError.message);
                            }
                          }}
                        >
                          <input className="input-field" placeholder="用户名" value={editForm.username} onChange={(event) => setEditForm((current) => ({ ...current, username: event.target.value }))} />
                          <input className="input-field" placeholder="邮箱" value={editForm.email} onChange={(event) => setEditForm((current) => ({ ...current, email: event.target.value }))} />
                          <input
                            className="input-field"
                            type="password"
                            placeholder="新密码（留空则不修改）"
                            value={editForm.new_password}
                            onChange={(event) => setEditForm((current) => ({ ...current, new_password: event.target.value }))}
                          />
                          <SelectField
                            options={roleOptions}
                            value={canManageAdminRoles ? getRoleSelectValue(editForm.role, editForm.is_super_admin) : "user"}
                            onChange={(value) => setEditForm((current) => ({ ...current, ...mapRoleSelectValue(value) }))}
                            disabled={!canManageAdminRoles}
                          />
                          <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
                            <input type="checkbox" checked={editForm.is_active} onChange={(event) => setEditForm((current) => ({ ...current, is_active: event.target.checked }))} />
                            账号启用
                          </label>
                          <div className="md:col-span-2 flex gap-3">
                            <button className="primary-button" type="submit">保存账号</button>
                            <button className="ghost-button" type="button" onClick={() => setEditingUserId(null)}>取消</button>
                          </div>
                        </form>
                      </section>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-4">
              <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

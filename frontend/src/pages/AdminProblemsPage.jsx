import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import {
  deleteAdminProblem,
  exportAdminProblems,
  fetchAdminProblemImportTemplate,
  fetchAdminProblems,
  importAdminProblems,
} from "../services/admin";

function downloadJsonFile(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AdminProblemsPage() {
  const [problems, setProblems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [importErrors, setImportErrors] = useState([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadProblems() {
      try {
        const data = await fetchAdminProblems();
        if (!cancelled) {
          setProblems(data);
          setLoadError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setLoadError(loadError.message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadProblems();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="题目管理"
        description="管理员可以在这里维护题目、题面和测试点数据。"
        actions={
          <div className="flex flex-wrap gap-3">
            <button
              className="ghost-button"
              onClick={async () => {
                try {
                  const payload = await fetchAdminProblemImportTemplate();
                  downloadJsonFile("oj-problems-import-template.json", payload);
                  setMessage("导入模板已下载。");
                  setImportErrors([]);
                } catch (submitError) {
                  setError(submitError.message);
                }
              }}
              type="button"
            >
              下载模板
            </button>
            <button
              className="ghost-button"
              onClick={async () => {
                try {
                  const payload = await exportAdminProblems();
                  downloadJsonFile("oj-problems-export.json", payload);
                  setMessage("题目与测试点已导出。");
                  setImportErrors([]);
                } catch (submitError) {
                  setError(submitError.message);
                }
              }}
              type="button"
            >
              导出全部
            </button>
            <label className="ghost-button cursor-pointer">
              导入 JSON
              <input
                className="hidden"
                type="file"
                accept="application/json"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) {
                    return;
                  }
                  try {
                    const rawText = await file.text();
                    const payload = JSON.parse(rawText);
                    const result = await importAdminProblems(payload);
                    const refreshed = await fetchAdminProblems();
                    setProblems(refreshed);
                    setMessage(`成功导入 ${result.created_items.length} 道题目。`);
                    setImportErrors([]);
                    setError("");
                  } catch (submitError) {
                    setError(submitError.message || "导入文件格式不正确。");
                    setImportErrors(submitError.details ?? []);
                  } finally {
                    event.target.value = "";
                  }
                }}
              />
            </label>
            <Link className="primary-button" to="/admin/problems/new">
              新建题目
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">题目管理数据加载中...</div>
      ) : loadError ? (
        <div className="grid gap-4">
          <EmptyState title="题目管理列表加载失败" description={loadError} />
          {importErrors.length ? (
            <div className="panel p-4">
              <div className="mb-3 text-sm font-semibold text-rose-700 dark:text-rose-200">导入错误详情</div>
              <div className="grid gap-2">
                {importErrors.map((item, index) => (
                  <div key={`${item.slug ?? "error"}-${index}`} className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">
                    第 {item.index} 项{item.slug ? `（${item.slug}）` : ""}{item.field ? ` / ${item.field}` : ""}：{item.message}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : problems.length === 0 ? (
        <EmptyState
          title="还没有题目"
          description="当前库中没有可管理的题目，先创建第一道题目。"
          action={
            <Link className="primary-button" to="/admin/problems/new">
              创建题目
            </Link>
          }
        />
      ) : (
        <div className="panel p-4">
          {message ? <div className="mb-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
          {error ? <div className="mb-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}
          {importErrors.length ? (
            <div className="mb-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">
              <div className="mb-2 font-semibold">导入错误详情</div>
              <div className="grid gap-2">
                {importErrors.map((item, index) => (
                  <div key={`${item.slug ?? "error-inline"}-${index}`}>
                    第 {item.index} 项{item.slug ? `（${item.slug}）` : ""}{item.field ? ` / ${item.field}` : ""}：{item.message}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mb-3 grid grid-cols-[0.8fr_1.4fr_0.9fr_0.8fr_0.8fr] gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">
            <span>ID</span>
            <span>标题</span>
            <span>Slug</span>
            <span>难度</span>
            <span className="text-right">操作</span>
          </div>

          <div className="grid gap-3">
            {problems.map((problem) => (
              <div
                key={problem.id}
                className="grid grid-cols-[0.8fr_1.4fr_0.9fr_0.8fr_0.8fr] items-center gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-4"
              >
                <div className="text-sm text-[color:var(--theme-text)]">#{problem.id}</div>
                <div className="text-sm font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                <div className="text-sm text-[color:var(--theme-text)]">/{problem.slug}</div>
                <div className="text-sm text-[color:var(--theme-text)]">{problem.difficulty}</div>
                <div className="flex justify-end gap-3">
                  <Link className="ghost-button" to={`/admin/problems/${problem.id}`}>
                    编辑
                  </Link>
                  <button
                    className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                    onClick={async () => {
                      const confirmed = window.confirm(`确认删除题目「${problem.title}」吗？相关测试点和提交会一起删除。`);
                      if (!confirmed) {
                        return;
                      }

                      try {
                        await deleteAdminProblem(problem.id);
                        setProblems((current) => current.filter((item) => item.id !== problem.id));
                        setMessage(`题目 #${problem.id} 已删除。`);
                      } catch (submitError) {
                        setError(submitError.message);
                      }
                    }}
                    type="button"
                  >
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

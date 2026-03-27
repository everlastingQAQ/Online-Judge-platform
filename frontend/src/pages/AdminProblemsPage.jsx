import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { SelectField } from "../components/ui/SelectField";
import {
  bulkDeleteAdminProblems,
  deleteAdminProblem,
  downloadAdminProblemImportTemplatePackage,
  downloadAdminProblemsPackage,
  fetchAdminProblemImportTemplate,
  fetchAdminProblems,
  importAdminProblems,
} from "../services/admin";
import { rejudgeProblemSubmissions } from "../services/judge";
import { triggerBlobDownload } from "../utils/download";
import { getProblemPackageWriteSupport, readProblemPackagesFromFileList, writeProblemPackagesToDirectory } from "../utils/problemPackages";

export function AdminProblemsPage() {
  const pageSize = 50;
  const { showFeedback } = useActionFeedback();
  const [problems, setProblems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [importErrors, setImportErrors] = useState([]);
  const [message, setMessage] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isWritingTemplate, setIsWritingTemplate] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProblemIds, setSelectedProblemIds] = useState([]);
  const importDirectoryRef = useRef(null);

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

  function renderImportError(item, index) {
    if (item && typeof item === "object" && Array.isArray(item.loc) && typeof item.msg === "string") {
      return `第 ${index + 1} 条校验错误 / ${item.loc.join(" / ")}：${item.msg}`;
    }
    return `第 ${item.index} 项${item.slug ? `（${item.slug}）` : ""}${item.field ? ` / ${item.field}` : ""}：${item.message}`;
  }

  const difficultyOptions = [
    { value: "", label: "全部难度" },
    { value: "easy", label: "easy" },
    { value: "medium", label: "medium" },
    { value: "hard", label: "hard" },
  ];
  const sourceOptions = useMemo(
    () => [
      { value: "", label: "全部来源" },
      ...[...new Set(problems.map((problem) => String(problem.source ?? "").trim()).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right, "zh-CN"))
        .map((source) => ({ value: source, label: source })),
    ],
    [problems],
  );
  const tagOptions = useMemo(
    () => [
      { value: "", label: "全部标签" },
      ...[...new Set(problems.flatMap((problem) => problem.tags ?? []))]
        .sort((left, right) => left.localeCompare(right, "zh-CN"))
        .map((tag) => ({ value: tag, label: tag })),
    ],
    [problems],
  );
  const filteredProblems = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return problems.filter((problem) => {
      if (difficultyFilter && problem.difficulty !== difficultyFilter) {
        return false;
      }
      if (sourceFilter && (problem.source ?? "") !== sourceFilter) {
        return false;
      }
      if (tagFilter && !(problem.tags ?? []).includes(tagFilter)) {
        return false;
      }
      if (!normalizedKeyword) {
        return true;
      }

      const haystacks = [
        problem.title,
        problem.slug,
        problem.domjudge_problem_id,
        problem.source,
        ...(problem.tags ?? []),
      ];
      return haystacks.some((item) => String(item ?? "").toLowerCase().includes(normalizedKeyword));
    });
  }, [difficultyFilter, keyword, problems, sourceFilter, tagFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredProblems.length / pageSize));
  const paginatedProblems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProblems.slice(start, start + pageSize);
  }, [currentPage, filteredProblems]);

  useEffect(() => {
    setCurrentPage(1);
  }, [keyword, difficultyFilter, sourceFilter, tagFilter]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    setSelectedProblemIds([]);
  }, [currentPage, keyword, difficultyFilter, sourceFilter, tagFilter]);

  const isAllCurrentPageSelected =
    paginatedProblems.length > 0 && paginatedProblems.every((problem) => selectedProblemIds.includes(problem.id));
  const packageWriteSupport = getProblemPackageWriteSupport();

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
                setIsWritingTemplate(true);
                try {
                  if (packageWriteSupport.supported) {
                    const payload = await fetchAdminProblemImportTemplate();
                    const outputName = await writeProblemPackagesToDirectory(payload.items, "oj-problem-package-template");
                    setMessage(`题包模板已写入目录：${outputName}`);
                    showFeedback("题包模板已写入所选目录。", { tone: "success" });
                  } else {
                    const { blob, filename } = await downloadAdminProblemImportTemplatePackage();
                    triggerBlobDownload(blob, filename);
                    setMessage(`题包模板已下载：${filename}`);
                    showFeedback("当前环境不支持直接写目录，已自动下载 zip 模板。", { tone: "success" });
                  }
                  setImportErrors([]);
                  setError("");
                } catch (submitError) {
                  setError(submitError.message);
                  showFeedback(submitError.message, { tone: "error", duration: 2200 });
                } finally {
                  setIsWritingTemplate(false);
                }
              }}
              type="button"
            >
              {isWritingTemplate ? (packageWriteSupport.supported ? "写入模板中..." : "下载模板中...") : (packageWriteSupport.supported ? "写入模板" : "下载模板")}
            </button>
            <button
              className="ghost-button"
              onClick={async () => {
                setIsExporting(true);
                try {
                  const { blob, filename } = await downloadAdminProblemsPackage();
                  triggerBlobDownload(blob, filename);
                  setMessage(`题目目录题包已下载：${filename}`);
                  showFeedback("目录题包已下载为 zip 文件。", { tone: "success" });
                  setImportErrors([]);
                  setError("");
                } catch (submitError) {
                  setError(submitError.message);
                  showFeedback(submitError.message, { tone: "error", duration: 2200 });
                } finally {
                  setIsExporting(false);
                }
              }}
              type="button"
            >
              {isExporting ? "导出中..." : "导出题包"}
            </button>
            <button
              className="ghost-button"
              type="button"
              onClick={() => importDirectoryRef.current?.click()}
            >
              {isImporting ? "导入中..." : "导入题包"}
            </button>
            <input
              ref={importDirectoryRef}
              className="hidden"
              type="file"
              multiple
              webkitdirectory=""
              directory=""
              onChange={async (event) => {
                const files = event.target.files;
                if (!files?.length) {
                  return;
                }
                setIsImporting(true);
                try {
                  const payload = await readProblemPackagesFromFileList(files);
                  const result = await importAdminProblems(payload);
                  const refreshed = await fetchAdminProblems();
                  setProblems(refreshed);
                  setMessage(`成功导入 ${result.created_items.length} 道题目。`);
                  setImportErrors([]);
                  setError("");
                  showFeedback(`成功导入 ${result.created_items.length} 道题目。`, { tone: "success" });
                } catch (submitError) {
                  setError(submitError.message || "导入目录题包失败。");
                  setImportErrors(submitError.details ?? []);
                  showFeedback(submitError.message || "导入目录题包失败。", { tone: "error", duration: 2200 });
                } finally {
                  event.target.value = "";
                  setIsImporting(false);
                }
              }}
            />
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
                    {renderImportError(item, index)}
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
          {!packageWriteSupport.supported ? (
            <div className="mb-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-100">
              {packageWriteSupport.message}
            </div>
          ) : null}
          {importErrors.length ? (
            <div className="mb-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">
              <div className="mb-2 font-semibold">导入错误详情</div>
              <div className="grid gap-2">
                {importErrors.map((item, index) => (
                  <div key={`${item.slug ?? "error-inline"}-${index}`}>
                    {renderImportError(item, index)}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mb-4 grid gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-4 lg:grid-cols-[minmax(0,1.5fr)_220px_220px_220px_auto]">
            <label className="grid gap-2 lg:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">搜索</span>
              <input
                className="input-field"
                placeholder="按标题、slug、公开题号、来源、标签搜索"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">难度</span>
              <SelectField options={difficultyOptions} value={difficultyFilter} onChange={setDifficultyFilter} />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">来源</span>
              <SelectField options={sourceOptions} value={sourceFilter} onChange={setSourceFilter} />
            </label>
            <label className="grid gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">标签</span>
              <SelectField options={tagOptions} value={tagFilter} onChange={setTagFilter} />
            </label>
            <div className="flex flex-wrap items-end justify-between gap-3 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
                  当前筛出 {filteredProblems.length} 题 / 总计 {problems.length} 题 / 第 {currentPage} / {totalPages} 页
                </div>
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => {
                    setKeyword("");
                    setDifficultyFilter("");
                    setSourceFilter("");
                    setTagFilter("");
                  }}
                >
                  清空筛选
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() =>
                    setSelectedProblemIds(isAllCurrentPageSelected ? [] : paginatedProblems.map((problem) => problem.id))
                  }
                  disabled={!paginatedProblems.length}
                >
                  {isAllCurrentPageSelected ? "取消全选" : "全选本页"}
                </button>
                <button
                  className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                  type="button"
                  disabled={!selectedProblemIds.length}
                  onClick={async () => {
                    const confirmed = window.confirm(`确认删除已选中的 ${selectedProblemIds.length} 道题目吗？相关测试点和提交会一起删除。`);
                    if (!confirmed) {
                      return;
                    }
                    try {
                      const result = await bulkDeleteAdminProblems(selectedProblemIds);
                      setProblems((current) => current.filter((item) => !result.deleted_ids.includes(item.id)));
                      setSelectedProblemIds([]);
                      setMessage(`已批量删除 ${result.deleted_count} 道题目。`);
                      setError("");
                    } catch (submitError) {
                      setError(submitError.message);
                    }
                  }}
                >
                  批量删除
                </button>
              </div>
            </div>
          </div>

          <div className="mb-2 grid grid-cols-[56px_0.7fr_1.6fr_1fr_0.9fr_0.8fr_1.55fr] gap-4 px-5 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">
            <span>选择</span>
            <span>ID</span>
            <span>标题</span>
            <span>来源</span>
            <span>Slug</span>
            <span>难度</span>
            <span className="text-right">操作</span>
          </div>

          <div className="grid gap-2.5">
            {filteredProblems.length === 0 ? (
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-8 text-sm text-[color:var(--theme-text)]">
                当前筛选条件下没有匹配题目。
              </div>
            ) : paginatedProblems.map((problem) => (
              <div
                key={problem.id}
                className="grid grid-cols-[56px_0.7fr_1.6fr_1fr_0.9fr_0.8fr_1.55fr] items-center gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-3"
              >
                <label className="flex items-center justify-center">
                  <input
                    className="admin-selection-checkbox"
                    type="checkbox"
                    checked={selectedProblemIds.includes(problem.id)}
                    onChange={(event) => {
                      setSelectedProblemIds((current) =>
                        event.target.checked ? [...current, problem.id] : current.filter((id) => id !== problem.id),
                      );
                    }}
                  />
                </label>
                <div className="text-sm text-[color:var(--theme-text)]">#{problem.id}</div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                  {problem.tags?.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {problem.tags.slice(0, 4).map((tag) => (
                        <span key={tag} className="rounded-full border border-[color:var(--theme-panel-border)] px-2 py-0.5 text-[11px] text-[color:var(--theme-text-muted)]">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="text-sm text-[color:var(--theme-text)]">{problem.source || "未填写"}</div>
                <div className="text-sm text-[color:var(--theme-text)]">/{problem.slug}</div>
                <div className="text-sm text-[color:var(--theme-text)]">{problem.difficulty}</div>
                <div className="flex flex-nowrap items-center justify-end gap-2">
                  <button
                    className="ghost-button whitespace-nowrap"
                    onClick={async () => {
                      const confirmed = window.confirm(`确认重判题目「${problem.title}」的全部已完成提交吗？`);
                      if (!confirmed) {
                        return;
                      }
                      try {
                        const result = await rejudgeProblemSubmissions(problem.id);
                        setMessage(`题目 #${problem.id} 已加入重判：匹配 ${result.matched_count} 条，入队 ${result.queued_count} 条。`);
                        setError("");
                      } catch (submitError) {
                        setError(submitError.message);
                      }
                    }}
                    type="button"
                  >
                    重判
                  </button>
                  <Link className="ghost-button whitespace-nowrap" to={`/admin/problems/${problem.id}`}>
                    编辑
                  </Link>
                  <button
                    className="ghost-button whitespace-nowrap border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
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

          {filteredProblems.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-4">
              <div className="mb-4 text-sm text-[color:var(--theme-text)]">
                当前显示 {(currentPage - 1) * pageSize + 1} - {Math.min(currentPage * pageSize, filteredProblems.length)} / {filteredProblems.length}
              </div>
              <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

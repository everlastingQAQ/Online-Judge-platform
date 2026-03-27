import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import renderMathInElement from "katex/contrib/auto-render";
import "katex/dist/katex.min.css";

import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import {
  createAdminProblem,
  createAdminTestCase,
  deleteAdminTestCase,
  downloadAdminProblemPackage,
  fetchAdminProblemDetail,
  replaceAdminTestCases,
  updateAdminProblem,
  updateAdminTestCase,
} from "../services/admin";
import { triggerBlobDownload } from "../utils/download";
import { readTestCasesFromFileList, writeProblemPackagesToDirectory } from "../utils/problemPackages";
import { buildProblemPath, getProblemPublicId } from "../utils/problemUrls";

const emptyProblemForm = {
  title: "",
  slug: "",
  domjudge_problem_id: "",
  source: "",
  tags: "",
  description: "",
  input_description: "",
  output_description: "",
  sample_input: "",
  sample_output: "",
  difficulty: "easy",
  time_limit_ms: 1000,
  memory_limit_mb: 128,
};

const emptyTestCaseForm = {
  input_data: "",
  expected_output: "",
  is_sample: false,
};

function parseTags(value) {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function validateProblemForm(form) {
  if (!form.title.trim()) {
    return "题目标题不能为空。";
  }

  if (!form.slug.trim()) {
    return "Slug 不能为空。";
  }

  if (!/^[a-z0-9-]+$/i.test(form.slug.trim())) {
    return "Slug 仅支持字母、数字和连字符。";
  }

  if (!form.description.trim() || !form.input_description.trim() || !form.output_description.trim()) {
    return "题面、输入描述和输出描述都不能为空。";
  }

  if (!form.sample_input.trim() || !form.sample_output.trim()) {
    return "样例输入和样例输出不能为空。";
  }

  if (Number(form.time_limit_ms) <= 0 || Number(form.memory_limit_mb) <= 0) {
    return "时间限制和内存限制必须大于 0。";
  }

  return "";
}

function validateTestCaseForm(form) {
  return "";
}

function decodeHtmlEntities(value) {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return String(value ?? "");
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<!doctype html><body>${value}`, "text/html");
  return doc.body.textContent ?? "";
}

function htmlToEditableText(value) {
  const source = String(value ?? "");
  if (!looksLikeHtml(source)) {
    return source;
  }

  const normalized = source
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<p[^>]*>/gi, "")
    .replace(/<\/p>/gi, "")
    .replace(/<hr\s*\/?>/gi, "\n\n---\n\n")
    .replace(/<h([1-6])[^>]*>/gi, "\n\n")
    .replace(/<\/h[1-6]>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<\/li>/gi, "")
    .replace(/<(ul|ol)[^>]*>/gi, "\n")
    .replace(/<\/(ul|ol)>/gi, "\n")
    .replace(/<div[^>]*>/gi, "\n")
    .replace(/<\/div>/gi, "")
    .replace(/<[^>]+>/g, "");

  return decodeHtmlEntities(normalized)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function mapProblemToForm(problem) {
  return {
    title: problem.title,
    slug: problem.slug,
    domjudge_problem_id: problem.domjudge_problem_id ?? "",
    source: problem.source ?? "",
    tags: (problem.tags ?? []).join(", "),
    description: htmlToEditableText(problem.description),
    input_description: htmlToEditableText(problem.input_description),
    output_description: htmlToEditableText(problem.output_description),
    sample_input: problem.sample_input,
    sample_output: problem.sample_output,
    difficulty: problem.difficulty,
    time_limit_ms: problem.time_limit_ms,
    memory_limit_mb: problem.memory_limit_mb,
  };
}

function looksLikeHtml(value) {
  return /<[a-zA-Z/][^>]*>/.test(String(value ?? ""));
}

function ProblemPreviewBlock({ content, placeholder }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    renderMathInElement(containerRef.current, {
      throwOnError: false,
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
      ],
      ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
    });
  }, [content]);

  const normalized = content?.trim() ? content : placeholder;
  if (looksLikeHtml(normalized)) {
    return <div ref={containerRef} className="problem-statement-content" dangerouslySetInnerHTML={{ __html: normalized }} />;
  }

  return <div ref={containerRef} className="problem-statement-content whitespace-pre-wrap">{normalized}</div>;
}

export function AdminProblemEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showFeedback } = useActionFeedback();
  const isCreateMode = id === "new" || !id;
  const [problemId, setProblemId] = useState(isCreateMode ? null : Number(id));
  const [form, setForm] = useState(emptyProblemForm);
  const [testCases, setTestCases] = useState([]);
  const [newTestCase, setNewTestCase] = useState(emptyTestCaseForm);
  const [isLoading, setIsLoading] = useState(!isCreateMode);
  const [saveMessage, setSaveMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isAddingTestCase, setIsAddingTestCase] = useState(false);
  const [isImportingTestCaseDirectory, setIsImportingTestCaseDirectory] = useState(false);
  const [isExportingPackage, setIsExportingPackage] = useState(false);
  const importTestCaseDirectoryRef = useRef(null);
  const parsedTags = parseTags(form.tags);

  useEffect(() => {
    if (isCreateMode) {
      return;
    }

    let cancelled = false;

    async function loadProblem() {
      try {
        const data = await fetchAdminProblemDetail(id);
        if (!cancelled) {
          setProblemId(data.id);
          setForm(mapProblemToForm(data));
          setTestCases(data.test_cases ?? []);
          setError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadProblem();
    return () => {
      cancelled = true;
    };
  }, [id, isCreateMode]);

  async function handleProblemSubmit(event) {
    event.preventDefault();
    setError("");
    setSaveMessage("");

    const validationMessage = validateProblemForm(form);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setIsSaving(true);

    try {
      const payload = {
        ...form,
        domjudge_problem_id: form.domjudge_problem_id.trim() || null,
        source: form.source.trim() || null,
        tags: form.tags
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        time_limit_ms: Number(form.time_limit_ms),
        memory_limit_mb: Number(form.memory_limit_mb),
      };

      if (problemId) {
        const updated = await updateAdminProblem(problemId, payload);
        setForm(mapProblemToForm(updated));
        setTestCases(updated.test_cases ?? []);
        setSaveMessage("题目已更新。");
      } else {
        const created = await createAdminProblem(payload);
        setProblemId(created.id);
        setForm(mapProblemToForm(created));
        setTestCases(created.test_cases ?? []);
        setSaveMessage("题目已创建，可以继续维护测试点。");
        navigate(`/admin/problems/${created.id}`, { replace: true });
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCreateTestCase() {
    if (!problemId) {
      return;
    }

    setError("");
    const validationMessage = validateTestCaseForm(newTestCase);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    setIsAddingTestCase(true);

    try {
      const created = await createAdminTestCase(problemId, newTestCase);
      const nextTestCases = [...testCases, created];
      setTestCases(nextTestCases);
      setNewTestCase(emptyTestCaseForm);
      setSaveMessage("测试点已创建。");
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsAddingTestCase(false);
    }
  }

  async function handleUpdateTestCase(testCase) {
    setError("");

    const validationMessage = validateTestCaseForm(testCase);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    try {
      const updated = await updateAdminTestCase(testCase.id, {
        input_data: testCase.input_data,
        expected_output: testCase.expected_output,
        is_sample: testCase.is_sample,
      });
      const nextTestCases = testCases.map((item) => (item.id === updated.id ? updated : item));
      setTestCases(nextTestCases);
      setSaveMessage(`测试点 #${updated.id} 已更新。`);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function handleDeleteTestCase(testCaseId) {
    setError("");
    const confirmed = window.confirm(`确认删除测试点 #${testCaseId} 吗？`);
    if (!confirmed) {
      return;
    }

    try {
      await deleteAdminTestCase(testCaseId);
      const nextTestCases = testCases.filter((item) => item.id !== testCaseId);
      setTestCases(nextTestCases);
      setSaveMessage(`测试点 #${testCaseId} 已删除。`);
    } catch (submitError) {
      setError(submitError.message);
    }
  }

  async function handleImportTestCaseDirectory(event) {
    if (!problemId) {
      return;
    }
    const files = event.target.files;
    if (!files?.length) {
      return;
    }

    setError("");
    setSaveMessage("");
    setIsImportingTestCaseDirectory(true);

    try {
      const parsed = await readTestCasesFromFileList(files, {
        sampleInput: form.sample_input,
        sampleOutput: form.sample_output,
      });
      const replaced = await replaceAdminTestCases(problemId, {
        items: parsed,
      });
      setTestCases(replaced);
      setSaveMessage(`已从目录导入并替换 ${replaced.length} 个测试点。`);
      showFeedback(`已导入 ${replaced.length} 个测试点。`, { tone: "success" });
    } catch (submitError) {
      setError(submitError.message);
      showFeedback(submitError.message, { tone: "error", duration: 2200 });
    } finally {
      event.target.value = "";
      setIsImportingTestCaseDirectory(false);
    }
  }

  function handleRemoveTag(tagToRemove) {
    const nextTags = parsedTags.filter((tag) => tag !== tagToRemove);
    setForm((current) => ({ ...current, tags: nextTags.join(", ") }));
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">题目编辑数据加载中...</div>;
  }

  if (error && !problemId && !isCreateMode) {
    return <EmptyState title="题目详情加载失败" description={error} action={<Link className="ghost-button" to="/admin/problems">返回题目管理</Link>} />;
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Admin"
          title={problemId ? `编辑题目 #${problemId}` : "创建题目"}
          description="先补最小管理员维护闭环：题面、限制、DOMjudge 映射和测试点都在这里管理。"
          actions={
            <div className="flex flex-wrap gap-3">
              <Link className="ghost-button" to="/admin/problems/batch">
                批量处理题目
              </Link>
              {problemId ? (
                <button
                  className="ghost-button"
                  onClick={async () => {
                    setIsExportingPackage(true);
                    try {
                      const { blob, filename } = await downloadAdminProblemPackage(problemId);
                      triggerBlobDownload(blob, filename);
                      setSaveMessage(`题目 #${problemId} 已下载：${filename}`);
                      showFeedback("单题题包已下载为 zip 文件。", { tone: "success" });
                      setError("");
                    } catch (submitError) {
                      setError(submitError.message);
                      showFeedback(submitError.message, { tone: "error", duration: 2200 });
                    } finally {
                      setIsExportingPackage(false);
                    }
                  }}
                  type="button"
                >
                  {isExportingPackage ? "导出中..." : "导出题包"}
                </button>
              ) : null}
              <Link className="ghost-button" to="/admin/problems">
                返回列表
              </Link>
            </div>
          }
        />

        <form className="grid gap-5" onSubmit={handleProblemSubmit}>
          <div className="grid gap-5 md:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">题目标题</span>
              <input className="input-field" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">Slug</span>
              <input className="input-field" value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">DOMjudge Problem ID</span>
              <input
                className="input-field"
                placeholder="可选，留空时回退为 slug"
                value={form.domjudge_problem_id}
                onChange={(event) => setForm((current) => ({ ...current, domjudge_problem_id: event.target.value }))}
              />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">来源</span>
              <input
                className="input-field"
                placeholder="例如：蓝桥杯、AcWing、洛谷、校内专题"
                value={form.source}
                onChange={(event) => setForm((current) => ({ ...current, source: event.target.value }))}
              />
            </label>

            <label className="grid gap-2 md:col-span-2">
              <span className="text-sm text-[color:var(--theme-text)]">标签</span>
              <input
                className="input-field"
                placeholder="例如：math, implementation, dp"
                value={form.tags}
                onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
              />
              {parsedTags.length ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {parsedTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-2 rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-3 py-1 text-sm text-[color:var(--theme-title)]"
                    >
                      <span>#{tag}</span>
                      <button
                        className="rounded-full border border-[color:var(--theme-panel-border)] px-1.5 py-0 text-xs leading-none text-[color:var(--theme-text-muted)] transition hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]"
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        aria-label={`删除标签 ${tag}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">难度</span>
              <select className="input-field" value={form.difficulty} onChange={(event) => setForm((current) => ({ ...current, difficulty: event.target.value }))}>
                <option value="easy">easy</option>
                <option value="medium">medium</option>
                <option value="hard">hard</option>
              </select>
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">时间限制（ms）</span>
              <input
                className="input-field"
                type="number"
                value={form.time_limit_ms}
                onChange={(event) => setForm((current) => ({ ...current, time_limit_ms: event.target.value }))}
              />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">内存限制（MB）</span>
              <input
                className="input-field"
                type="number"
                value={form.memory_limit_mb}
                onChange={(event) => setForm((current) => ({ ...current, memory_limit_mb: event.target.value }))}
              />
            </label>
          </div>

          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">题目描述</span>
            <textarea className="input-field min-h-44 resize-y" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          </label>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">输入描述</span>
              <textarea className="input-field min-h-36 resize-y" value={form.input_description} onChange={(event) => setForm((current) => ({ ...current, input_description: event.target.value }))} />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">输出描述</span>
              <textarea className="input-field min-h-36 resize-y" value={form.output_description} onChange={(event) => setForm((current) => ({ ...current, output_description: event.target.value }))} />
            </label>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">样例输入</span>
              <textarea className="input-field min-h-28 resize-y font-mono text-xs" value={form.sample_input} onChange={(event) => setForm((current) => ({ ...current, sample_input: event.target.value }))} />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">样例输出</span>
              <textarea className="input-field min-h-28 resize-y font-mono text-xs" value={form.sample_output} onChange={(event) => setForm((current) => ({ ...current, sample_output: event.target.value }))} />
            </label>
          </div>

          {error ? <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{error}</div> : null}
          {saveMessage ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{saveMessage}</div> : null}

          <div className="flex flex-wrap gap-3">
            <button className="primary-button" disabled={isSaving} type="submit">
              {isSaving ? "保存中..." : problemId ? "保存题目" : "创建题目"}
            </button>
            {problemId ? (
              <Link className="ghost-button" to={buildProblemPath({ id: problemId, domjudge_problem_id: form.domjudge_problem_id, slug: form.slug })}>
                预览题目页
              </Link>
            ) : null}
          </div>
        </form>

        <div className="mt-6 rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] p-6">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Preview</div>
          <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">{form.title.trim() || "未命名题目"}</h2>
          <div className="mt-3 flex flex-wrap gap-3 text-sm text-[color:var(--theme-text)]">
            <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">/problem/{getProblemPublicId(form) || "public-id"}</span>
            <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">{form.difficulty}</span>
            {parsedTags
              .slice(0, 4)
              .map((tag) => (
                <span key={tag} className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">
                  #{tag}
                </span>
              ))}
            {form.source.trim() ? <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">来源：{form.source.trim()}</span> : null}
            <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">{form.time_limit_ms} ms</span>
            <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">{form.memory_limit_mb} MB</span>
            <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1">{testCases.length} 个测试点</span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-4">
              <div className="mb-2 text-xs uppercase tracking-[0.22em] text-[color:var(--theme-muted)]">题面预览</div>
              <ProblemPreviewBlock content={form.description} placeholder="题目描述将在这里预览。" />
            </div>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-4">
              <div className="mb-2 text-xs uppercase tracking-[0.22em] text-[color:var(--theme-muted)]">输入输出预览</div>
              <div className="mb-4 grid gap-4">
                <div>
                  <div className="mb-2 text-xs uppercase tracking-[0.18em] text-[color:var(--theme-muted)]">输入描述</div>
                  <ProblemPreviewBlock content={form.input_description} placeholder="输入描述将在这里预览。" />
                </div>
                <div>
                  <div className="mb-2 text-xs uppercase tracking-[0.18em] text-[color:var(--theme-muted)]">输出描述</div>
                  <ProblemPreviewBlock content={form.output_description} placeholder="输出描述将在这里预览。" />
                </div>
              </div>
              <div className="grid gap-3 text-sm text-[color:var(--theme-text)]">
                <div>
                  <div className="mb-1 text-[color:var(--theme-muted)]">输入</div>
                  <pre className="overflow-x-auto rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] p-3 text-xs text-[color:var(--theme-title)]">{form.sample_input || "(empty)"}</pre>
                </div>
                <div>
                  <div className="mb-1 text-[color:var(--theme-muted)]">输出</div>
                  <pre className="overflow-x-auto rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] p-3 text-xs text-[color:var(--theme-title)]">{form.sample_output || "(empty)"}</pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <aside className="panel p-8">
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Test Cases</div>
          <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">测试点管理</h2>
          <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
            题目创建后即可在这里维护测试点。为了先跑通闭环，这里采用最直接的表单管理方式。
          </p>
        </div>

        {!problemId ? (
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-text)]">请先保存题目，再添加测试点。</div>
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                总测试点：{testCases.length}
              </div>
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                样例点：{testCases.filter((item) => item.is_sample).length}
              </div>
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                隐藏点：{testCases.filter((item) => !item.is_sample).length}
              </div>
            </div>

            <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5">
              <div className="mb-4 text-sm font-semibold text-[color:var(--theme-title)]">新增测试点</div>
              <div className="grid gap-4">
                <label className="grid gap-2">
                  <span className="text-sm text-[color:var(--theme-text)]">输入</span>
                  <textarea
                    className="input-field min-h-24 resize-y font-mono text-xs"
                    value={newTestCase.input_data}
                    onChange={(event) => setNewTestCase((current) => ({ ...current, input_data: event.target.value }))}
                  />
                </label>

                <label className="grid gap-2">
                  <span className="text-sm text-[color:var(--theme-text)]">期望输出</span>
                  <textarea
                    className="input-field min-h-24 resize-y font-mono text-xs"
                    value={newTestCase.expected_output}
                    onChange={(event) => setNewTestCase((current) => ({ ...current, expected_output: event.target.value }))}
                  />
                </label>

                <label className="flex items-center gap-3 text-sm text-[color:var(--theme-text)]">
                  <input
                    checked={newTestCase.is_sample}
                    onChange={(event) => setNewTestCase((current) => ({ ...current, is_sample: event.target.checked }))}
                    type="checkbox"
                  />
                  作为样例点
                </label>

                <button className="primary-button" disabled={isAddingTestCase} onClick={handleCreateTestCase} type="button">
                  {isAddingTestCase ? "添加中..." : "添加测试点"}
                </button>
              </div>
            </div>

            <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[color:var(--theme-title)]">导入 testcase 目录</div>
                  <div className="mt-1 text-xs text-[color:var(--theme-muted)]">直接选择 `testcase` 目录，按 `.in / .out` 文件名成对替换当前测试点。样例点会按当前题目的样例输入输出自动标记。</div>
                </div>
                <input
                  ref={importTestCaseDirectoryRef}
                  className="hidden"
                  type="file"
                  multiple
                  webkitdirectory=""
                  directory=""
                  onChange={handleImportTestCaseDirectory}
                />
              </div>
              <div className="grid gap-3">
                <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                  当前将按文件名排序导入，例如 `1.in / 1.out`、`2.in / 2.out`。导入后会直接替换现有全部测试点。
                </div>
                <div className="flex gap-3">
                  <button
                    className="primary-button"
                    type="button"
                    disabled={isImportingTestCaseDirectory}
                    onClick={() => importTestCaseDirectoryRef.current?.click()}
                  >
                    {isImportingTestCaseDirectory ? "导入中..." : "选择 testcase 目录"}
                  </button>
                </div>
              </div>
            </div>

            {testCases.length === 0 ? (
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-text)]">当前还没有测试点。</div>
            ) : (
              testCases.map((testCase) => (
                <div key={testCase.id} className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="text-sm font-semibold text-[color:var(--theme-title)]">测试点 #{testCase.id}</div>
                    <div className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1 text-xs text-[color:var(--theme-text)]">
                      {testCase.is_sample ? "sample" : "hidden"}
                    </div>
                  </div>

                  <div className="grid gap-4">
                    <label className="grid gap-2">
                      <span className="text-sm text-[color:var(--theme-text)]">输入</span>
                      <textarea
                        className="input-field min-h-24 resize-y font-mono text-xs"
                        value={testCase.input_data}
                        onChange={(event) =>
                          setTestCases((current) =>
                            current.map((item) => (item.id === testCase.id ? { ...item, input_data: event.target.value } : item)),
                          )
                        }
                      />
                    </label>

                    <label className="grid gap-2">
                      <span className="text-sm text-[color:var(--theme-text)]">期望输出</span>
                      <textarea
                        className="input-field min-h-24 resize-y font-mono text-xs"
                        value={testCase.expected_output}
                        onChange={(event) =>
                          setTestCases((current) =>
                            current.map((item) => (item.id === testCase.id ? { ...item, expected_output: event.target.value } : item)),
                          )
                        }
                      />
                    </label>

                    <label className="flex items-center gap-3 text-sm text-[color:var(--theme-text)]">
                      <input
                        checked={testCase.is_sample}
                        onChange={(event) =>
                          setTestCases((current) =>
                            current.map((item) => (item.id === testCase.id ? { ...item, is_sample: event.target.checked } : item)),
                          )
                        }
                        type="checkbox"
                      />
                      作为样例点
                    </label>

                    <div className="flex flex-wrap gap-3">
                      <button className="ghost-button" onClick={() => handleUpdateTestCase(testCase)} type="button">
                        保存测试点
                      </button>
                      <button className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200" onClick={() => handleDeleteTestCase(testCase.id)} type="button">
                        删除
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

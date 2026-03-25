import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import renderMathInElement from "katex/contrib/auto-render";
import "katex/dist/katex.min.css";

import { EmptyState } from "../components/ui/EmptyState";
import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { PageHeader } from "../components/ui/PageHeader";
import { SelectField } from "../components/ui/SelectField";
import { fetchContestDetail } from "../services/contests";
import { fetchProblemDetail } from "../services/problems";
import { createSubmission } from "../services/submissions";
import { getAccessToken } from "../services/authStorage";
import { formatLanguage } from "../utils/format";
import { buildProblemPath } from "../utils/problemUrls";
import { buildContestProblemPath, getContestProblemLabel } from "../utils/contestProblems";

const ProblemCodeEditor = lazy(() => import("../components/problem/ProblemCodeEditor").then((module) => ({ default: module.ProblemCodeEditor })));
const submitLanguageOptions = [
  { value: "c11", label: "C11 (GCC 13)" },
  { value: "cpp20", label: "C++20 (GCC 13)" },
  { value: "csharp", label: "C# (.NET 8)" },
  { value: "go", label: "Go 1.22" },
  { value: "java17", label: "Java 17 (OpenJDK 17)" },
  { value: "javascript", label: "JavaScript (Node 20)" },
  { value: "kotlin", label: "Kotlin 2.1" },
  { value: "php", label: "PHP 8.3" },
  { value: "python311", label: "Python 3.11" },
  { value: "rust", label: "Rust 1.77" },
];

function looksLikeHtml(value) {
  return /<[a-zA-Z/][^>]*>/.test(String(value ?? ""));
}

function ProblemStatementBlock({ content }) {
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

  if (looksLikeHtml(content)) {
    return <div ref={containerRef} className="problem-statement-content" dangerouslySetInnerHTML={{ __html: content }} />;
  }

  return <div ref={containerRef} className="problem-statement-content whitespace-pre-wrap">{content}</div>;
}

function getDraftStorageKey(problemId, language) {
  return `oj-problem-draft:${problemId}:${language}`;
}

function formatDraftTime(value) {
  try {
    return new Date(value).toLocaleTimeString("zh-CN", { hour12: false });
  } catch (_) {
    return "";
  }
}

function fallbackCopyText(value) {
  if (typeof document === "undefined") {
    return false;
  }

  const textarea = document.createElement("textarea");
  textarea.value = value ?? "";
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);

  try {
    return document.execCommand("copy");
  } catch (_) {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

export function ProblemDetailPage() {
  const { problemKey, contestId: contestRouteId, problemLabel } = useParams();
  const navigate = useNavigate();
  const { showFeedback } = useActionFeedback();
  const [searchParams] = useSearchParams();
  const contestId = contestRouteId ?? searchParams.get("contestId");
  const [problem, setProblem] = useState(null);
  const [language, setLanguage] = useState("cpp20");
  const [sourceCode, setSourceCode] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedSample, setCopiedSample] = useState("");
  const [editorStatus, setEditorStatus] = useState("");
  const [editorVisible, setEditorVisible] = useState(true);
  const [autoHeight, setAutoHeight] = useState(true);
  const [draftSavedAt, setDraftSavedAt] = useState("");
  const [contestProblems, setContestProblems] = useState([]);
  const fileInputRef = useRef(null);
  const draftLoadedRef = useRef(false);
  const autosaveTimerRef = useRef(null);
  const statusTimerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function loadProblem() {
      try {
        let nextProblemKey = problemKey;
        if (!nextProblemKey && contestRouteId && problemLabel) {
          const contestDetail = await fetchContestDetail(contestRouteId);
          setContestProblems(contestDetail.problems ?? []);
          const matchedProblem = (contestDetail.problems ?? []).find(
            (_, index) => getContestProblemLabel(index).toUpperCase() === String(problemLabel).toUpperCase(),
          );
          if (!matchedProblem) {
            throw new Error(`比赛题目 ${problemLabel} 不存在`);
          }
          nextProblemKey = matchedProblem.public_id || matchedProblem.domjudge_problem_id || matchedProblem.slug || String(matchedProblem.id);
        }

        if (!nextProblemKey) {
          throw new Error("题目地址无效");
        }

        const data = await fetchProblemDetail(nextProblemKey);
        if (!cancelled) {
          setProblem(data);
          if (!contestRouteId) {
            setContestProblems([]);
          }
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
  }, [contestRouteId, problemKey, problemLabel]);

  useEffect(() => {
    const draftProblemKey = String(problem?.id ?? problemKey ?? "");
    if (!draftProblemKey || typeof window === "undefined") {
      return;
    }

    draftLoadedRef.current = false;

    try {
      const rawDraft = window.localStorage.getItem(getDraftStorageKey(draftProblemKey, language));
      if (!rawDraft) {
        setSourceCode("");
        setDraftSavedAt("");
        return;
      }

      const parsedDraft = JSON.parse(rawDraft);
      const nextSource = typeof parsedDraft?.source === "string" ? parsedDraft.source : "";
      const nextUpdatedAt = typeof parsedDraft?.updated_at === "string" ? parsedDraft.updated_at : "";
      setSourceCode(nextSource);
      setDraftSavedAt(nextUpdatedAt ? formatDraftTime(nextUpdatedAt) : "");
      if (nextSource) {
        setEditorStatus("已恢复本地草稿。");
      }
    } catch (_) {
      setSourceCode("");
      setDraftSavedAt("");
    } finally {
      draftLoadedRef.current = true;
    }
  }, [language, problem?.id, problemKey]);

  useEffect(() => () => {
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    if (statusTimerRef.current) {
      window.clearTimeout(statusTimerRef.current);
    }
  }, []);

  useEffect(() => {
    const draftProblemKey = String(problem?.id ?? problemKey ?? "");
    if (!draftProblemKey || typeof window === "undefined" || !draftLoadedRef.current) {
      return;
    }

    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      const updatedAt = new Date().toISOString();
      window.localStorage.setItem(
        getDraftStorageKey(draftProblemKey, language),
        JSON.stringify({
          source: sourceCode,
          updated_at: updatedAt,
        }),
      );
      setDraftSavedAt(formatDraftTime(updatedAt));
    }, 500);

    return () => {
      if (autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [language, problem?.id, problemKey, sourceCode]);

  function setTemporaryStatus(message, duration = 1600) {
    setEditorStatus(message);
    if (statusTimerRef.current) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setEditorStatus((current) => (current === message ? "" : current));
    }, duration);
  }

  function saveDraftNow(message = "草稿已保存。") {
    const draftProblemKey = String(problem?.id ?? problemKey ?? "");
    if (!draftProblemKey || typeof window === "undefined") {
      return;
    }

    const updatedAt = new Date().toISOString();
    window.localStorage.setItem(
      getDraftStorageKey(draftProblemKey, language),
      JSON.stringify({
        source: sourceCode,
        updated_at: updatedAt,
      }),
    );
    setDraftSavedAt(formatDraftTime(updatedAt));
    setTemporaryStatus(message);
    showFeedback(message, { tone: "success" });
  }

  async function handleSubmit() {
    if (!getAccessToken()) {
      navigate("/login", {
        state: {
          from: contestRouteId && problemLabel
            ? buildContestProblemPath(contestRouteId, problemLabel)
            : buildProblemPath(
                problem ?? { id: problemKey, slug: problemKey },
                contestId ? `contestId=${contestId}` : "",
              ),
        },
      });
      return;
    }

    setSubmitError("");
    setIsSubmitting(true);

    try {
      const submission = await createSubmission({
        problem_id: problem.id,
        contest_id: contestId ? Number(contestId) : null,
        language,
        source_code: sourceCode,
      });
      showFeedback("提交已创建，正在进入提交详情。", { tone: "success" });
      navigate(`/submissions/${submission.id}`);
    } catch (requestError) {
      setSubmitError(requestError.message);
      showFeedback(requestError.message, { tone: "error", duration: 2200 });
    } finally {
      setIsSubmitting(false);
    }
  }

  function buildProblemSubmissionsHref() {
    const next = new URLSearchParams();
    next.set("problem_id", String(problem?.id ?? ""));
    next.set("scope", "mine");
    if (problem?.title) {
      next.set("problem_title", problem.title);
    }
    if (contestId) {
      next.set("contest_id", contestId);
    }
    return `/submissions?${next.toString()}`;
  }

  function handleOpenProblemSubmissions() {
    const target = buildProblemSubmissionsHref();

    if (!getAccessToken()) {
      showFeedback("登录后可查看该题提交记录。", { tone: "info" });
      navigate("/login", { state: { from: target } });
      return;
    }

    showFeedback("已切换到该题的提交记录。", { tone: "success" });
    navigate(target);
  }

  async function copyText(value, copiedKey, successMessage) {
    try {
      const nextValue = value ?? "";
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(nextValue);
      } else {
        const copied = fallbackCopyText(nextValue);
        if (!copied) {
          throw new Error("fallback-copy-failed");
        }
      }
      setCopiedSample(copiedKey);
      setTemporaryStatus(successMessage);
      showFeedback(successMessage, { tone: "success" });
      window.setTimeout(() => {
        setCopiedSample((current) => (current === copiedKey ? "" : current));
      }, 1600);
    } catch (_) {
      setTemporaryStatus("复制失败，请手动选择文本。", 1800);
      showFeedback("复制失败，请手动选择文本。", { tone: "error", duration: 2200 });
    }
  }

  async function handlePasteCode() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setSourceCode(text);
        setTemporaryStatus("已从剪贴板粘贴代码。");
        showFeedback("已从剪贴板粘贴代码。", { tone: "success" });
      }
    } catch (_) {
      setTemporaryStatus("浏览器未允许读取剪贴板。", 1800);
      showFeedback("浏览器未允许读取剪贴板。", { tone: "error", duration: 2200 });
    }
  }

  async function handleOpenFile(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      setSourceCode(text);
      setTemporaryStatus(`已载入文件：${file.name}`, 1800);
      showFeedback(`已载入文件：${file.name}`, { tone: "success" });
    } catch (_) {
      setTemporaryStatus("文件读取失败。", 1800);
      showFeedback("文件读取失败。", { tone: "error", duration: 2200 });
    } finally {
      event.target.value = "";
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">题目详情加载中...</div>;
  }

  if (error) {
    return <EmptyState title="题目详情加载失败" description={error} action={<Link className="ghost-button" to="/problems">返回题库</Link>} />;
  }

  if (!problem) {
    return <EmptyState title="未找到题目" description="该题目不存在，或后端尚未返回有效数据。" />;
  }

  const codeStats = {
    lines: sourceCode.split("\n").length,
    chars: sourceCode.length,
  };
  const editorHeight = autoHeight ? Math.max(codeStats.lines * 28 + 36, 420) : 520;

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow={`Problem ${problem.public_id ?? problem.id}`}
          title={problem.title}
          description={`难度：${problem.difficulty} · 时间限制：${problem.time_limit_ms} ms · 内存限制：${problem.memory_limit_mb} MB`}
          actions={
            <div className="flex flex-wrap gap-3">
              {contestId ? (
                <Link className="ghost-button" to={`/contests/${contestId}/leaderboard`}>
                  比赛排名
                </Link>
              ) : null}
              <Link className="ghost-button" to={contestId ? `/contests/${contestId}` : "/problems"}>
                {contestId ? "返回比赛" : "返回题库"}
              </Link>
            </div>
          }
        />

        {contestId && contestProblems.length ? (
          <div className="mb-6 flex flex-wrap gap-2">
            {contestProblems.map((contestProblem, index) => {
              const label = getContestProblemLabel(index);
              const isActive = String(label).toUpperCase() === String(problemLabel ?? "").toUpperCase();
              return (
                <Link
                  key={`${contestProblem.id}-${label}`}
                  to={buildContestProblemPath(contestId, label)}
                  className={[
                    "inline-flex h-10 min-w-10 items-center justify-center rounded-2xl border px-4 text-sm font-semibold transition",
                    isActive
                      ? "border-[color:var(--theme-accent-border)] bg-[color:var(--theme-accent-surface)] text-[color:var(--theme-title)]"
                      : "border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] text-[color:var(--theme-text)] hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]",
                  ].join(" ")}
                  title={contestProblem.title}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        ) : null}

        <div className="grid gap-6 text-sm leading-7 text-[color:var(--theme-text)]">
          {problem.tags?.length ? (
            <div className="flex flex-wrap gap-2">
              {problem.tags.map((tag) => (
                <Link
                  key={tag}
                  className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-3 py-1 text-xs text-[color:var(--theme-text)] hover:border-[color:var(--theme-accent-border)] hover:text-[color:var(--theme-accent-soft)]"
                  to={`/problems?tag=${encodeURIComponent(tag)}`}
                >
                  #{tag}
                </Link>
              ))}
            </div>
          ) : null}
          <div>
            <h2 className="mb-2 text-lg font-semibold text-[color:var(--theme-title)]">题目描述</h2>
            <ProblemStatementBlock content={problem.description} />
          </div>
          <div>
            <h2 className="mb-2 text-lg font-semibold text-[color:var(--theme-title)]">输入描述</h2>
            <ProblemStatementBlock content={problem.input_description} />
          </div>
          <div>
            <h2 className="mb-2 text-lg font-semibold text-[color:var(--theme-title)]">输出描述</h2>
            <ProblemStatementBlock content={problem.output_description} />
          </div>
          <div className="problem-sample-grid">
            <div className="problem-sample-card">
              <div className="problem-sample-card-header">
                <div>
                  <div className="problem-sample-card-kicker">Sample Input</div>
                </div>
                <button
                  className="problem-sample-copy"
                  onClick={() => copyText(problem.sample_input, "input", "样例输入已复制。")}
                  type="button"
                >
                  {copiedSample === "input" ? "已复制" : "复制"}
                </button>
              </div>
              <pre className="problem-sample-code">{problem.sample_input}</pre>
            </div>
            <div className="problem-sample-card">
              <div className="problem-sample-card-header">
                <div>
                  <div className="problem-sample-card-kicker">Sample Output</div>
                </div>
                <button
                  className="problem-sample-copy"
                  onClick={() => copyText(problem.sample_output, "output", "样例输出已复制。")}
                  type="button"
                >
                  {copiedSample === "output" ? "已复制" : "复制"}
                </button>
              </div>
              <pre className="problem-sample-code">{problem.sample_output}</pre>
            </div>
          </div>
        </div>
      </section>

      <section className="panel p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Submit</div>
            <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">提交</h2>
            <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
              使用现有 backend 提交接口。提交成功后会自动跳转到提交详情页，并轮询展示状态变化。
              {contestId ? " 当前提交会被记入对应比赛。" : ""}
            </p>
          </div>
          <button
            className="ghost-button px-3 py-2 text-xs"
            type="button"
            onClick={handleOpenProblemSubmissions}
          >
            {getAccessToken() ? "我的提交记录" : "登录后查看"}
          </button>
        </div>

        {editorStatus ? <div className="problem-editor-feedback">{editorStatus}</div> : null}

        <div className="grid gap-5">
          <div className="problem-submit-shell">
            <div className="problem-submit-header">
              <label className="problem-submit-language">
                <span>Language</span>
                <SelectField
                  className="problem-submit-language-select"
                  options={submitLanguageOptions}
                  value={language}
                  onChange={setLanguage}
                />
              </label>
            </div>

            <div className="problem-submit-workbench">
              <aside className="problem-submit-tools">
                <div className="problem-submit-tools-title problem-submit-tools-title-compact">Source Code</div>
                <input ref={fileInputRef} className="hidden" type="file" accept=".cpp,.cc,.cxx,.py,.txt" onChange={handleOpenFile} />
                <button className="problem-submit-tool-button" onClick={() => fileInputRef.current?.click()} type="button">
                  打开文件
                </button>
                <button className="problem-submit-tool-button" onClick={handlePasteCode} type="button">
                  粘贴代码
                </button>
                <button className="problem-submit-tool-button" onClick={() => copyText(sourceCode, "code", "当前代码已复制。")} type="button">
                  {copiedSample === "code" ? "已复制代码" : "复制代码"}
                </button>
                <button className="problem-submit-tool-button" onClick={() => setEditorVisible((current) => !current)} type="button">
                  {editorVisible ? "收起编辑器" : "展开编辑器"}
                </button>
                <button className="problem-submit-tool-button" onClick={() => setAutoHeight((current) => !current)} type="button">
                  {autoHeight ? "固定高度" : "自动高度"}
                </button>
              </aside>

              <div className="problem-submit-editor-pane">
                {editorVisible ? (
                  <div className="problem-editor-oj-shell">
                    <div className="problem-editor-shell" style={{ minHeight: `${editorHeight}px` }}>
                      <Suspense fallback={<div className="problem-editor-loading" style={{ minHeight: `${editorHeight}px` }}>编辑器加载中...</div>}>
                        <ProblemCodeEditor
                          value={sourceCode}
                          language={language}
                          height={editorHeight}
                          onChange={setSourceCode}
                          onSave={() => saveDraftNow()}
                        />
                      </Suspense>
                    </div>

                    <div className="problem-editor-statusbar">
                      <span>{editorStatus || "编辑器已就绪"}</span>
                      <span>{draftSavedAt ? `Saved ${draftSavedAt}` : "Draft pending"}</span>
                      <span>Lines {codeStats.lines}</span>
                      <span>Chars {codeStats.chars}</span>
                    </div>
                  </div>
                ) : (
                  <div className="problem-editor-collapsed">
                    编辑器已收起，点击左侧“展开编辑器”继续编辑。
                  </div>
                )}

                <div className="problem-submit-hint">* at most 512 KiB</div>
              </div>
            </div>
          </div>

          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">提交说明</span>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-3 text-sm leading-6 text-[color:var(--theme-text-muted)]">
              提交成功后会跳转到提交详情页，判题状态会在详情页中持续更新。
              {contestId ? " 当前提交会被记入对应比赛。" : ""}
            </div>
          </label>

          {submitError ? <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{submitError}</div> : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[color:var(--theme-text-muted)]">
              当前语言：{formatLanguage(language)}
            </div>
            <button className="primary-button" disabled={isSubmitting} onClick={handleSubmit} type="button">
              {isSubmitting ? "提交中..." : "提交代码"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

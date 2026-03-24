import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchProblemDetail } from "../services/problems";
import { createSubmission } from "../services/submissions";
import { getAccessToken } from "../services/authStorage";
import { formatLanguage } from "../utils/format";

export function ProblemDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const contestId = searchParams.get("contestId");
  const [problem, setProblem] = useState(null);
  const [language, setLanguage] = useState("cpp20");
  const [sourceCode, setSourceCode] = useState(`#include <bits/stdc++.h>
using namespace std;

int main() {
  int a, b;
  cin >> a >> b;
  cout << a + b << "\\n";
}`);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProblem() {
      try {
        const data = await fetchProblemDetail(id);
        if (!cancelled) {
          setProblem(data);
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
  }, [id]);

  async function handleSubmit() {
    if (!getAccessToken()) {
      navigate("/login", { state: { from: contestId ? `/problems/${id}?contestId=${contestId}` : `/problems/${id}` } });
      return;
    }

    setSubmitError("");
    setIsSubmitting(true);

    try {
      const submission = await createSubmission({
        problem_id: Number(id),
        contest_id: contestId ? Number(contestId) : null,
        language,
        source_code: sourceCode,
      });
      navigate(`/submissions/${submission.id}`);
    } catch (requestError) {
      setSubmitError(requestError.message);
    } finally {
      setIsSubmitting(false);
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

  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
      <section className="panel p-8">
        <PageHeader
          eyebrow={`Problem #${id}`}
          title={problem.title}
          description={`难度：${problem.difficulty} · 时间限制：${problem.time_limit_ms} ms · 内存限制：${problem.memory_limit_mb} MB`}
          actions={
            <Link className="ghost-button" to={contestId ? `/contests/${contestId}` : "/problems"}>
              {contestId ? "返回比赛" : "返回题库"}
            </Link>
          }
        />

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
            <p className="whitespace-pre-wrap">{problem.description}</p>
          </div>
          <div>
            <h2 className="mb-2 text-lg font-semibold text-[color:var(--theme-title)]">输入描述</h2>
            <p className="whitespace-pre-wrap">{problem.input_description}</p>
          </div>
          <div>
            <h2 className="mb-2 text-lg font-semibold text-[color:var(--theme-title)]">输出描述</h2>
            <p className="whitespace-pre-wrap">{problem.output_description}</p>
          </div>
          <div className="grid gap-4 rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">Sample Input</div>
              <pre className="overflow-x-auto whitespace-pre-wrap text-[color:var(--theme-title)]">{problem.sample_input}</pre>
            </div>
            <div>
              <div className="mb-2 text-xs uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">Sample Output</div>
              <pre className="overflow-x-auto whitespace-pre-wrap text-[color:var(--theme-title)]">{problem.sample_output}</pre>
            </div>
          </div>
        </div>
      </section>

      <aside className="panel p-8">
        <div className="mb-6">
          <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Submit</div>
          <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">在线提交</h2>
          <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
            使用现有 backend 提交接口。提交成功后会自动跳转到提交详情页，并轮询展示状态变化。
            {contestId ? " 当前提交会被记入对应比赛。" : ""}
          </p>
        </div>

        <div className="grid gap-5">
          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">语言</span>
            <select className="input-field" value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="cpp20">C++20</option>
              <option value="python311">Python 3.11</option>
            </select>
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">代码</span>
            <textarea
              className="input-field min-h-[320px] resize-y font-mono text-xs leading-6"
              value={sourceCode}
              onChange={(event) => setSourceCode(event.target.value)}
            />
          </label>

          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-3 text-xs uppercase tracking-[0.2em] text-[color:var(--theme-text-muted)]">
            当前语言：{formatLanguage(language)}
          </div>

          {submitError ? <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{submitError}</div> : null}

          <button className="primary-button" disabled={isSubmitting} onClick={handleSubmit} type="button">
            {isSubmitting ? "提交中..." : "提交代码"}
          </button>
        </div>
      </aside>
    </div>
  );
}

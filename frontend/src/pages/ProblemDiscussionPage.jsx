import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { ProblemDiscussionSection } from "../components/problem/ProblemDiscussionSection";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchProblemDetail } from "../services/problems";
import { buildProblemPath } from "../utils/problemUrls";

export function ProblemDiscussionPage() {
  const { problemKey } = useParams();
  const [problem, setProblem] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadProblem() {
      try {
        const payload = await fetchProblemDetail(problemKey);
        if (!cancelled) {
          setProblem(payload);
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
  }, [problemKey]);

  const problemPath = useMemo(() => {
    if (!problem) {
      return "/problems";
    }
    return buildProblemPath(problem);
  }, [problem]);

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">讨论区加载中...</div>;
  }

  if (error) {
    return <EmptyState title="讨论区加载失败" description={error} action={<Link className="ghost-button" to={problemPath}>返回题目</Link>} />;
  }

  if (!problem) {
    return <EmptyState title="未找到讨论区" description="题目不存在，或讨论区尚未初始化。" />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow={`Problem ${problem.public_id ?? problem.id} Discussion`}
          title={`${problem.title} · 讨论`}
          description="每道题单独维护讨论串。"
          actions={<Link className="ghost-button" to={problemPath}>返回题目</Link>}
        />
      </section>

      <ProblemDiscussionSection
        problemRef={problem.public_id ?? problem.id}
        loginPath={`/problems/${encodeURIComponent(problemKey)}/discussion`}
        standalone
      />
    </div>
  );
}

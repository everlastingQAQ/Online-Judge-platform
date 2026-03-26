import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { PageHeader } from "../components/ui/PageHeader";
import { RenderedMarkdownBlock } from "../components/content/RenderedMarkdownBlock";
import { createBlogPost, fetchBlogDetail, updateBlogPost } from "../services/blogs";

export function BlogEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showFeedback } = useActionFeedback();
  const isEdit = Boolean(id);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isLoading, setIsLoading] = useState(isEdit);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEdit) {
      return;
    }
    let cancelled = false;
    async function loadPost() {
      try {
        const data = await fetchBlogDetail(id);
        if (!cancelled) {
          setTitle(data.title);
          setContent(data.content);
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
    loadPost();
    return () => {
      cancelled = true;
    };
  }, [id, isEdit]);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSaving(true);
    try {
      const payload = { title: title.trim(), content: content.trim() };
      const data = isEdit ? await updateBlogPost(id, payload) : await createBlogPost(payload);
      showFeedback(isEdit ? "博客已更新。" : "博客已发布。", { tone: "success" });
      navigate(`/blogs/${data.id}`);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">博客编辑页加载中...</div>;
  }

  if (error) {
    return <EmptyState title="博客编辑页加载失败" description={error} action={<Link className="ghost-button" to="/blogs">返回博客列表</Link>} />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Blog Editor"
          title={isEdit ? "编辑博客" : "写博客"}
          description="支持基础 Markdown 和代码块。发布后会进入公开博客流。"
        />

        <form className="grid gap-5" onSubmit={handleSubmit}>
          <label className="grid gap-2">
            <span className="text-sm font-semibold text-[color:var(--theme-title)]">标题</span>
            <input className="input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="输入博客标题" />
          </label>
          <label className="grid gap-2">
            <span className="text-sm font-semibold text-[color:var(--theme-title)]">正文</span>
            <textarea className="input min-h-[520px]" value={content} onChange={(event) => setContent(event.target.value)} placeholder="写下你的博客内容" />
          </label>
          <div className="flex flex-wrap gap-3">
            <button className="primary-button" type="submit" disabled={isSaving || !title.trim() || !content.trim()}>
              {isSaving ? "保存中..." : isEdit ? "保存博客" : "发布博客"}
            </button>
            <Link className="ghost-button" to="/blogs">
              返回博客列表
            </Link>
          </div>
        </form>
      </section>

      <aside className="panel p-8">
        <div className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Preview</div>
        <div className="mb-4 text-2xl font-semibold text-[color:var(--theme-title)]">{title || "预览标题"}</div>
        <RenderedMarkdownBlock content={content || "在左侧输入正文，这里会实时预览。"} />
      </aside>
    </div>
  );
}

import { useEffect, useMemo, useRef } from "react";
import renderMathInElement from "katex/contrib/auto-render";
import "katex/dist/katex.min.css";

import { renderDiscussionMarkdown } from "../../utils/discussionMarkdown";

export function RenderedMarkdownBlock({ content, className = "discussion-comment-body" }) {
  const containerRef = useRef(null);
  const html = useMemo(() => renderDiscussionMarkdown(content ?? ""), [content]);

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
  }, [html]);

  return <div ref={containerRef} className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

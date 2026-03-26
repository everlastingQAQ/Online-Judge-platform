function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeHref(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed.startsWith("/") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return "";
}

function formatInlineMarkdown(text) {
  let escaped = escapeHtml(text);
  const codeTokens = [];
  const linkTokens = [];

  escaped = escaped.replace(/`([^`\n]+)`/g, (_, code) => {
    const token = `__DISCUSSION_CODE_${codeTokens.length}__`;
    codeTokens.push(`<code class="discussion-inline-code">${code}</code>`);
    return token;
  });

  escaped = escaped.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safeHref = sanitizeHref(href);
    if (!safeHref) {
      return label;
    }
    const token = `__DISCUSSION_LINK_${linkTokens.length}__`;
    linkTokens.push(
      `<a class="discussion-inline-link" href="${escapeHtml(safeHref)}" target="_blank" rel="noreferrer">${label}</a>`,
    );
    return token;
  });

  escaped = escaped.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  escaped = escaped.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

  for (const [index, token] of codeTokens.entries()) {
    escaped = escaped.replace(`__DISCUSSION_CODE_${index}__`, token);
  }
  for (const [index, token] of linkTokens.entries()) {
    escaped = escaped.replace(`__DISCUSSION_LINK_${index}__`, token);
  }

  return escaped;
}

function renderTextSegment(text) {
  const normalized = String(text ?? "").replaceAll("\r\n", "\n");
  const paragraphs = normalized.split(/\n{2,}/).filter(Boolean);
  if (!paragraphs.length) {
    return "";
  }

  return paragraphs
    .map((paragraph) => {
      const lines = paragraph.split("\n");
      const isQuoteBlock = lines.every((line) => line.trim().startsWith(">"));
      if (isQuoteBlock) {
        const quoteContent = lines
          .map((line) => line.trim().replace(/^>\s?/, ""))
          .map((line) => formatInlineMarkdown(line))
          .join("<br />");
        return `<blockquote class="discussion-quote">${quoteContent}</blockquote>`;
      }

      if (lines.length === 1) {
        const headingMatch = lines[0].match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const body = formatInlineMarkdown(headingMatch[2]);
          return `<h${level} class="discussion-heading discussion-heading-${level}">${body}</h${level}>`;
        }
      }

      const isUnorderedList = lines.every((line) => /^[-*]\s+/.test(line.trim()));
      if (isUnorderedList) {
        const items = lines
          .map((line) => line.trim().replace(/^[-*]\s+/, ""))
          .map((line) => `<li>${formatInlineMarkdown(line)}</li>`)
          .join("");
        return `<ul class="discussion-list">${items}</ul>`;
      }

      const isOrderedList = lines.every((line) => /^\d+\.\s+/.test(line.trim()));
      if (isOrderedList) {
        const items = lines
          .map((line) => line.trim().replace(/^\d+\.\s+/, ""))
          .map((line) => `<li>${formatInlineMarkdown(line)}</li>`)
          .join("");
        return `<ol class="discussion-list discussion-list-ordered">${items}</ol>`;
      }

      const body = lines.map((line) => formatInlineMarkdown(line)).join("<br />");
      return `<p class="discussion-paragraph">${body}</p>`;
    })
    .join("");
}

export function renderDiscussionMarkdown(input) {
  const normalized = String(input ?? "").replaceAll("\r\n", "\n");
  const fencePattern = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let cursor = 0;
  let html = "";
  let match = fencePattern.exec(normalized);

  while (match) {
    const [fullMatch, language, code] = match;
    const textBefore = normalized.slice(cursor, match.index);
    html += renderTextSegment(textBefore);
    html += `<pre class="discussion-code-block"><code data-language="${escapeHtml(language)}">${escapeHtml(code.replace(/\n$/, ""))}</code></pre>`;
    cursor = match.index + fullMatch.length;
    match = fencePattern.exec(normalized);
  }

  html += renderTextSegment(normalized.slice(cursor));
  return html || `<p class="discussion-paragraph">${escapeHtml(normalized)}</p>`;
}

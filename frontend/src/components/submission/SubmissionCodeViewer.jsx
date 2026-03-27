import { useMemo } from "react";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { EditorState } from "@codemirror/state";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { cpp } from "@codemirror/lang-cpp";
import { go } from "@codemirror/lang-go";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { php } from "@codemirror/lang-php";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { oneDark } from "@codemirror/theme-one-dark";
import { tags } from "@lezer/highlight";

import { useTheme } from "../theme/ThemeProvider";

const lightViewerTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13px",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  },
  ".cm-content": {
    padding: "14px 0",
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  },
  ".cm-line": {
    padding: "0 16px",
  },
  ".cm-gutters": {
    minWidth: "52px",
    borderRight: "1px solid #e2e8f0",
    backgroundColor: "#f8fafc",
    color: "#94a3b8",
  },
  ".cm-activeLine": {
    backgroundColor: "rgba(37, 99, 235, 0.05)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "rgba(37, 99, 235, 0.08)",
    color: "#475569",
  },
  ".cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "rgba(59, 130, 246, 0.18)",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "#2563eb",
  },
});

const darkViewerTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13px",
  },
  ".cm-content": {
    padding: "14px 0",
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
  },
  ".cm-line": {
    padding: "0 16px",
  },
  ".cm-gutters": {
    minWidth: "52px",
    borderRight: "1px solid rgba(255, 255, 255, 0.08)",
    backgroundColor: "#111827",
    color: "#64748b",
  },
  ".cm-activeLine": {
    backgroundColor: "rgba(96, 165, 250, 0.08)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "rgba(96, 165, 250, 0.12)",
    color: "#cbd5e1",
  },
});

const lightHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier], color: "#2563eb", fontWeight: "600" },
  { tag: [tags.string, tags.special(tags.string)], color: "#0f766e" },
  { tag: [tags.number, tags.bool, tags.null], color: "#c2410c" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "#94a3b8", fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#7c3aed" },
  { tag: [tags.className, tags.definition(tags.typeName), tags.typeName], color: "#0f766e" },
  { tag: [tags.operator, tags.punctuation, tags.separator], color: "#475569" },
  { tag: [tags.variableName, tags.propertyName], color: "#0f172a" },
]);

const darkHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier], color: "#60a5fa", fontWeight: "600" },
  { tag: [tags.string, tags.special(tags.string)], color: "#34d399" },
  { tag: [tags.number, tags.bool, tags.null], color: "#f59e0b" },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "#64748b", fontStyle: "italic" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#c084fc" },
  { tag: [tags.className, tags.definition(tags.typeName), tags.typeName], color: "#22d3ee" },
  { tag: [tags.operator, tags.punctuation, tags.separator], color: "#cbd5e1" },
  { tag: [tags.variableName, tags.propertyName], color: "#e5e7eb" },
]);

function getLanguageExtension(language) {
  if (language === "python311") {
    return python();
  }

  if (language === "java17" || language === "csharp" || language === "kotlin") {
    return java();
  }

  if (language === "javascript") {
    return javascript();
  }

  if (language === "php") {
    return php();
  }

  if (language === "go") {
    return go();
  }

  if (language === "rust") {
    return rust();
  }

  return cpp();
}

export function SubmissionCodeViewer({ value, language, height = 420 }) {
  const { theme } = useTheme();

  const extensions = useMemo(() => {
    const themeHighlight = theme === "dark" ? syntaxHighlighting(darkHighlightStyle, { fallback: true }) : syntaxHighlighting(lightHighlightStyle, { fallback: true });
    const themeExtensions = theme === "dark" ? [oneDark, darkViewerTheme] : [lightViewerTheme];

    return [
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      getLanguageExtension(language),
      ...themeExtensions,
      themeHighlight,
    ];
  }, [language, theme]);

  return (
    <CodeMirror
      className="submission-codemirror"
      value={value}
      height={`${height}px`}
      minHeight={`${height}px`}
      basicSetup={{
        lineNumbers: true,
        foldGutter: false,
        highlightActiveLine: true,
        highlightActiveLineGutter: true,
        drawSelection: true,
      }}
      extensions={extensions}
      editable={false}
    />
  );
}

import { useEffect, useMemo, useRef } from "react";
import CodeMirror, { EditorView, keymap } from "@uiw/react-codemirror";
import { EditorState } from "@codemirror/state";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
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

const lightEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13px",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  },
  ".cm-content": {
    padding: "14px 0",
    caretColor: "#2563eb",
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
    backgroundColor: "rgba(37, 99, 235, 0.06)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "rgba(37, 99, 235, 0.08)",
    color: "#475569",
  },
  ".cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "rgba(59, 130, 246, 0.2)",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "#2563eb",
  },
  ".cm-matchingBracket": {
    outline: "1px solid rgba(37, 99, 235, 0.3)",
    backgroundColor: "rgba(37, 99, 235, 0.08)",
    color: "#1d4ed8",
  },
  ".cm-tooltip": {
    border: "1px solid #dbe4f0",
    backgroundColor: "#ffffff",
    color: "#0f172a",
  },
  ".cm-panels": {
    borderBottom: "1px solid #e2e8f0",
    backgroundColor: "#f8fafc",
    color: "#334155",
  },
  ".cm-searchMatch": {
    backgroundColor: "rgba(250, 204, 21, 0.22)",
    outline: "1px solid rgba(250, 204, 21, 0.35)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "rgba(245, 158, 11, 0.3)",
  },
  ".cm-placeholder": {
    color: "#94a3b8",
  },
});

const darkEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "13px",
  },
  ".cm-content": {
    padding: "14px 0",
    caretColor: "#60a5fa",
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
  ".cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "rgba(96, 165, 250, 0.2)",
  },
  ".cm-matchingBracket": {
    outline: "1px solid rgba(147, 197, 253, 0.35)",
    backgroundColor: "rgba(96, 165, 250, 0.12)",
  },
  ".cm-searchMatch": {
    backgroundColor: "rgba(250, 204, 21, 0.2)",
    outline: "1px solid rgba(250, 204, 21, 0.25)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "rgba(245, 158, 11, 0.26)",
  },
  ".cm-tooltip": {
    border: "1px solid rgba(255, 255, 255, 0.08)",
    backgroundColor: "#0f172a",
    color: "#e2e8f0",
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

export function ProblemCodeEditor({ value, language, height, onChange, onSave }) {
  const { theme } = useTheme();
  const onSaveRef = useRef(onSave);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const extensions = useMemo(() => {
    let languageExtension = cpp();
    if (language === "python311") {
      languageExtension = python();
    } else if (language === "java17" || language === "csharp" || language === "kotlin") {
      languageExtension = java();
    } else if (language === "javascript") {
      languageExtension = javascript();
    } else if (language === "php") {
      languageExtension = php();
    } else if (language === "go") {
      languageExtension = go();
    } else if (language === "rust") {
      languageExtension = rust();
    }
    const saveKeymap = keymap.of([
      {
        key: "Mod-s",
        run: () => {
          onSaveRef.current();
          return true;
        },
      },
    ]);

    return [
      EditorState.tabSize.of(4),
      indentUnit.of("    "),
      languageExtension,
      saveKeymap,
      theme === "dark" ? oneDark : lightEditorTheme,
      theme === "dark" ? darkEditorTheme : syntaxHighlighting(lightHighlightStyle),
    ];
  }, [language, theme]);

  return (
    <CodeMirror
      className="problem-codemirror"
      value={value}
      height={`${height}px`}
      minHeight={`${height}px`}
      indentWithTab
      basicSetup={{
        lineNumbers: true,
        foldGutter: false,
        highlightActiveLine: true,
        highlightActiveLineGutter: true,
        bracketMatching: true,
        closeBrackets: true,
        autocompletion: true,
        searchKeymap: true,
        highlightSelectionMatches: true,
        indentOnInput: true,
      }}
      extensions={extensions}
      onChange={onChange}
      placeholder="在这里输入你的代码..."
    />
  );
}

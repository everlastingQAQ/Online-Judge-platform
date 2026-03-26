import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { PageHeader } from "../components/ui/PageHeader";
import {
  downloadAdminProblemImportTemplatePackage,
  downloadAdminProblemsPackage,
  fetchAdminProblemImportTemplate,
  importAdminProblems,
} from "../services/admin";
import { triggerBlobDownload } from "../utils/download";
import { getProblemPackageWriteSupport, readProblemPackagesFromFileList, writeProblemPackagesToDirectory } from "../utils/problemPackages";

export function AdminProblemBatchPage() {
  const { showFeedback } = useActionFeedback();
  const packageWriteSupport = getProblemPackageWriteSupport();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [importErrors, setImportErrors] = useState([]);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isWritingTemplate, setIsWritingTemplate] = useState(false);
  const importDirectoryRef = useRef(null);

  function renderImportError(item, index) {
    if (item && typeof item === "object" && Array.isArray(item.loc) && typeof item.msg === "string") {
      return `第 ${index + 1} 条校验错误 / ${item.loc.join(" / ")}：${item.msg}`;
    }
    return `第 ${item.index} 项${item.slug ? `（${item.slug}）` : ""}${item.field ? ` / ${item.field}` : ""}：${item.message}`;
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Admin"
        title="批量处理题目"
        actions={
          <Link className="ghost-button" to="/admin/problems">
            返回题目管理
          </Link>
        }
      />

      {message ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}
      {!packageWriteSupport.supported ? (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-100">
          {packageWriteSupport.message}
        </div>
      ) : null}
      {importErrors.length ? (
        <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">
          <div className="mb-2 font-semibold">导入错误详情</div>
          <div className="grid gap-2">
            {importErrors.map((item, index) => (
              <div key={`${item.slug ?? "error-inline"}-${index}`}>{renderImportError(item, index)}</div>
            ))}
          </div>
        </div>
      ) : null}

      <section className="panel p-6">
        <div className="grid gap-4 md:grid-cols-3">
          <button
            className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5 text-left transition hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]"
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
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Template</div>
            <div className="mt-2 text-lg font-semibold text-[color:var(--theme-title)]">
              {isWritingTemplate ? (packageWriteSupport.supported ? "写入模板中..." : "下载模板中...") : (packageWriteSupport.supported ? "写入模板" : "下载模板")}
            </div>
          </button>

          <button
            className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5 text-left transition hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]"
            onClick={async () => {
              setIsExporting(true);
              try {
                const { blob, filename } = await downloadAdminProblemsPackage();
                triggerBlobDownload(blob, filename);
                setMessage(`题目目录题包已下载：${filename}`);
                setImportErrors([]);
                setError("");
                showFeedback("目录题包已下载为 zip 文件。", { tone: "success" });
              } catch (submitError) {
                setError(submitError.message);
                showFeedback(submitError.message, { tone: "error", duration: 2200 });
              } finally {
                setIsExporting(false);
              }
            }}
            type="button"
          >
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Export</div>
            <div className="mt-2 text-lg font-semibold text-[color:var(--theme-title)]">{isExporting ? "导出中..." : "导出题包"}</div>
          </button>

          <button
            className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5 text-left transition hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]"
            type="button"
            onClick={() => importDirectoryRef.current?.click()}
          >
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Import</div>
            <div className="mt-2 text-lg font-semibold text-[color:var(--theme-title)]">{isImporting ? "导入中..." : "导入题包"}</div>
          </button>
        </div>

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
      </section>
    </div>
  );
}

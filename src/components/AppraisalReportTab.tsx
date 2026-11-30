import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Check,
  Copy,
  Download,
  FileText,
  Heading2,
  Italic,
  List,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { AudioClip, PhotoItem, PropertyFile } from "../types/appraisal";
import {
  markdownToFormPlainText,
  renderMarkdownIntoEditor,
  serializeEditorToMarkdown,
} from "../utils/markdownRich";

interface AppraisalReportTabProps {
  property: PropertyFile;
  clips: AudioClip[];
  photos: PhotoItem[];
  isGenerating: boolean;
  onGenerateReport: () => Promise<void>;
  onUpdateReportMarkdown: (markdown: string) => void;
  onNotify: (message: string) => void;
}

export function AppraisalReportTab({
  property,
  clips,
  photos,
  isGenerating,
  onGenerateReport,
  onUpdateReportMarkdown,
  onNotify,
}: AppraisalReportTabProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastExternalMdRef = useRef<string>("");
  const [copied, setCopied] = useState(false);
  const [editorMode, setEditorMode] = useState<"rich" | "markdown">("rich");

  // Sync incoming markdown into the contentEditable DOM safely when property switches or AI generates
  useEffect(() => {
    if (editorMode !== "rich") return;
    const container = editorRef.current;
    if (!container) return;

    if (property.reportMarkdown !== lastExternalMdRef.current) {
      renderMarkdownIntoEditor(container, property.reportMarkdown);
      lastExternalMdRef.current = property.reportMarkdown;
    }
  }, [property.id, property.reportMarkdown, editorMode]);

  const handleRichInput = () => {
    const container = editorRef.current;
    if (!container) return;
    const md = serializeEditorToMarkdown(container);
    lastExternalMdRef.current = md;
    onUpdateReportMarkdown(md);
  };

  const applyRichCommand = (command: string, value?: string) => {
    const container = editorRef.current;
    if (!container) return;
    container.focus();
    document.execCommand(command, false, value);
    handleRichInput();
  };

  const wordCount = useMemo(() => {
    const trimmed = property.reportMarkdown.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [property.reportMarkdown]);

  const transcribedCount = useMemo(
    () => clips.filter((c) => c.transcript && c.transcript.trim().length > 0).length,
    [clips]
  );

  const handleCopyToClipboard = async () => {
    const plainText = markdownToFormPlainText(property.reportMarkdown);
    if (!plainText) {
      onNotify("Generate or write report content before copying.");
      return;
    }
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      onNotify("Report copied to clipboard in form-ready text format.");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify("Clipboard permission denied. Use Export .txt instead.");
    }
  };

  const handleDownloadFile = (format: "txt" | "md") => {
    const raw = property.reportMarkdown.trim();
    if (!raw) {
      onNotify("Generate or write report content before exporting.");
      return;
    }
    const header =
      format === "txt"
        ? `APPRAISAL NARRATIVE ADDENDUM\nProperty: ${property.address}\nFile Number: ${property.fileNumber}\nClient/Lender: ${property.clientName}\nInspection Date: ${property.inspectionDate}\n${"=".repeat(60)}\n\n`
        : `# Appraisal Narrative Addendum\n\n- **Property:** ${property.address}\n- **File Number:** ${property.fileNumber}\n- **Client/Lender:** ${property.clientName}\n- **Inspection Date:** ${property.inspectionDate}\n\n---\n\n`;

    const body = format === "txt" ? markdownToFormPlainText(raw) : raw;
    const blob = new Blob([header + body], {
      type: format === "txt" ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeFile = (property.fileNumber || "appraisal-report")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-");
    link.href = url;
    link.download = `${safeFile}-narrative.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Generation Banner & Context Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              USPAP Appraisal Narrative Generator
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Synthesizes field notes, transcribed walkthrough clips, and inspection photos into
              standard URAR addendum sections for TOTAL, ACI, and ClickFORMS.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                {photos.length} {photos.length === 1 ? "photo" : "photos"} attached
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {transcribedCount} transcribed {transcribedCount === 1 ? "clip" : "clips"}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {property.fieldNotes.trim()
                  ? `${property.fieldNotes.trim().split(/\s+/).length} words of notes`
                  : "No field notes"}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerateReport}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-65 lg:w-auto whitespace-nowrap shrink-0"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Generating USPAP Narrative...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5" aria-hidden="true" />
                <span>
                  {property.reportMarkdown.trim()
                    ? "Regenerate Appraisal Report"
                    : "Generate Appraisal Report"}
                </span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Rich Text Editor + Export Actions */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {/* Editor Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center gap-1">
            {editorMode === "rich" && (
              <>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyRichCommand("formatBlock", "H2");
                  }}
                  title="Section Heading"
                  aria-label="Section Heading"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Heading2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyRichCommand("bold");
                  }}
                  title="Bold"
                  aria-label="Bold"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Bold className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyRichCommand("italic");
                  }}
                  title="Italic"
                  aria-label="Italic"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Italic className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyRichCommand("insertUnorderedList");
                  }}
                  title="Bullet List"
                  aria-label="Bullet List"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <List className="h-4 w-4" />
                </button>
              </>
            )}

            <div className="ml-1 inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setEditorMode("rich")}
                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  editorMode === "rich"
                    ? "bg-slate-800 text-white dark:bg-emerald-600"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                Rich Text
              </button>
              <button
                type="button"
                onClick={() => setEditorMode("markdown")}
                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  editorMode === "markdown"
                    ? "bg-slate-800 text-white dark:bg-emerald-600"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                }`}
              >
                Markdown
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyToClipboard}
              disabled={!property.reportMarkdown.trim()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-800 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy to Clipboard</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleDownloadFile("txt")}
              disabled={!property.reportMarkdown.trim()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export .txt</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadFile("md")}
              disabled={!property.reportMarkdown.trim()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export .md</span>
            </button>
          </div>
        </div>

        {/* Editable Narrative Surface */}
        {!property.reportMarkdown.trim() && !isGenerating ? (
          <div className="p-8 sm:p-12 text-center">
            <FileText className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700" />
            <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-slate-100">
              No Narrative Draft Generated Yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              Click Generate Appraisal Report above to compile your field notes, audio transcripts,
              and inspection photos into four USPAP-compliant sections.
            </p>
          </div>
        ) : editorMode === "rich" ? (
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={handleRichInput}
            role="textbox"
            aria-multiline="true"
            aria-label="Editable appraisal narrative report"
            className="ppa-rich-editor min-h-[440px] px-5 py-6 text-sm text-slate-800 dark:text-slate-200 sm:px-8"
          />
        ) : (
          <textarea
            value={property.reportMarkdown}
            onChange={(e) => {
              lastExternalMdRef.current = e.target.value;
              onUpdateReportMarkdown(e.target.value);
            }}
            rows={20}
            aria-label="Editable appraisal report markdown"
            className="min-h-[440px] w-full bg-white p-5 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none dark:bg-slate-900 dark:text-slate-200 sm:p-6"
          />
        )}

        {/* Footer Word Count & Timestamp */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400 tabular-nums">
          <span>
            {wordCount} words · Ready for TOTAL, ACI, and ClickFORMS addendum paste
          </span>
          {property.reportGeneratedAt && (
            <span>
              Last generated {new Date(property.reportGeneratedAt).toLocaleString()}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}

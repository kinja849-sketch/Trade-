import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  GitBranch,
  Lightbulb,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { DevelopedDocumentReport } from '../types/trading';

interface DevelopedDocumentCardProps {
  report: DevelopedDocumentReport;
  compact?: boolean;
  onDevelopCustom?: (instruction: string) => Promise<void>;
}

function slugifyFileName(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return clean || 'stratview-developed-document';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPrintableHtmlDocument(report: DevelopedDocumentReport): string {
  const pointsHtml = report.keyPoints
    .map(
      (kp, i) => `
      <li>
        <strong>${i + 1}. ${escapeHtml(kp.point)}</strong>
        ${kp.sourceCitation ? `<span class="cite">(${escapeHtml(kp.sourceCitation)})</span>` : ''}
        <div class="reason"><em>Reason &amp; Evidence:</em> ${escapeHtml(kp.reason)}</div>
      </li>`,
    )
    .join('\n');

  const connectionsHtml = report.connections
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.fromConcept)}</strong></td>
        <td class="rel">${escapeHtml(c.relationship)}</td>
        <td><strong>${escapeHtml(c.toConcept)}</strong></td>
        <td>${escapeHtml(c.explanation)}${c.sourceCitation ? ` <span class="cite">(${escapeHtml(c.sourceCitation)})</span>` : ''}</td>
      </tr>`,
    )
    .join('\n');

  const sectionsHtml = (report.sections || [])
    .map(
      (s) => `
      <section>
        <h2>${escapeHtml(s.heading)}</h2>
        ${s.body
          .split(/\n\n+/)
          .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`)
          .join('\n')}
      </section>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(report.title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #131722; max-width: 860px; margin: 36px auto; padding: 0 24px; line-height: 1.6; }
  h1 { font-size: 26px; margin-bottom: 4px; }
  .subtitle { color: #5d606b; font-size: 14px; margin-bottom: 24px; }
  h2 { font-size: 18px; margin-top: 28px; border-bottom: 1px solid #e0e3eb; padding-bottom: 6px; color: #131722; }
  .summary { background: #f8fafd; border-left: 3px solid #2962ff; padding: 14px 16px; border-radius: 4px; }
  ul.points { list-style: none; padding: 0; }
  ul.points li { margin-bottom: 14px; padding: 10px 14px; border: 1px solid #e0e3eb; border-radius: 6px; }
  .reason { margin-top: 4px; color: #363a45; font-size: 14px; }
  .cite { color: #787b86; font-size: 12px; margin-left: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 14px; }
  th, td { border: 1px solid #e0e3eb; padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: #f8fafd; font-weight: 600; }
  td.rel { color: #2962ff; font-weight: 600; white-space: nowrap; }
  .meta { margin-top: 32px; font-size: 12px; color: #787b86; border-top: 1px solid #e0e3eb; padding-top: 10px; }
  @media print { body { margin: 12px; } }
</style>
</head>
<body>
  <h1>${escapeHtml(report.title)}</h1>
  ${report.subtitle ? `<div class="subtitle">${escapeHtml(report.subtitle)}</div>` : ''}
  <h2>Executive Overview</h2>
  <div class="summary">${escapeHtml(report.executiveSummary).replace(/\n/g, '<br/>')}</div>
  ${report.keyPoints.length > 0 ? `<h2>Key Derived Points &amp; Reasoning</h2><ul class="points">${pointsHtml}</ul>` : ''}
  ${
    report.connections.length > 0
      ? `<h2>Connections &amp; Concept Relationships</h2>
  <table>
    <thead><tr><th>From</th><th>Relationship</th><th>To</th><th>Explanation</th></tr></thead>
    <tbody>${connectionsHtml}</tbody>
  </table>`
      : ''
  }
  ${sectionsHtml}
  <div class="meta">Developed by StratView AI Document Synthesis · Generated ${escapeHtml(new Date(report.generatedAt).toLocaleString())}</div>
</body>
</html>`;
}

function triggerBlobDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DevelopedDocumentCard({
  report,
  compact = false,
  onDevelopCustom,
}: DevelopedDocumentCardProps) {
  const [expanded, setExpanded] = useState(!compact);
  const [activeTab, setActiveTab] = useState<'points' | 'connections' | 'document'>('points');
  const [copied, setCopied] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customInstruction, setCustomInstruction] = useState('');
  const [developing, setDeveloping] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(report.developedMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadMd = () => {
    triggerBlobDownload(
      `${slugifyFileName(report.title)}.md`,
      report.developedMarkdown,
      'text/markdown;charset=utf-8',
    );
  };

  const handleDownloadHtml = () => {
    triggerBlobDownload(
      `${slugifyFileName(report.title)}.html`,
      buildPrintableHtmlDocument(report),
      'text/html;charset=utf-8',
    );
  };

  const handleDevelopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onDevelopCustom || developing) return;
    setDevError(null);
    setDeveloping(true);
    try {
      await onDevelopCustom(
        customInstruction.trim() ||
          'Develop a thorough, publication-ready standalone document covering all derived points, reasons, concept connections, and actionable playbook steps.',
      );
      setCustomInstruction('');
      setShowCustomForm(false);
      setActiveTab('document');
      setExpanded(true);
    } catch (err) {
      setDevError(err instanceof Error ? err.message : 'Failed to develop document.');
    } finally {
      setDeveloping(false);
    }
  };

  return (
    <div className="w-full rounded-lg border border-[#2962FF]/30 bg-[#F8FAFD] dark:bg-[#131722] overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-[#E0E3EB] dark:border-[#2A2E39]">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 min-w-0 text-left"
        >
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
          )}
          <FileText className="w-3.5 h-3.5 text-[#2962FF] shrink-0" />
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold text-[#131722] dark:text-white truncate">
              {report.title}
            </div>
            <div className="text-[10px] text-[#787B86] font-mono">
              {report.keyPoints.length} points · {report.connections.length} connections · AI Document Ready
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy full developed Markdown document"
            className="px-1.5 py-1 rounded text-[10px] font-medium border border-[#E0E3EB] dark:border-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] inline-flex items-center gap-1 transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-[#089981]" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            title="Download Markdown (.md) document"
            className="px-1.5 py-1 rounded text-[10px] font-medium border border-[#E0E3EB] dark:border-[#2A2E39] text-[#131722] dark:text-[#D1D4DC] hover:border-[#2962FF] hover:text-[#2962FF] inline-flex items-center gap-1 transition-colors"
          >
            <Download className="w-3 h-3" />
            .MD
          </button>
          <button
            type="button"
            onClick={handleDownloadHtml}
            title="Download formatted HTML document (printable to PDF)"
            className="px-1.5 py-1 rounded text-[10px] font-medium bg-[#2962FF] text-white hover:bg-[#1E53E5] inline-flex items-center gap-1 transition-colors"
          >
            <Download className="w-3 h-3" />
            Doc
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-3 space-y-2.5">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('points')}
                className={`px-2 py-1 rounded text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors ${
                  activeTab === 'points'
                    ? 'bg-[#2962FF] text-white'
                    : 'bg-white dark:bg-[#1E222D] text-[#787B86] hover:text-[#131722] dark:hover:text-white border border-[#E0E3EB] dark:border-[#2A2E39]'
                }`}
              >
                <Lightbulb className="w-3 h-3" />
                Points &amp; Reasons ({report.keyPoints.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('connections')}
                className={`px-2 py-1 rounded text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors ${
                  activeTab === 'connections'
                    ? 'bg-[#2962FF] text-white'
                    : 'bg-white dark:bg-[#1E222D] text-[#787B86] hover:text-[#131722] dark:hover:text-white border border-[#E0E3EB] dark:border-[#2A2E39]'
                }`}
              >
                <GitBranch className="w-3 h-3" />
                Connections ({report.connections.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('document')}
                className={`px-2 py-1 rounded text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors ${
                  activeTab === 'document'
                    ? 'bg-[#2962FF] text-white'
                    : 'bg-white dark:bg-[#1E222D] text-[#787B86] hover:text-[#131722] dark:hover:text-white border border-[#E0E3EB] dark:border-[#2A2E39]'
                }`}
              >
                <FileText className="w-3 h-3" />
                Developed Doc
              </button>
            </div>

            {onDevelopCustom && (
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="px-2 py-1 rounded text-[10.5px] font-medium text-[#2962FF] bg-[#2962FF]/10 hover:bg-[#2962FF]/20 inline-flex items-center gap-1 transition-colors"
              >
                <Sparkles className="w-3 h-3" />
                Develop / Expand
              </button>
            )}
          </div>

          {showCustomForm && onDevelopCustom && (
            <form
              onSubmit={handleDevelopSubmit}
              className="p-2.5 rounded border border-[#2962FF]/30 bg-white dark:bg-[#1E222D] space-y-2"
            >
              <input
                type="text"
                value={customInstruction}
                onChange={(e) => setCustomInstruction(e.target.value)}
                placeholder="e.g., Develop a full trading SOP, study guide, or executive report with deeper reasons..."
                className="w-full px-2.5 py-1.5 text-[11.5px] rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-[#F8FAFD] dark:bg-[#131722] text-[#131722] dark:text-white focus:outline-none focus:border-[#2962FF]"
              />
              {devError && <div className="text-[10.5px] text-[#F23645]">{devError}</div>}
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="px-2 py-1 text-[10.5px] text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={developing}
                  className="px-2.5 py-1 rounded text-[10.5px] font-medium bg-[#2962FF] text-white hover:bg-[#1E53E5] disabled:opacity-60 inline-flex items-center gap-1"
                >
                  {developing && <Loader2 className="w-3 h-3 animate-spin" />}
                  {developing ? 'Developing…' : 'Generate Document'}
                </button>
              </div>
            </form>
          )}

          {/* Tab 1: Points & Reasons */}
          {activeTab === 'points' && (
            <div className={`space-y-2 ${compact ? 'max-h-64' : 'max-h-96'} overflow-y-auto pr-1`}>
              {report.keyPoints.length === 0 ? (
                <div className="text-[11px] text-[#787B86]">No structured key points extracted yet.</div>
              ) : (
                report.keyPoints.map((kp, idx) => (
                  <div
                    key={kp.id || idx}
                    className="p-2.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] space-y-1"
                  >
                    <div className="text-[11.5px] font-medium text-[#131722] dark:text-white leading-snug">
                      {idx + 1}. {kp.point}
                    </div>
                    <div className="text-[11px] text-[#434651] dark:text-[#B2B5BE] leading-snug">
                      <span className="font-semibold text-[#089981]">Reason: </span>
                      {kp.reason}
                    </div>
                    {kp.sourceCitation && (
                      <div className="text-[9.5px] font-mono text-[#787B86]">
                        Source: {kp.sourceCitation}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 2: Connections */}
          {activeTab === 'connections' && (
            <div className={`space-y-2 ${compact ? 'max-h-64' : 'max-h-96'} overflow-y-auto pr-1`}>
              {report.connections.length === 0 ? (
                <div className="text-[11px] text-[#787B86]">No explicit concept connections mapped yet.</div>
              ) : (
                report.connections.map((conn, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-semibold text-[#131722] dark:text-white">
                        {conn.fromConcept}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#2962FF] shrink-0" />
                      <span className="px-1.5 py-0.5 rounded bg-[#2962FF]/10 text-[#2962FF] font-mono text-[10px]">
                        {conn.relationship}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#2962FF] shrink-0" />
                      <span className="font-semibold text-[#131722] dark:text-white">
                        {conn.toConcept}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#434651] dark:text-[#B2B5BE] leading-snug">
                      {conn.explanation}
                    </div>
                    {conn.sourceCitation && (
                      <div className="text-[9.5px] font-mono text-[#787B86]">
                        Source: {conn.sourceCitation}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* Tab 3: Full Developed Document */}
          {activeTab === 'document' && (
            <div
              className={`p-3 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] ${compact ? 'max-h-72' : 'max-h-[28rem]'} overflow-y-auto`}
            >
              <pre className="whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-[#131722] dark:text-[#D1D4DC]">
                {report.developedMarkdown}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

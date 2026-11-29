import React, { useRef, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Copy,
  Check,
  FileCode2,
  ListChecks,
  Receipt,
  FileSpreadsheet,
  FileText,
  AlertCircle,
  Globe,
  ExternalLink,
  Mic,
  Square,
  Loader2,
  ScanSearch,
  ArrowUpRight,
} from 'lucide-react';
import {
  DecisionStatus,
  InvoiceRecord,
  Language,
  VendorVerificationResult,
} from '../types/invoice';
import { t } from '../i18n/translations';
import {
  SAMPLE_FIXTURES,
  SampleFixtureSpec,
  generateAuditCertificatePdf,
  generateHistoricalRecordPdf,
} from '../utils/pdfGenerator';
import { PdfCanvasViewer } from './PdfCanvasViewer';
import { ForensicsPanel } from './ForensicsPanel';
import { useVoiceTranscription } from '../hooks/useVoiceTranscription';

interface WorkbenchViewProps {
  activeInvoice: InvoiceRecord | null;
  isAnalyzing: boolean;
  errorMsg: string | null;
  onDismissError?: () => void;
  language: Language;
  onUploadFile: (file: File) => void;
  onRunSampleFixture: (fixture: SampleFixtureSpec) => void;
  onOverrideDecision: (id: string, decision: DecisionStatus) => void;
  onAttachPdfUrl: (id: string, pdfUrl: string) => void;
  onUpdateAuditNote: (id: string, note: string) => void;
  onOpenDetailsTab: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

type InspectorTab = 'fields' | 'items' | 'forensics' | 'rules' | 'json';

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  activeInvoice,
  isAnalyzing,
  errorMsg,
  onDismissError,
  language,
  onUploadFile,
  onRunSampleFixture,
  onOverrideDecision,
  onAttachPdfUrl,
  onUpdateAuditNote,
  onOpenDetailsTab,
  fileInputRef,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [activeTab, setActiveTab] = useState<InspectorTab>('fields');
  const [copiedJson, setCopiedJson] = useState(false);
  const [bannerImgErr, setBannerImgErr] = useState(false);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [verifyingVendor, setVerifyingVendor] = useState(false);
  const [vendorChecks, setVendorChecks] = useState<Record<string, VendorVerificationResult>>({});
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const dropInputRef = useRef<HTMLInputElement | null>(null);

  const {
    isRecording: isNoteRecording,
    isTranscribing: isNoteTranscribing,
    recordingSeconds: noteSeconds,
    voiceError: noteVoiceError,
    startRecording: startNoteRecording,
    stopRecording: stopNoteRecording,
  } = useVoiceTranscription((transcribed) => {
    if (!activeInvoice) return;
    const prev = activeInvoice.auditNote || '';
    onUpdateAuditNote(activeInvoice.id, prev ? `${prev.trim()} ${transcribed}` : transcribed);
  });

  const handleVerifyVendorOnline = async () => {
    if (!activeInvoice || verifyingVendor) return;
    setVerifyingVendor(true);
    setVerifyError(null);
    try {
      const res = await fetch('/api/verify-vendor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendorName: activeInvoice.vendorName,
          vendorTaxId: activeInvoice.vendorTaxId,
          vendorAddress: activeInvoice.vendorAddress,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Vendor verification failed.');
      }
      setVendorChecks((prev) => ({
        ...prev,
        [activeInvoice.id]: {
          summary: data.summary,
          sources: Array.isArray(data.sources) ? data.sources : [],
          checkedAt: data.checkedAt || new Date().toISOString(),
        },
      }));
    } catch (err: any) {
      setVerifyError(err?.message || 'Unable to verify vendor online.');
    } finally {
      setVerifyingVendor(false);
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  const handleCopyJson = () => {
    if (!activeInvoice) return;
    const payload = {
      invoiceNumber: activeInvoice.invoiceNumber,
      vendorName: activeInvoice.vendorName,
      vendorTaxId: activeInvoice.vendorTaxId,
      poNumber: activeInvoice.poNumber,
      issueDate: activeInvoice.issueDate,
      dueDate: activeInvoice.dueDate,
      currency: activeInvoice.currency,
      subtotal: activeInvoice.subtotal,
      taxAmount: activeInvoice.taxAmount,
      discountAmount: activeInvoice.discountAmount,
      totalAmount: activeInvoice.totalAmount,
      computedSubtotal: activeInvoice.computedSubtotal,
      expectedTotal: activeInvoice.expectedTotal,
      decision: activeInvoice.manualOverride || activeInvoice.decision,
      confidenceScores: activeInvoice.confidenceScores,
      lineItems: activeInvoice.lineItems,
      ruleChecks: activeInvoice.ruleChecks,
    };
    navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 1800);
  };

  const handleExportJson = () => {
    if (!activeInvoice) return;
    const blob = new Blob([JSON.stringify(activeInvoice, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeInvoice.invoiceNumber || 'invoice'}-extracted.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAuditPdf = async () => {
    if (!activeInvoice) return;
    const blob = await generateAuditCertificatePdf(activeInvoice);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeInvoice.invoiceNumber || 'invoice'}-audit-decision.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRenderHistoricalPdf = async () => {
    if (!activeInvoice) return;
    setRenderingPdf(true);
    try {
      const url = await generateHistoricalRecordPdf(activeInvoice);
      onAttachPdfUrl(activeInvoice.id, url);
    } finally {
      setRenderingPdf(false);
    }
  };

  const finalDecision = activeInvoice
    ? activeInvoice.manualOverride || activeInvoice.decision
    : null;

  const decisionBadgeStyles = (status: DecisionStatus) => {
    if (status === 'APPROVE') {
      return {
        wrapper: 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25',
        text: 'text-emerald-800 dark:text-emerald-300',
        icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
        label: t(language, 'decisionApproved'),
      };
    }
    if (status === 'REVIEW') {
      return {
        wrapper: 'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/25',
        text: 'text-amber-800 dark:text-amber-300',
        icon: <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />,
        label: t(language, 'decisionReview'),
      };
    }
    return {
      wrapper: 'border-red-200/80 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/25',
      text: 'text-red-800 dark:text-red-300',
      icon: <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />,
      label: t(language, 'decisionRejected'),
    };
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 animate-view-enter">
      {/* Hidden dropzone upload input */}
      <input
        ref={dropInputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Upload & Fixture Strip */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border transition-all duration-300 ease-editorial bg-white dark:bg-[#0E1219] p-5 sm:p-6 ${
          dragActive
            ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20 scale-[0.995]'
            : 'border-slate-200/80 dark:border-slate-800/80'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Editorial Thumbnail */}
          <div className="lg:col-span-3 h-28 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/60 shrink-0 group">
            {!bannerImgErr ? (
              <img
                src="/src/assets/images/invoice_desk_editorial_1795962121297.jpg"
                alt="Commercial tax invoices and financial ledger sheets"
                referrerPolicy="no-referrer"
                onError={() => setBannerImgErr(true)}
                className="w-full h-full object-cover transition-transform duration-500 ease-editorial group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                Invoice PDF Parser
              </div>
            )}
          </div>

          {/* Drop Instructions & CTA */}
          <div className="lg:col-span-5 space-y-2">
            <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              {language === 'en' ? (
                <>
                  Drop an invoice PDF to <em className="italic font-medium text-blue-600 dark:text-blue-400">extract &amp; decide</em>
                </>
              ) : (
                t(language, 'dropTitle')
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t(language, 'dropSubtitle')}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => dropInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 active:scale-[0.97] disabled:opacity-60 text-white text-xs font-semibold transition-all duration-200 ease-editorial whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t(language, 'browseFiles')}</span>
              </button>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {t(language, 'orTestSample')}
              </span>
            </div>
          </div>

          {/* Quick Live PDF Fixture Launchers */}
          <div className="lg:col-span-4 grid grid-cols-1 gap-1.5">
            {SAMPLE_FIXTURES.map((fixture) => (
              <button
                key={fixture.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => onRunSampleFixture(fixture)}
                className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-blue-500 dark:hover:border-blue-500 hover:translate-x-0.5 active:scale-[0.98] text-left text-xs transition-all duration-200 ease-editorial disabled:opacity-50"
              >
                <span className="flex items-center gap-2 min-w-0 font-medium text-slate-800 dark:text-slate-200">
                  <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">
                    {language === 'hi' ? fixture.labelHi : fixture.labelEn}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {language === 'hi' ? fixture.tagHi : fixture.tagEn}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 flex items-start justify-between gap-3 text-sm text-red-800 dark:text-red-300 animate-view-enter"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <div>
              <div className="font-semibold">{t(language, 'errorBannerTitle')}</div>
              <div className="text-xs mt-0.5">{errorMsg}</div>
            </div>
          </div>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss error"
              className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline shrink-0"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Analyzing Skeleton State */}
      {isAnalyzing && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-view-enter">
          <div className="lg:col-span-5 h-[560px] rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0E1219] p-6 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
            <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'extractingTitle')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              {t(language, 'extractingSub')}
            </p>
          </div>
          <div className="lg:col-span-7 h-[560px] rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0E1219] p-6 space-y-4">
            <div className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            <div className="grid grid-cols-2 gap-4">
              <div className="h-32 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-32 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            </div>
            <div className="h-44 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
          </div>
        </div>
      )}

      {/* Split-Pane PDF + Extraction Inspector */}
      {!isAnalyzing && activeInvoice && finalDecision && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch animate-view-enter">
          {/* Left Pane: Source PDF Viewer */}
          <section className="lg:col-span-5 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl flex flex-col overflow-hidden min-h-[600px]">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {t(language, 'documentPreview')}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {activeInvoice.fileName} · {activeInvoice.processingMs} ms
                </div>
              </div>
              {activeInvoice.pdfUrl && (
                <a
                  href={activeInvoice.pdfUrl}
                  download={activeInvoice.fileName}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t(language, 'downloadPdf')}</span>
                </a>
              )}
            </div>

            <div className="flex-1 bg-slate-100 dark:bg-[#07090D] flex items-center justify-center relative min-h-[540px]">
              {activeInvoice.pdfUrl ? (
                activeInvoice.mimeType.startsWith('image/') ? (
                  <img
                    src={activeInvoice.pdfUrl}
                    alt={activeInvoice.fileName}
                    className="max-h-[640px] w-auto object-contain p-4"
                  />
                ) : (
                  <PdfCanvasViewer
                    pdfUrl={activeInvoice.pdfUrl}
                    fileName={activeInvoice.fileName}
                  />
                )
              ) : (
                <div className="p-8 text-center max-w-sm space-y-4">
                  <FileText className="w-10 h-10 mx-auto text-slate-400" />
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {t(language, 'pdfUnavailable')}
                  </p>
                  <button
                    type="button"
                    disabled={renderingPdf}
                    onClick={handleRenderHistoricalPdf}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 active:scale-[0.97] transition-all"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t(language, 'generateSourcePdf')}</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Right Pane: Decision Banner + Tabbed Developer Inspector */}
          <section className="lg:col-span-7 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl flex flex-col overflow-hidden">
            {/* Decision Banner */}
            {(() => {
              const style = decisionBadgeStyles(finalDecision);
              return (
                <div className={`p-5 sm:p-6 border-b border-slate-200/80 dark:border-slate-800/80 ${style.wrapper} transition-colors duration-300`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {style.icon}
                        <span className={`font-display text-xl font-semibold tracking-tight ${style.text}`}>
                          {style.label}
                        </span>
                        {activeInvoice.manualOverride && (
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            · {t(language, 'manualOverrideBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {language === 'hi'
                          ? activeInvoice.decisionReasonHi
                          : activeInvoice.decisionReasonEn}
                      </p>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <div className="font-numeric text-xl font-bold text-slate-900 dark:text-slate-100">
                        {activeInvoice.currency} {activeInvoice.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      {activeInvoice.fxConversion && activeInvoice.currency !== 'INR' && (
                        <div className="font-numeric text-xs font-semibold text-teal-700 dark:text-teal-300 mt-0.5">
                          ≈ INR {activeInvoice.fxConversion.convertedTotalInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (@ ₹{activeInvoice.fxConversion.exchangeRate.toFixed(2)})
                        </div>
                      )}
                      <div className="text-xs font-numeric text-slate-500 dark:text-slate-400 mt-0.5">
                        {t(language, 'confidenceOverall')}: {activeInvoice.confidenceScores.overall}%
                        {activeInvoice.forensics && (
                          <>
                            {' · '}
                            {activeInvoice.forensics.authenticityVerdict === 'LIKELY_AI_OR_FAKE'
                              ? t(language, 'verdictFakeAi')
                              : activeInvoice.forensics.authenticityVerdict === 'SUSPICIOUS'
                                ? t(language, 'verdictSuspicious')
                                : t(language, 'verdictAuthentic')}
                            {activeInvoice.forensics.handwritingDetected &&
                              ` · ${t(language, 'originManual')}`}
                            {activeInvoice.forensics.imageQuality === 'LOW_PIXEL' &&
                              ` · ${t(language, 'qualityLowPixel')}`}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Executive Summary + Action Row */}
                  <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {language === 'hi' ? activeInvoice.summaryHi : activeInvoice.summaryEn}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOverrideDecision(activeInvoice.id, 'APPROVE')}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-[0.97] transition-all whitespace-nowrap"
                      >
                        {t(language, 'overrideApprove')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOverrideDecision(activeInvoice.id, 'REVIEW')}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 active:scale-[0.97] transition-all whitespace-nowrap"
                      >
                        {t(language, 'overrideReview')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOverrideDecision(activeInvoice.id, 'REJECT')}
                        className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-[0.97] transition-all whitespace-nowrap"
                      >
                        {t(language, 'overrideReject')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Tab Bar + Export Controls */}
            <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40">
              <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                {[
                  { id: 'fields' as const, label: t(language, 'tabFields'), icon: <Receipt className="w-3.5 h-3.5" /> },
                  { id: 'items' as const, label: `${t(language, 'tabLineItems')} (${activeInvoice.lineItems.length})`, icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
                  { id: 'forensics' as const, label: t(language, 'tabForensics'), icon: <ScanSearch className="w-3.5 h-3.5" /> },
                  { id: 'rules' as const, label: t(language, 'tabRules'), icon: <ListChecks className="w-3.5 h-3.5" /> },
                  { id: 'json' as const, label: t(language, 'tabJson'), icon: <FileCode2 className="w-3.5 h-3.5" /> },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-200 ease-editorial whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenDetailsTab}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap"
                >
                  <span>{t(language, 'openAnalystDetails')}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t(language, 'exportJson')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAuditPdf}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t(language, 'exportAuditPdf')}</span>
                </button>
              </div>
            </div>

            {/* Tab Panels */}
            <div key={activeTab} className="p-5 sm:p-6 flex-1 overflow-y-auto space-y-6 animate-view-enter">
              {activeTab === 'fields' && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Vendor Details */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {t(language, 'vendorDetails')}
                        </h3>
                        <button
                          type="button"
                          disabled={verifyingVendor}
                          onClick={handleVerifyVendorOnline}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 active:scale-[0.97] transition-all"
                        >
                          {verifyingVendor ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Globe className="w-3 h-3" />
                          )}
                          <span>
                            {verifyingVendor
                              ? t(language, 'verifyingVendor')
                              : t(language, 'verifyVendorOnline')}
                          </span>
                        </button>
                      </div>
                      <dl className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
                        {[
                          [t(language, 'fieldVendor'), activeInvoice.vendorName],
                          [t(language, 'fieldTaxId'), activeInvoice.vendorTaxId || t(language, 'missingValue'), true],
                          [t(language, 'fieldVendorEmail'), activeInvoice.vendorEmail || t(language, 'missingValue')],
                          [t(language, 'fieldVendorAddress'), activeInvoice.vendorAddress || t(language, 'missingValue')],
                        ].map(([k, v, mono], i) => (
                          <div key={i} className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500 dark:text-slate-400 shrink-0">{k}</dt>
                            <dd className={`text-right text-slate-900 dark:text-slate-100 font-medium ${mono ? 'font-mono' : ''}`}>
                              {v}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {verifyError && (
                        <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-[11px] text-red-700 dark:text-red-300">
                          {verifyError}
                        </div>
                      )}

                      {vendorChecks[activeInvoice.id] && (
                        <div className="p-3.5 rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-2 text-xs">
                          <div className="flex items-center gap-1.5 font-semibold text-blue-800 dark:text-blue-300">
                            <Globe className="w-3.5 h-3.5" />
                            <span>{t(language, 'verifyVendorOnline')}</span>
                          </div>
                          <div className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {vendorChecks[activeInvoice.id].summary}
                          </div>
                          {vendorChecks[activeInvoice.id].sources.length > 0 && (
                            <div className="pt-2 border-t border-blue-200/60 dark:border-blue-900/50 space-y-1">
                              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                {t(language, 'groundedSources')}
                              </div>
                              {vendorChecks[activeInvoice.id].sources.slice(0, 4).map((src, i) => (
                                <a
                                  key={i}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline truncate"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                  <span className="truncate">{src.title}</span>
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t(language, 'invoiceMetadata')}
                      </h3>
                      <dl className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
                        {[
                          [t(language, 'fieldInvoiceNo'), activeInvoice.invoiceNumber, true],
                          [t(language, 'fieldPoNo'), activeInvoice.poNumber || t(language, 'missingValue'), true],
                          [t(language, 'fieldIssueDate'), `${activeInvoice.issueDate || '-'} · ${activeInvoice.dueDate || '-'}`, true],
                          [t(language, 'fieldCategory'), `${activeInvoice.category} · ${activeInvoice.paymentTerms || 'Net 30'}`],
                        ].map(([k, v, mono], i) => (
                          <div key={i} className="py-2.5 flex justify-between gap-4">
                            <dt className="text-slate-500 dark:text-slate-400 shrink-0">{k}</dt>
                            <dd className={`text-right text-slate-900 dark:text-slate-100 font-medium ${mono ? 'font-mono' : ''}`}>
                              {v}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>

                  {/* Financial Reconciliation */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {t(language, 'financialSummary')}
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border border-slate-200/80 dark:border-slate-800/80 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-950/40">
                      {[
                        [t(language, 'fieldSubtotal'), activeInvoice.subtotal],
                        [t(language, 'fieldComputedSubtotal'), activeInvoice.computedSubtotal],
                        [t(language, 'fieldTax'), activeInvoice.taxAmount],
                        [t(language, 'fieldDiscount'), activeInvoice.discountAmount],
                        [t(language, 'fieldTotal'), activeInvoice.totalAmount],
                        [t(language, 'fieldExpectedTotal'), activeInvoice.expectedTotal],
                      ].map(([label, val], idx) => (
                        <div key={idx}>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
                          <div className="mt-1 font-numeric text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {activeInvoice.currency} {Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          {activeInvoice.fxConversion && activeInvoice.currency !== 'INR' && (
                            <div className="text-[11px] font-numeric text-teal-700 dark:text-teal-400 mt-0.5">
                              INR {(Number(val) * activeInvoice.fxConversion.exchangeRate).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Document Anomalies */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {t(language, 'anomaliesDetected')}
                    </h3>
                    {activeInvoice.anomalies.length === 0 ? (
                      <p className="text-xs text-slate-600 dark:text-slate-400 py-2">
                        {t(language, 'noAnomalies')}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border border-slate-200/80 dark:border-slate-800/80 rounded-lg">
                        {activeInvoice.anomalies.map((anom, idx) => (
                          <div key={idx} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                            <div className="space-y-0.5">
                              <div className="font-mono font-semibold text-red-700 dark:text-red-400">
                                {anom.code}
                              </div>
                              <div className="text-slate-700 dark:text-slate-300">
                                {language === 'hi' ? anom.messageHi : anom.messageEn}
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 shrink-0">
                              {anom.severity}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'items' && (
                <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800/80 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-3 font-medium">{t(language, 'colDescription')}</th>
                        <th className="py-2.5 px-3 font-medium">{t(language, 'colHsn')}</th>
                        <th className="py-2.5 px-3 font-medium text-right">{t(language, 'colQty')}</th>
                        <th className="py-2.5 px-3 font-medium text-right">{t(language, 'colUnitPrice')}</th>
                        <th className="py-2.5 px-3 font-medium text-right">{t(language, 'colTaxPct')}</th>
                        <th className="py-2.5 px-3 font-medium text-right">{t(language, 'colLineTotal')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                      {activeInvoice.lineItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                            {item.description}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">
                            {item.hsnOrSku || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {item.taxRatePercent ?? 0}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {item.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === 'forensics' && (
                <ForensicsPanel forensics={activeInvoice.forensics} language={language} />
              )}

              {activeTab === 'rules' && (
                <div className="space-y-5">
                  <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border border-slate-200/80 dark:border-slate-800/80 rounded-lg">
                    {activeInvoice.ruleChecks.map((rule) => (
                      <div key={rule.id} className="p-3.5 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          {rule.passed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {language === 'hi' ? rule.nameHi : rule.nameEn}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              {language === 'hi' ? rule.detailHi : rule.detailEn}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-mono shrink-0 ${
                            rule.passed
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {rule.passed ? t(language, 'rulePassed') : t(language, 'ruleFailed')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Voice Audit Note Recorder */}
                  <div className="p-4 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t(language, 'voiceAuditNote')}
                      </span>
                      <button
                        type="button"
                        disabled={isNoteTranscribing}
                        onClick={isNoteRecording ? stopNoteRecording : startNoteRecording}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-all active:scale-[0.97] ${
                          isNoteRecording
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isNoteTranscribing ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{t(language, 'transcribingAudio')}</span>
                          </>
                        ) : isNoteRecording ? (
                          <>
                            <Square className="w-3 h-3" />
                            <span>
                              {t(language, 'stopRecording')} ({noteSeconds}s)
                            </span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-3 h-3" />
                            <span>{t(language, 'recordAuditNote')}</span>
                          </>
                        )}
                      </button>
                    </div>
                    {noteVoiceError && (
                      <div className="text-[11px] text-red-600 dark:text-red-400">{noteVoiceError}</div>
                    )}
                    <textarea
                      rows={2}
                      value={activeInvoice.auditNote || ''}
                      onChange={(e) => onUpdateAuditNote(activeInvoice.id, e.target.value)}
                      placeholder={t(language, 'auditNotePlaceholder')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                    />
                  </div>
                </div>
              )}

              {activeTab === 'json' && (
                <div className="relative rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 active:scale-95 text-xs font-medium text-slate-200 transition-all"
                  >
                    {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedJson ? t(language, 'copied') : t(language, 'copyJson')}</span>
                  </button>
                  <pre className="font-mono text-xs leading-relaxed overflow-x-auto pr-20">
                    {JSON.stringify(
                      {
                        invoiceNumber: activeInvoice.invoiceNumber,
                        vendorName: activeInvoice.vendorName,
                        vendorTaxId: activeInvoice.vendorTaxId,
                        poNumber: activeInvoice.poNumber,
                        issueDate: activeInvoice.issueDate,
                        dueDate: activeInvoice.dueDate,
                        currency: activeInvoice.currency,
                        subtotal: activeInvoice.subtotal,
                        taxAmount: activeInvoice.taxAmount,
                        discountAmount: activeInvoice.discountAmount,
                        totalAmount: activeInvoice.totalAmount,
                        computedSubtotal: activeInvoice.computedSubtotal,
                        expectedTotal: activeInvoice.expectedTotal,
                        decision: activeInvoice.manualOverride || activeInvoice.decision,
                        confidenceScores: activeInvoice.confidenceScores,
                        lineItems: activeInvoice.lineItems,
                        anomalies: activeInvoice.anomalies,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

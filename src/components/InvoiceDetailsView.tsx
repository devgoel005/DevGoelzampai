import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  FileText,
} from 'lucide-react';
import { DecisionStatus, InvoiceRecord, Language } from '../types/invoice';
import { t } from '../i18n/translations';
import { generateAuditCertificatePdf } from '../utils/pdfGenerator';
import { ForensicsPanel } from './ForensicsPanel';

interface InvoiceDetailsViewProps {
  invoices: InvoiceRecord[];
  activeInvoice: InvoiceRecord | null;
  language: Language;
  onSelectInvoiceId: (id: string) => void;
  onOpenInWorkbench: () => void;
}

export const InvoiceDetailsView: React.FC<InvoiceDetailsViewProps> = ({
  invoices,
  activeInvoice,
  language,
  onSelectInvoiceId,
  onOpenInWorkbench,
}) => {
  if (!activeInvoice) {
    return (
      <div className="max-w-[1440px] mx-auto p-12 text-center bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl space-y-3 animate-view-enter">
        <FileText className="w-8 h-8 mx-auto text-slate-400" />
        <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          {t(language, 'emptyLedgerTitle')}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t(language, 'emptyLedgerSub')}
        </p>
      </div>
    );
  }

  const effectiveDecision: DecisionStatus =
    activeInvoice.manualOverride || activeInvoice.decision;
  const variance = Number(
    (activeInvoice.totalAmount - activeInvoice.expectedTotal).toFixed(2)
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(activeInvoice, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeInvoice.invoiceNumber || 'invoice'}-details.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAuditPdf = async () => {
    const blob = await generateAuditCertificatePdf(activeInvoice);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeInvoice.invoiceNumber || 'invoice'}-audit-certificate.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderDecisionStatus = (status: DecisionStatus) => {
    if (status === 'APPROVE') {
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t(language, 'decisionApproved')}</span>
        </span>
      );
    }
    if (status === 'REVIEW') {
      return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t(language, 'decisionReview')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 dark:text-red-400">
        <XCircle className="w-4 h-4 shrink-0" />
        <span>{t(language, 'decisionRejected')}</span>
      </span>
    );
  };

  const confidenceRows: Array<{ label: string; score: number }> = [
    { label: t(language, 'confidenceOverall'), score: activeInvoice.confidenceScores.overall },
    { label: t(language, 'fieldVendor'), score: activeInvoice.confidenceScores.vendor },
    { label: t(language, 'colAmount'), score: activeInvoice.confidenceScores.amounts },
    { label: t(language, 'tabLineItems'), score: activeInvoice.confidenceScores.lineItems },
    { label: t(language, 'fieldTaxId'), score: activeInvoice.confidenceScores.taxId },
  ];

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 animate-view-enter">
      {/* Header + Invoice Selector Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {language === 'en' ? (
              <>
                Extracted invoice <em className="italic font-medium text-blue-600 dark:text-blue-400">details</em>
              </>
            ) : (
              t(language, 'breadcrumbDetails')
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t(language, 'detailsSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="sr-only" htmlFor="analyst-invoice-select">
            {t(language, 'selectInvoiceRecord')}
          </label>
          <select
            id="analyst-invoice-select"
            value={activeInvoice.id}
            onChange={(e) => onSelectInvoiceId(e.target.value)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1219] text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-xs"
          >
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoiceNumber} — {inv.vendorName} ({inv.currency}{' '}
                {inv.totalAmount.toLocaleString()})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1219] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(language, 'exportJson')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportAuditPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1219] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(language, 'exportAuditPdf')}</span>
          </button>

          <button
            type="button"
            onClick={onOpenInWorkbench}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <span>{t(language, 'navWorkbench')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Top 4-Column Key Extracted Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(language, 'fieldInvoiceNo')}
          </div>
          <div className="mt-1.5 font-numeric text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {activeInvoice.invoiceNumber || t(language, 'missingValue')}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {activeInvoice.fileName}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(language, 'fieldPoNo')}
          </div>
          <div className="mt-1.5 font-numeric text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {activeInvoice.poNumber || t(language, 'missingValue')}
          </div>
          <div className="mt-1.5 text-xs font-numeric text-slate-500 dark:text-slate-400 truncate">
            {activeInvoice.issueDate || '-'} · {activeInvoice.paymentTerms || 'Net 30'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(language, 'fieldTotal')}
          </div>
          <div className="mt-1.5 font-numeric text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {activeInvoice.currency}{' '}
            {activeInvoice.totalAmount.toLocaleString(undefined, {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </div>
          <div className="mt-1.5 text-xs font-numeric text-slate-500 dark:text-slate-400 truncate">
            {t(language, 'fieldTax')}: {activeInvoice.currency}{' '}
            {activeInvoice.taxAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-5 flex flex-col justify-between">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {t(language, 'colDecision')}
          </div>
          <div className="mt-1.5">{renderDecisionStatus(effectiveDecision)}</div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {language === 'hi'
              ? activeInvoice.decisionReasonHi
              : activeInvoice.decisionReasonEn}
          </div>
        </div>
      </div>

      {/* Main 12-Col Structured Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Structured Metadata, Counterparties & Financial Table */}
        <div className="lg:col-span-7 space-y-6">
          {/* Extracted Document & Counterparty Fields */}
          <section className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="space-y-2.5">
                <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t(language, 'vendorDetails')}
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
                  {[
                    [t(language, 'fieldVendor'), activeInvoice.vendorName],
                    [
                      t(language, 'fieldTaxId'),
                      activeInvoice.vendorTaxId || t(language, 'missingValue'),
                      true,
                    ],
                    [
                      t(language, 'fieldVendorEmail'),
                      activeInvoice.vendorEmail || t(language, 'missingValue'),
                    ],
                    [
                      t(language, 'fieldVendorAddress'),
                      activeInvoice.vendorAddress || t(language, 'missingValue'),
                    ],
                  ].map(([k, v, numeric], i) => (
                    <div key={i} className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400 shrink-0">{k}</dt>
                      <dd
                        className={`text-right text-slate-900 dark:text-slate-100 font-medium min-w-0 break-words ${
                          numeric ? 'font-numeric tracking-normal' : ''
                        }`}
                      >
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="space-y-2.5">
                <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t(language, 'invoiceMetadata')}
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
                  {[
                    [t(language, 'fieldInvoiceNo'), activeInvoice.invoiceNumber, true],
                    [
                      t(language, 'fieldPoNo'),
                      activeInvoice.poNumber || t(language, 'missingValue'),
                      true,
                    ],
                    [
                      t(language, 'fieldIssueDate'),
                      activeInvoice.issueDate || '-',
                      true,
                    ],
                    [t(language, 'fieldDueDate'), activeInvoice.dueDate || '-', true],
                    [t(language, 'fieldCategory'), activeInvoice.category],
                    [
                      t(language, 'fieldBuyer'),
                      activeInvoice.buyerName || t(language, 'missingValue'),
                    ],
                    [
                      t(language, 'fieldBuyerTaxId'),
                      activeInvoice.buyerTaxId || t(language, 'missingValue'),
                      true,
                    ],
                  ].map(([k, v, numeric], i) => (
                    <div key={i} className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400 shrink-0">{k}</dt>
                      <dd
                        className={`text-right text-slate-900 dark:text-slate-100 font-medium min-w-0 break-words ${
                          numeric ? 'font-numeric tracking-normal' : ''
                        }`}
                      >
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            {/* Financial Reconciliation Matrix */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t(language, 'financialSummary')}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border border-slate-200/80 dark:border-slate-800/80 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-950/40">
                {[
                  [t(language, 'fieldSubtotal'), activeInvoice.subtotal],
                  [t(language, 'fieldComputedSubtotal'), activeInvoice.computedSubtotal],
                  [t(language, 'fieldTax'), activeInvoice.taxAmount],
                  [t(language, 'fieldDiscount'), activeInvoice.discountAmount],
                  [t(language, 'fieldTotal'), activeInvoice.totalAmount],
                  [t(language, 'fieldExpectedTotal'), activeInvoice.expectedTotal],
                  [t(language, 'fieldVariance'), variance],
                ].map(([label, val], idx) => (
                  <div key={idx}>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
                    <div
                      className={`mt-1 font-numeric text-base font-semibold tracking-tight ${
                        label === t(language, 'fieldVariance') && Math.abs(Number(val)) > 1
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {activeInvoice.currency}{' '}
                      {Number(val).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Extracted Line Items Table */}
          <section className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(language, 'tabLineItems')}
              </h2>
              <span className="font-numeric text-xs font-medium text-slate-500 dark:text-slate-400">
                {activeInvoice.lineItems.length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-medium">{t(language, 'colDescription')}</th>
                    <th className="py-2.5 px-4 font-medium">{t(language, 'colHsn')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{t(language, 'colQty')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{t(language, 'colUnitPrice')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{t(language, 'colTaxPct')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{t(language, 'colLineTotal')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {activeInvoice.lineItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {item.description}
                      </td>
                      <td className="py-2.5 px-4 font-numeric text-slate-500 dark:text-slate-400">
                        {item.hsnOrSku || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric text-slate-700 dark:text-slate-300">
                        {item.quantity}
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric text-slate-700 dark:text-slate-300">
                        {item.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric text-slate-500 dark:text-slate-400">
                        {item.taxRatePercent ?? 0}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                        {item.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right 5 Columns: AI Image Forensics + OCR Field Confidence + Audit Summary */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'forensicsTitle')}
            </h2>
            <ForensicsPanel forensics={activeInvoice.forensics} language={language} />
          </section>

          <section className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'confidenceBreakdown')}
            </h2>
            <div className="space-y-3">
              {confidenceRows.map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="text-slate-600 dark:text-slate-400">{row.label}</span>
                    <span className="font-numeric font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {row.score}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, Math.max(0, row.score))}%` }}
                      className={`h-full rounded-full transition-all duration-500 ${
                        row.score >= 85
                          ? 'bg-emerald-600'
                          : row.score >= 65
                            ? 'bg-amber-500'
                            : 'bg-red-600'
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>

            {activeInvoice.auditNote && (
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t(language, 'voiceAuditNote')}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeInvoice.auditNote}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

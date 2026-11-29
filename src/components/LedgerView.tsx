import React, { useMemo, useState } from 'react';
import { Download, Search, CheckCircle2, AlertTriangle, XCircle, ArrowUpRight } from 'lucide-react';
import { DecisionStatus, InvoiceRecord, Language } from '../types/invoice';
import { t } from '../i18n/translations';

interface LedgerViewProps {
  invoices: InvoiceRecord[];
  language: Language;
  onInspectInvoice: (inv: InvoiceRecord) => void;
  onTriggerUpload: () => void;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (str.includes(',') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const LedgerView: React.FC<LedgerViewProps> = ({
  invoices,
  language,
  onInspectInvoice,
  onTriggerUpload,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | DecisionStatus>('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      const effectiveStatus = inv.manualOverride || inv.decision;
      if (statusFilter !== 'ALL' && effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.vendorName.toLowerCase().includes(q) ||
        (inv.poNumber || '').toLowerCase().includes(q) ||
        inv.category.toLowerCase().includes(q)
      );
    });
  }, [invoices, query, statusFilter]);

  const buildAuditCsvAndDownload = (records: InvoiceRecord[], filePrefix: string) => {
    const headers = [
      'RecordID',
      'Source',
      'SourceFile',
      'UploadedAt',
      'ProcessingMs',
      'InvoiceNumber',
      'VendorName',
      'VendorTaxId',
      'VendorAddress',
      'VendorEmail',
      'BuyerName',
      'BuyerTaxId',
      'PONumber',
      'IssueDate',
      'DueDate',
      'PaymentTerms',
      'Category',
      'Scope',
      'Currency',
      'Subtotal',
      'ComputedSubtotal',
      'TaxAmount',
      'DiscountAmount',
      'TotalAmount',
      'ExpectedTotal',
      'FxRateToINR',
      'ConvertedTotalINR',
      'ConfidenceOverall',
      'RuleChecksPassed',
      'RuleChecksFailed',
      'FailedRuleNames',
      'AnomaliesCount',
      'AutomatedDecision',
      'ManualOverride',
      'EffectiveDecision',
      'DecisionReason',
      'AuthenticityVerdict',
      'BillOriginType',
      'ImageQuality',
      'AuditorNote',
    ];

    const rows = records.map((inv) => {
      const passedCount = inv.ruleChecks.filter((r) => r.passed).length;
      const failedRules = inv.ruleChecks.filter((r) => !r.passed);
      const effectiveDecision = inv.manualOverride || inv.decision;
      const reason =
        language === 'hi' ? inv.decisionReasonHi : inv.decisionReasonEn;
      const scopeVal = inv.scope || (inv.currency !== 'INR' ? 'international' : 'national');
      const fxRate = inv.currency !== 'INR' ? inv.fxConversion?.exchangeRate || '' : 1;
      const totalInr =
        inv.currency !== 'INR'
          ? inv.fxConversion?.convertedTotalInr || ''
          : inv.totalAmount;

      return [
        inv.id,
        inv.source,
        inv.fileName,
        inv.uploadedAt,
        inv.processingMs,
        inv.invoiceNumber,
        inv.vendorName,
        inv.vendorTaxId,
        inv.vendorAddress,
        inv.vendorEmail,
        inv.buyerName,
        inv.buyerTaxId,
        inv.poNumber,
        inv.issueDate,
        inv.dueDate,
        inv.paymentTerms,
        inv.category,
        scopeVal,
        inv.currency,
        inv.subtotal,
        inv.computedSubtotal,
        inv.taxAmount,
        inv.discountAmount,
        inv.totalAmount,
        inv.expectedTotal,
        fxRate,
        totalInr,
        inv.confidenceScores.overall,
        passedCount,
        failedRules.length,
        failedRules.map((r) => r.nameEn).join('; '),
        inv.anomalies.length,
        inv.decision,
        inv.manualOverride || '',
        effectiveDecision,
        reason,
        inv.forensics?.authenticityVerdict || '',
        inv.forensics?.billOriginType || '',
        inv.forensics?.imageQuality || '',
        inv.auditNote || '',
      ].map(escapeCsvCell);
    });

    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Global Export Data: exports ALL processed invoice records regardless of active filters
  const handleExportAllData = () => {
    buildAuditCsvAndDownload(invoices, 'veriledger-audit-export');
  };

  // Filtered CSV export when user narrows down rows
  const handleExportFilteredCsv = () => {
    buildAuditCsvAndDownload(filtered, 'veriledger-filtered-invoices');
  };

  const renderStatus = (status: DecisionStatus) => {
    if (status === 'APPROVE') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{t(language, 'decisionApproved')}</span>
        </span>
      );
    }
    if (status === 'REVIEW') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{t(language, 'decisionReview')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{t(language, 'decisionRejected')}</span>
      </span>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 animate-view-enter">
      {/* Editorial Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
          {language === 'en' ? (
            <>
              Processed <em className="italic font-medium text-blue-600 dark:text-blue-400">ledger</em>
            </>
          ) : (
            t(language, 'breadcrumbLedger')
          )}
        </h1>

        <button
          type="button"
          onClick={handleExportAllData}
          disabled={invoices.length === 0}
          title={t(language, 'exportDataTooltip')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold active:scale-[0.97] transition-all duration-200 whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t(language, 'exportData')}</span>
          <span className="font-mono text-[11px] opacity-80 tabular-nums">({invoices.length})</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(language, 'searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1219] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 self-start">
            {(
              [
                ['ALL', t(language, 'filterAll')],
                ['APPROVE', t(language, 'filterApproved')],
                ['REVIEW', t(language, 'filterReview')],
                ['REJECT', t(language, 'filterRejected')],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all duration-200 ease-editorial whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length !== invoices.length && (
          <button
            type="button"
            onClick={handleExportFilteredCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0E1219] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 active:scale-[0.97] transition-all duration-200 whitespace-nowrap self-start md:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {t(language, 'exportCsv')} ({filtered.length})
            </span>
          </button>
        )}
      </div>

      {/* High-Density Data Table */}
      <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'emptyLedgerTitle')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {t(language, 'emptyLedgerSub')}
            </p>
            <button
              type="button"
              onClick={onTriggerUpload}
              className="mt-2 inline-flex items-center px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold active:scale-[0.97] transition-all"
            >
              {t(language, 'uploadPdf')}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">{t(language, 'colInvoice')}</th>
                  <th className="py-3 px-4 font-medium">{t(language, 'colVendor')}</th>
                  <th className="py-3 px-4 font-medium">{t(language, 'colDate')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(language, 'colAmount')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(language, 'colConfidence')}</th>
                  <th className="py-3 px-4 font-medium">{t(language, 'colDecision')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(language, 'colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filtered.map((inv) => {
                  const effective = inv.manualOverride || inv.decision;
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onInspectInvoice(inv)}
                      className="h-12 hover:bg-slate-50/90 dark:hover:bg-slate-800/40 cursor-pointer transition-colors group"
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {inv.vendorName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {inv.category} · {inv.poNumber || t(language, 'missingValue')}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {inv.issueDate || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <div>
                          {inv.currency} {inv.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </div>
                        {inv.currency !== 'INR' && inv.fxConversion?.convertedTotalInr && (
                          <div className="text-[10px] font-normal text-teal-700 dark:text-teal-400">
                            INR {inv.fxConversion.convertedTotalInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {inv.confidenceScores.overall}%
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">{renderStatus(effective)}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium group-hover:translate-x-0.5 transition-transform duration-200 ease-editorial">
                          <span>{t(language, 'openInWorkbench')}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  Globe2,
  RefreshCw,
  Upload,
  FileText,
  ExternalLink,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
} from 'lucide-react';
import {
  DecisionStatus,
  FxRatesSnapshot,
  InvoiceRecord,
  Language,
} from '../types/invoice';
import { t } from '../i18n/translations';
import { SAMPLE_FIXTURES, SampleFixtureSpec } from '../utils/pdfGenerator';
import { getInrEquivalent, getInvoiceScope } from './DashboardView';

interface InternationalViewProps {
  invoices: InvoiceRecord[];
  activeInvoiceId: string;
  onSelectInvoiceId: (id: string) => void;
  language: Language;
  fxRates: FxRatesSnapshot | null;
  fxLoading: boolean;
  fxError: string | null;
  onRefreshFx: () => void;
  onUploadFile: (file: File) => void;
  onRunSampleFixture: (fixture: SampleFixtureSpec) => void;
  onOpenInWorkbench: (inv: InvoiceRecord) => void;
  onOpenDetails: (inv: InvoiceRecord) => void;
  isAnalyzing: boolean;
  errorMsg: string | null;
  onDismissError?: () => void;
}

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'SGD', 'AED', 'AUD', 'CAD', 'JPY'];

export const InternationalView: React.FC<InternationalViewProps> = ({
  invoices,
  activeInvoiceId,
  onSelectInvoiceId,
  language,
  fxRates,
  fxLoading,
  fxError,
  onRefreshFx,
  onUploadFile,
  onRunSampleFixture,
  onOpenInWorkbench,
  onOpenDetails,
  isAnalyzing,
  errorMsg,
  onDismissError,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [calcCurrency, setCalcCurrency] = useState('USD');
  const [calcAmount, setCalcAmount] = useState('1000');
  const intlFileRef = useRef<HTMLInputElement | null>(null);

  const internationalInvoices = useMemo(
    () => invoices.filter((inv) => getInvoiceScope(inv) === 'international'),
    [invoices]
  );

  const selectedInvoice = useMemo(
    () =>
      internationalInvoices.find((inv) => inv.id === activeInvoiceId) ||
      internationalInvoices[0] ||
      null,
    [internationalInvoices, activeInvoiceId]
  );

  const internationalFixtures = useMemo(
    () => SAMPLE_FIXTURES.filter((f) => f.scope === 'international'),
    []
  );

  const usdRate = fxRates?.rates?.USD;
  const activeCalcRate = fxRates?.rates?.[calcCurrency] || 0;
  const numericAmount = Number(calcAmount) || 0;
  const convertedCalcInr = activeCalcRate > 0 ? numericAmount * activeCalcRate : 0;

  const selectedFx = selectedInvoice
    ? getInrEquivalent(selectedInvoice, fxRates)
    : null;

  const renderStatus = (status: DecisionStatus) => {
    if (status === 'APPROVE') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{t(language, 'decisionApproved')}</span>
        </span>
      );
    }
    if (status === 'REVIEW') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{t(language, 'decisionReview')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{t(language, 'decisionRejected')}</span>
      </span>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 animate-view-enter">
      <input
        ref={intlFileRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={(e) => {
          if (e.target.files?.[0]) onUploadFile(e.target.files[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Editorial Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {language === 'en' ? (
              <>
                International <em className="italic font-medium text-teal-700 dark:text-teal-300">multi-currency &amp; FX</em> hub
              </>
            ) : (
              t(language, 'intlTitle')
            )}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            {t(language, 'intlSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshFx}
          disabled={fxLoading}
          className="ios-press inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-teal-300/80 dark:border-teal-700/70 bg-white dark:bg-[#0B1726] text-xs font-semibold text-teal-900 dark:text-teal-200 hover:border-teal-500 disabled:opacity-60 self-start lg:self-auto whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-teal-700 dark:text-teal-300 ${fxLoading ? 'animate-spin' : ''}`} />
          <span>{fxLoading ? t(language, 'intlFetchingFx') : t(language, 'intlRefreshFx')}</span>
        </button>
      </div>

      {/* Live Google FX Conversion Bar + Multi-Currency Converter */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 7 Cols: Live Google USD -> INR + Multi-Currency Ticker */}
        <div className="lg:col-span-7 bg-gradient-to-br from-[#0F2A3F] via-[#10384C] to-[#0D4D58] dark:from-[#081A2B] dark:via-[#0B243A] dark:to-[#0A3442] text-white rounded-2xl border border-teal-700/40 p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium text-teal-200">
                <Globe2 className="w-4 h-4 shrink-0" />
                <span>{t(language, 'intlLiveFxTitle')}</span>
              </div>
              <div className="font-numeric text-3xl sm:text-4xl font-bold tracking-tight">
                {usdRate ? `1 USD = ₹${usdRate.toFixed(2)} INR` : fxLoading ? '...' : 'Google FX'}
              </div>
              {fxRates?.fetchedAt && (
                <div className="text-[11px] font-numeric text-teal-100/75">
                  {t(language, 'intlRateUpdated')} · {new Date(fxRates.fetchedAt).toLocaleTimeString()}
                </div>
              )}
            </div>

            {fxRates?.sources && fxRates.sources.length > 0 && (
              <div className="space-y-1 text-right max-w-xs">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-200/80">
                  {t(language, 'groundedSources')}
                </div>
                {fxRates.sources.slice(0, 2).map((src, idx) => (
                  <a
                    key={idx}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-end gap-1 text-[11px] text-teal-100 hover:text-white underline truncate"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {fxError && (
            <div className="text-xs text-amber-200 bg-amber-950/50 border border-amber-500/40 rounded-lg px-3 py-2">
              {fxError}
            </div>
          )}

          {/* Live Cross-Currency Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-white/15">
            {SUPPORTED_CURRENCIES.map((code) => {
              const rate = fxRates?.rates?.[code];
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCalcCurrency(code)}
                  className={`ios-press text-left px-3 py-2 rounded-xl border transition-colors ${
                    calcCurrency === code
                      ? 'bg-white/18 border-teal-300/70'
                      : 'bg-white/6 border-white/10 hover:bg-white/12'
                  }`}
                >
                  <div className="text-[10px] font-semibold text-teal-200">{code} / INR</div>
                  <div className="font-numeric text-sm font-bold text-white mt-0.5">
                    {rate ? `₹${rate.toFixed(2)}` : '—'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 5 Cols: Interactive Multi-Currency -> INR Converter */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0B1726] border border-indigo-200/80 dark:border-teal-900/60 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'intlConverterTitle')}
            </h2>
            <ArrowRightLeft className="w-4 h-4 text-teal-700 dark:text-teal-300" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t(language, 'intlOriginalCurrency')}
              </label>
              <select
                value={calcCurrency}
                onChange={(e) => setCalcCurrency(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t(language, 'intlConverterAmount')}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={calcAmount}
                onChange={(e) => setCalcAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 font-numeric text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70">
            <div className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
              {t(language, 'intlConverterResult')}
            </div>
            <div className="mt-1 font-numeric text-2xl font-bold text-slate-900 dark:text-white">
              {activeCalcRate > 0
                ? `INR ${convertedCalcInr.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}`
                : '—'}
            </div>
            <div className="mt-1 text-[11px] font-numeric text-teal-800/80 dark:text-teal-300/80">
              {activeCalcRate > 0
                ? `1 ${calcCurrency} = ₹${activeCalcRate.toFixed(4)} INR`
                : t(language, 'intlFetchingFx')}
            </div>
          </div>
        </div>
      </section>

      {/* International Multi-Currency Upload + USD/EUR Fixtures */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files?.[0]) onUploadFile(e.dataTransfer.files[0]);
        }}
        className={`ios-card rounded-2xl border p-5 sm:p-6 bg-white dark:bg-[#0B1726] ${
          dragActive
            ? 'border-teal-600 bg-teal-50/40 dark:bg-teal-950/20 scale-[0.995]'
            : 'border-indigo-200/80 dark:border-teal-900/60'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'intlDropTitle')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t(language, 'intlDropSub')}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => intlFileRef.current?.click()}
                className="ios-press inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-60 whitespace-nowrap"
              >
                {isAnalyzing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{t(language, 'intlUploadBtn')}</span>
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t(language, 'intlSamplesTitle')}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 gap-2">
            {internationalFixtures.map((fixture) => (
              <button
                key={fixture.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => onRunSampleFixture(fixture)}
                className="ios-press flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-indigo-200/80 dark:border-teal-900/60 bg-slate-50/70 dark:bg-slate-900/70 hover:border-teal-600 text-left text-xs disabled:opacity-50"
              >
                <span className="flex items-center gap-2 min-w-0 font-medium text-slate-800 dark:text-slate-200">
                  <FileText className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300 shrink-0" />
                  <span className="truncate">
                    {language === 'hi' ? fixture.labelHi : fixture.labelEn}
                  </span>
                </span>
                <span className="font-numeric text-[11px] font-semibold text-teal-700 dark:text-teal-300 shrink-0">
                  {language === 'hi' ? fixture.tagHi : fixture.tagEn}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 flex items-start justify-between gap-3 text-xs text-red-800 dark:text-red-300"
        >
          <span>{errorMsg}</span>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Dual-Currency Queue + Detailed USD/FX -> INR Inspector */}
      {internationalInvoices.length === 0 ? (
        <div className="bg-white dark:bg-[#0B1726] border border-indigo-200/80 dark:border-teal-900/60 rounded-2xl p-12 text-center space-y-2">
          <Globe2 className="w-8 h-8 mx-auto text-teal-600 dark:text-teal-400" />
          <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t(language, 'intlEmptyTitle')}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(language, 'intlEmptySub')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 4 Cols: International Queue */}
          <div className="lg:col-span-4 bg-white dark:bg-[#0B1726] border border-indigo-200/80 dark:border-teal-900/60 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-indigo-100 dark:border-teal-900/60 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t(language, 'intlQueueTitle')}
              </h2>
              <span className="font-numeric text-xs font-semibold text-teal-700 dark:text-teal-300">
                {internationalInvoices.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {internationalInvoices.map((inv) => {
                const active = selectedInvoice?.id === inv.id;
                const fx = getInrEquivalent(inv, fxRates);
                const eff = inv.manualOverride || inv.decision;

                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onSelectInvoiceId(inv.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      active
                        ? 'bg-teal-50/80 dark:bg-teal-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-numeric text-xs font-bold text-slate-900 dark:text-slate-100">
                        {inv.invoiceNumber}
                      </span>
                      <span className="font-numeric text-xs font-semibold text-teal-700 dark:text-teal-300">
                        {inv.currency} {inv.totalAmount.toLocaleString()}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate mt-1">
                      {inv.vendorName}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px]">
                      <span className="font-numeric text-slate-500 dark:text-slate-400">
                        INR {fx.amountInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </span>
                      {renderStatus(eff)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 8 Cols: Selected International Invoice Dual-Currency Breakdown */}
          {selectedInvoice && selectedFx && (
            <div className="lg:col-span-8 bg-white dark:bg-[#0B1726] border border-indigo-200/80 dark:border-teal-900/60 rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-800/80">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-numeric text-lg font-bold text-slate-900 dark:text-slate-100">
                      {selectedInvoice.invoiceNumber}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    {renderStatus(selectedInvoice.manualOverride || selectedInvoice.decision)}
                  </div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200 mt-1">
                    {selectedInvoice.vendorName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedInvoice.vendorAddress || t(language, 'missingValue')} ·{' '}
                    <span className="font-numeric">{selectedInvoice.vendorTaxId || t(language, 'missingValue')}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenDetails(selectedInvoice)}
                    className="ios-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <span>{t(language, 'navDetails')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInWorkbench(selectedInvoice)}
                    className="ios-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold"
                  >
                    <span>{t(language, 'openInWorkbench')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Dual-Currency Conversion Matrix */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t(language, 'intlConvertedSummary')}
                  </h3>
                  <span className="font-numeric text-xs font-semibold text-teal-700 dark:text-teal-300">
                    {t(language, 'intlAppliedRate')}: 1 {selectedInvoice.currency} = ₹{selectedFx.rateUsed.toFixed(4)} INR
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 p-4 rounded-xl bg-teal-50/50 dark:bg-teal-950/25 border border-teal-200/70 dark:border-teal-900/60">
                  {[
                    {
                      label: t(language, 'fieldSubtotal'),
                      orig: selectedInvoice.subtotal,
                      inr:
                        selectedInvoice.fxConversion?.convertedSubtotalInr ??
                        selectedInvoice.subtotal * selectedFx.rateUsed,
                    },
                    {
                      label: t(language, 'fieldTax'),
                      orig: selectedInvoice.taxAmount,
                      inr:
                        selectedInvoice.fxConversion?.convertedTaxInr ??
                        selectedInvoice.taxAmount * selectedFx.rateUsed,
                    },
                    {
                      label: t(language, 'fieldDiscount'),
                      orig: selectedInvoice.discountAmount,
                      inr:
                        selectedInvoice.fxConversion?.convertedDiscountInr ??
                        selectedInvoice.discountAmount * selectedFx.rateUsed,
                    },
                    {
                      label: t(language, 'fieldTotal'),
                      orig: selectedInvoice.totalAmount,
                      inr: selectedFx.amountInr,
                    },
                  ].map((cell) => (
                    <div key={cell.label} className="space-y-1">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {cell.label}
                      </div>
                      <div className="font-numeric text-sm font-semibold text-slate-700 dark:text-slate-300">
                        {selectedInvoice.currency}{' '}
                        {cell.orig.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                      <div className="font-numeric text-base font-bold text-teal-800 dark:text-teal-300">
                        INR{' '}
                        {cell.inr.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Line Items with Original + Converted INR */}
              <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800/80 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/50 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3 font-medium">{t(language, 'colDescription')}</th>
                      <th className="py-2.5 px-3 font-medium text-right">{t(language, 'colQty')}</th>
                      <th className="py-2.5 px-3 font-medium text-right">
                        {t(language, 'intlOriginalCurrency')} ({selectedInvoice.currency})
                      </th>
                      <th className="py-2.5 px-3 font-medium text-right">
                        {t(language, 'intlInrEquivalent')} (INR)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {selectedInvoice.lineItems.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                          {item.description}
                        </td>
                        <td className="py-2.5 px-3 text-right font-numeric text-slate-600 dark:text-slate-400">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 px-3 text-right font-numeric font-medium text-slate-800 dark:text-slate-200">
                          {selectedInvoice.currency}{' '}
                          {item.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-numeric font-semibold text-teal-800 dark:text-teal-300">
                          INR{' '}
                          {(item.lineTotal * selectedFx.rateUsed).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {language === 'hi' ? selectedInvoice.summaryHi : selectedInvoice.summaryEn}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

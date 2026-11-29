import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Globe2,
  Landmark,
  Search,
  RefreshCw,
} from 'lucide-react';
import {
  DecisionStatus,
  FxRatesSnapshot,
  InvoiceRecord,
  InvoiceScope,
  Language,
} from '../types/invoice';
import { t } from '../i18n/translations';

interface DashboardViewProps {
  invoices: InvoiceRecord[];
  language: Language;
  fxRates: FxRatesSnapshot | null;
  fxLoading: boolean;
  onRefreshFx: () => void;
  onInspectInvoice: (inv: InvoiceRecord) => void;
  onOpenScopeWorkspace: (scope: InvoiceScope) => void;
}

export function getInvoiceScope(inv: InvoiceRecord): InvoiceScope {
  if (inv.scope === 'international' || inv.scope === 'national') {
    return inv.scope;
  }
  return (inv.currency || 'INR').toUpperCase() !== 'INR' ? 'international' : 'national';
}

export function getInrEquivalent(
  inv: InvoiceRecord,
  fxRates: FxRatesSnapshot | null
): { amountInr: number; rateUsed: number; isLiveEstimated: boolean } {
  const curr = (inv.currency || 'INR').toUpperCase();
  if (curr === 'INR') {
    return { amountInr: inv.totalAmount, rateUsed: 1, isLiveEstimated: false };
  }
  if (inv.fxConversion?.convertedTotalInr && inv.fxConversion.exchangeRate > 0) {
    return {
      amountInr: inv.fxConversion.convertedTotalInr,
      rateUsed: inv.fxConversion.exchangeRate,
      isLiveEstimated: false,
    };
  }
  const liveRate = fxRates?.rates?.[curr];
  if (liveRate && liveRate > 0) {
    return {
      amountInr: Number((inv.totalAmount * liveRate).toFixed(2)),
      rateUsed: liveRate,
      isLiveEstimated: true,
    };
  }
  return { amountInr: inv.totalAmount, rateUsed: 1, isLiveEstimated: false };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  invoices,
  language,
  fxRates,
  fxLoading,
  onRefreshFx,
  onInspectInvoice,
  onOpenScopeWorkspace,
}) => {
  const [scopeFilter, setScopeFilter] = useState<'ALL' | InvoiceScope>('ALL');
  const [query, setQuery] = useState('');

  const summary = useMemo(() => {
    let nationalCount = 0;
    let nationalInr = 0;
    let intlCount = 0;
    let intlInr = 0;
    let approved = 0;
    let review = 0;
    let rejected = 0;
    const intlCurrencies = new Set<string>();

    for (const inv of invoices) {
      const sc = getInvoiceScope(inv);
      const { amountInr } = getInrEquivalent(inv, fxRates);
      const st = inv.manualOverride || inv.decision;
      if (st === 'APPROVE') approved += 1;
      else if (st === 'REVIEW') review += 1;
      else rejected += 1;

      if (sc === 'international') {
        intlCount += 1;
        intlInr += amountInr;
        intlCurrencies.add((inv.currency || 'USD').toUpperCase());
      } else {
        nationalCount += 1;
        nationalInr += amountInr;
      }
    }

    const combinedInr = nationalInr + intlInr;
    const nationalPct = combinedInr > 0 ? Math.round((nationalInr / combinedInr) * 100) : 0;
    const intlPct = combinedInr > 0 ? Math.max(0, 100 - nationalPct) : 0;

    return {
      nationalCount,
      nationalInr,
      intlCount,
      intlInr,
      combinedInr,
      nationalPct,
      intlPct,
      approved,
      review,
      rejected,
      intlCurrencies: Array.from(intlCurrencies),
    };
  }, [invoices, fxRates]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      const sc = getInvoiceScope(inv);
      if (scopeFilter !== 'ALL' && sc !== scopeFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.vendorName.toLowerCase().includes(q) ||
        inv.currency.toLowerCase().includes(q) ||
        (inv.poNumber || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, scopeFilter, query]);

  const usdRate = fxRates?.rates?.USD;

  const renderDecision = (status: DecisionStatus) => {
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
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {language === 'en' ? (
              <>
                Unified <em className="italic font-medium text-blue-600 dark:text-blue-400">National &amp; International</em> dashboard
              </>
            ) : (
              t(language, 'dashTitle')
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t(language, 'dashSubtitle')}
          </p>
        </div>

        {/* Live USD -> INR Google FX Rate Summary & Quick Scope Jump */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefreshFx}
            disabled={fxLoading}
            className="ios-press inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/40 text-xs font-medium text-teal-900 dark:text-teal-200 hover:bg-teal-100/70 dark:hover:bg-teal-900/50 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-teal-700 dark:text-teal-400 ${fxLoading ? 'animate-spin' : ''}`} />
            <span className="font-numeric font-semibold">
              {usdRate
                ? `1 USD = ₹${usdRate.toFixed(2)} INR`
                : fxLoading
                  ? t(language, 'intlFetchingFx')
                  : 'Google FX'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenScopeWorkspace('national')}
            className="ios-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1219] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-blue-500 whitespace-nowrap"
          >
            <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{t(language, 'scopeNational')}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenScopeWorkspace('international')}
            className="ios-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>{t(language, 'scopeInternational')}</span>
          </button>
        </div>
      </div>

      {/* 4-Column Combined KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="ios-card bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'dashCombinedSpend')}
          </div>
          <div className="mt-2 font-numeric text-2xl font-bold text-slate-900 dark:text-slate-100">
            INR {summary.combinedInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs font-numeric text-slate-500 dark:text-slate-400">
            {invoices.length} {language === 'hi' ? 'कुल चालान' : 'total invoices'} · {summary.nationalCount} IN · {summary.intlCount} FX
          </div>
        </div>

        <div className="ios-card bg-white dark:bg-[#0E1219] border border-blue-200/80 dark:border-blue-900/50 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-blue-700 dark:text-blue-400">
            <span>{t(language, 'dashNationalSpend')}</span>
            <Landmark className="w-3.5 h-3.5" />
          </div>
          <div className="mt-2 font-numeric text-2xl font-bold text-slate-900 dark:text-slate-100">
            INR {summary.nationalInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs font-numeric text-slate-500 dark:text-slate-400">
            {summary.nationalCount} {language === 'hi' ? 'घरेलू बिल' : 'domestic bills'} · {summary.nationalPct}%
          </div>
        </div>

        <div className="ios-card bg-teal-50/45 dark:bg-[#0B1726] border border-teal-200/90 dark:border-teal-800/70 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-teal-800 dark:text-teal-300">
            <span>{t(language, 'dashInternationalSpend')}</span>
            <Globe2 className="w-3.5 h-3.5" />
          </div>
          <div className="mt-2 font-numeric text-2xl font-bold text-slate-900 dark:text-slate-100">
            INR {summary.intlInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs font-numeric text-teal-800/80 dark:text-teal-300/80">
            {summary.intlCount} {language === 'hi' ? 'अंतर्राष्ट्रीय बिल' : 'cross-border bills'} ·{' '}
            {summary.intlCurrencies.length > 0 ? summary.intlCurrencies.join(', ') : 'USD'}
          </div>
        </div>

        <div className="ios-card bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t(language, 'kpiAutoRate')}
          </div>
          <div className="mt-2 font-numeric text-2xl font-bold text-slate-900 dark:text-slate-100">
            {invoices.length ? Math.round((summary.approved / invoices.length) * 100) : 0}%
          </div>
          <div className="mt-1 text-xs font-numeric text-slate-500 dark:text-slate-400">
            {summary.approved} {t(language, 'filterApproved')} · {summary.review} {t(language, 'filterReview')} · {summary.rejected} {t(language, 'filterRejected')}
          </div>
        </div>
      </div>

      {/* National vs International Split Distribution Bar */}
      <section className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t(language, 'dashSplitTitle')}
          </h2>
          <div className="flex items-center gap-5 text-xs font-numeric">
            <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
              {t(language, 'scopeNational')} ({summary.nationalPct}%)
            </span>
            <span className="inline-flex items-center gap-2 text-teal-800 dark:text-teal-300">
              <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 dark:bg-teal-400" />
              {t(language, 'scopeInternational')} ({summary.intlPct}%)
            </span>
          </div>
        </div>
        <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
          <div
            style={{ width: `${summary.nationalPct}%` }}
            className="h-full bg-blue-600 transition-all duration-700 ease-ios"
          />
          <div
            style={{ width: `${summary.intlPct}%` }}
            className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-700 ease-ios"
          />
        </div>
      </section>

      {/* Unified All-Bills Filter & Combined Table */}
      <section className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* iOS-Style Segmented Scope Control */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 self-start">
            {(
              [
                ['ALL', `${t(language, 'dashScopeAll')} (${invoices.length})`],
                ['national', `${t(language, 'dashScopeNational')} (${summary.nationalCount})`],
                ['international', `${t(language, 'dashScopeInternational')} (${summary.intlCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScopeFilter(key)}
                className={`ios-press px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  scopeFilter === key
                    ? key === 'international'
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(language, 'searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'emptyLedgerTitle')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(language, 'emptyLedgerSub')}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">{t(language, 'colInvoice')}</th>
                  <th className="py-3 px-4 font-medium">{t(language, 'dashColScope')}</th>
                  <th className="py-3 px-4 font-medium">{t(language, 'colVendor')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(language, 'dashColOriginal')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(language, 'dashColInrEq')}</th>
                  <th className="py-3 px-4 font-medium">{t(language, 'colDecision')}</th>
                  <th className="py-3 px-4 font-medium text-right">{t(language, 'colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filtered.map((inv) => {
                  const sc = getInvoiceScope(inv);
                  const { amountInr, rateUsed } = getInrEquivalent(inv, fxRates);
                  const effective = inv.manualOverride || inv.decision;
                  const isIntl = sc === 'international';

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onInspectInvoice(inv)}
                      className={`h-12 cursor-pointer transition-colors group ${
                        isIntl
                          ? 'bg-teal-50/25 dark:bg-teal-950/15 hover:bg-teal-50/70 dark:hover:bg-teal-950/35'
                          : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-numeric font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {isIntl ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-teal-700 dark:text-teal-300">
                            <Globe2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {t(language, 'dashScopeInternational')} · {inv.currency}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-blue-700 dark:text-blue-400">
                            <Landmark className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {t(language, 'dashScopeNational')} · INR
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {inv.vendorName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-numeric">
                          {inv.issueDate || '-'} · {inv.poNumber || t(language, 'missingValue')}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {inv.currency}{' '}
                        {inv.totalAmount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-numeric font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <div>
                          INR{' '}
                          {amountInr.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                        {isIntl && rateUsed > 1 && (
                          <div className="text-[10px] font-normal text-teal-700 dark:text-teal-400">
                            @ ₹{rateUsed.toFixed(2)}/{inv.currency}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {renderDecision(effective)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium group-hover:translate-x-0.5 transition-transform duration-200 ease-ios">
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
      </section>
    </div>
  );
};

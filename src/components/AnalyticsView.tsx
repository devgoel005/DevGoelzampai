import React, { useMemo, useState } from 'react';
import { InvoiceRecord, Language } from '../types/invoice';
import { t } from '../i18n/translations';

interface AnalyticsViewProps {
  invoices: InvoiceRecord[];
  language: Language;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ invoices, language }) => {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  const getInrAmt = (inv: InvoiceRecord) =>
    inv.currency !== 'INR' && inv.fxConversion?.convertedTotalInr
      ? inv.fxConversion.convertedTotalInr
      : inv.totalAmount;

  const metrics = useMemo(() => {
    const totalVolume = invoices.reduce((sum, i) => sum + getInrAmt(i), 0);
    const approved = invoices.filter((i) => (i.manualOverride || i.decision) === 'APPROVE');
    const review = invoices.filter((i) => (i.manualOverride || i.decision) === 'REVIEW');
    const rejected = invoices.filter((i) => (i.manualOverride || i.decision) === 'REJECT');
    const autoRate = invoices.length ? Math.round((approved.length / invoices.length) * 100) : 0;
    const avgConf = invoices.length
      ? (invoices.reduce((s, i) => s + i.confidenceScores.overall, 0) / invoices.length).toFixed(1)
      : '0.0';

    return {
      totalVolume,
      approvedCount: approved.length,
      reviewCount: review.length,
      rejectedCount: rejected.length,
      autoRate,
      avgConf,
      exceptionsCount: review.length + rejected.length,
    };
  }, [invoices]);

  const monthlyData = useMemo(() => {
    const map = new Map<
      string,
      { month: string; approved: number; review: number; rejected: number; total: number }
    >();
    for (const inv of invoices) {
      const m = (inv.issueDate || inv.uploadedAt).slice(0, 7) || '2026-11';
      const entry = map.get(m) || { month: m, approved: 0, review: 0, rejected: 0, total: 0 };
      const st = inv.manualOverride || inv.decision;
      const inrVal = getInrAmt(inv);
      if (st === 'APPROVE') entry.approved += inrVal;
      else if (st === 'REVIEW') entry.review += inrVal;
      else entry.rejected += inrVal;
      entry.total += inrVal;
      map.set(m, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [invoices]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices) {
      map.set(inv.category, (map.get(inv.category) || 0) + getInrAmt(inv));
    }
    return Array.from(map.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [invoices]);

  const ruleStats = useMemo(() => {
    const map = new Map<string, { nameEn: string; nameHi: string; failed: number; total: number }>();
    for (const inv of invoices) {
      for (const r of inv.ruleChecks) {
        const cur = map.get(r.id) || { nameEn: r.nameEn, nameHi: r.nameHi, failed: 0, total: 0 };
        cur.total += 1;
        if (!r.passed) cur.failed += 1;
        map.set(r.id, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.failed - a.failed);
  }, [invoices]);

  const maxMonthly = Math.max(1, ...monthlyData.map((d) => d.total));
  const maxCategory = Math.max(1, ...categoryData.map((c) => c.amount));

  const totalCount = Math.max(1, invoices.length);
  const slices = [
    {
      key: 'APPROVE',
      label: t(language, 'decisionApproved'),
      count: metrics.approvedCount,
      color: '#16A34A',
    },
    {
      key: 'REVIEW',
      label: t(language, 'decisionReview'),
      count: metrics.reviewCount,
      color: '#D97706',
    },
    {
      key: 'REJECT',
      label: t(language, 'decisionRejected'),
      count: metrics.rejectedCount,
      color: '#DC2626',
    },
  ];
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 animate-view-enter">
      {/* Editorial Title */}
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
          {language === 'en' ? (
            <>
              Spend &amp; decision <em className="italic font-medium text-blue-600 dark:text-blue-400">analytics</em>
            </>
          ) : (
            t(language, 'breadcrumbAnalytics')
          )}
        </h1>
      </div>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: t(language, 'kpiVolume'),
            value: `INR ${metrics.totalVolume.toLocaleString()}`,
            sub: `${invoices.length} ${language === 'hi' ? 'संसाधित दस्तावेज़' : 'documents processed'}`,
          },
          {
            label: t(language, 'kpiAutoRate'),
            value: `${metrics.autoRate}%`,
            sub: `${metrics.approvedCount} / ${invoices.length} ${t(language, 'decisionApproved').toLowerCase()}`,
          },
          {
            label: t(language, 'kpiAvgConfidence'),
            value: `${metrics.avgConf}%`,
            sub: language === 'hi' ? 'मल्टीमॉडल फ़ील्ड सटीकता' : 'Multimodal field accuracy',
          },
          {
            label: t(language, 'kpiFlagged'),
            value: `${metrics.exceptionsCount}`,
            sub: `${metrics.reviewCount} ${t(language, 'filterReview').toLowerCase()} · ${metrics.rejectedCount} ${t(language, 'filterRejected').toLowerCase()}`,
          },
        ].map((kpi, idx) => (
          <div
            key={idx}
            className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-5 transition-transform duration-300 ease-editorial hover:-translate-y-0.5"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {kpi.label}
            </div>
            <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpi.value}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Stacked Monthly Bar Chart */}
        <div className="lg:col-span-8 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'chartMonthlyTitle')}
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                {t(language, 'filterApproved')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                {t(language, 'filterReview')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-600" />
                {t(language, 'filterRejected')}
              </span>
            </div>
          </div>

          <div className="h-64 flex items-end gap-4 sm:gap-8 pt-6 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
            {monthlyData.map((d) => {
              const appH = Math.round((d.approved / maxMonthly) * 180);
              const revH = Math.round((d.review / maxMonthly) * 180);
              const rejH = Math.round((d.rejected / maxMonthly) * 180);
              const isHovered = hoveredMonth === d.month;

              return (
                <div
                  key={d.month}
                  onMouseEnter={() => setHoveredMonth(d.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  className="flex-1 flex flex-col items-center justify-end h-full relative group"
                >
                  {isHovered && (
                    <div className="absolute -top-2 z-10 px-2.5 py-1.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-mono tabular-nums whitespace-nowrap shadow-md">
                      {d.month}: INR {d.total.toLocaleString()}
                    </div>
                  )}
                  <div className="w-full max-w-[54px] flex flex-col-reverse rounded-t-md overflow-hidden transition-transform duration-300 ease-editorial group-hover:scale-[1.03]">
                    {appH > 0 && <div style={{ height: `${appH}px` }} className="bg-emerald-600 w-full transition-all duration-500" />}
                    {revH > 0 && <div style={{ height: `${revH}px` }} className="bg-amber-500 w-full transition-all duration-500" />}
                    {rejH > 0 && <div style={{ height: `${rejH}px` }} className="bg-red-600 w-full transition-all duration-500" />}
                  </div>
                  <div className="mt-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {d.month}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Decision Distribution Donut */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 flex flex-col justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
            {t(language, 'chartBreakdownTitle')}
          </h2>

          <div className="flex items-center justify-center my-2 relative">
            <svg width="156" height="156" viewBox="0 0 156 156" className="-rotate-90">
              {slices.map((slice) => {
                const pct = slice.count / totalCount;
                const dashArray = `${pct * circumference} ${circumference}`;
                const dashOffset = -cumulativePct * circumference;
                cumulativePct += pct;
                return (
                  <circle
                    key={slice.key}
                    cx="78"
                    cy="78"
                    r={radius}
                    fill="transparent"
                    stroke={slice.color}
                    strokeWidth={hoveredSlice === slice.key ? 20 : 16}
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                    onMouseEnter={() => setHoveredSlice(slice.key)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    className="transition-all duration-300 ease-editorial cursor-pointer"
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {invoices.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'hi' ? 'कुल बिल' : 'Invoices'}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
            {slices.map((s) => (
              <div
                key={s.key}
                onMouseEnter={() => setHoveredSlice(s.key)}
                onMouseLeave={() => setHoveredSlice(null)}
                className="flex items-center justify-between cursor-default"
              >
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: s.color }} />
                  <span>{s.label}</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {s.count} ({Math.round((s.count / totalCount) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Spend by Category */}
        <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t(language, 'chartCategoryTitle')}
          </h2>
          <div className="space-y-3.5">
            {categoryData.map((c) => {
              const pct = Math.round((c.amount / maxCategory) * 100);
              return (
                <div key={c.category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {c.category}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      INR {c.amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-blue-600 dark:bg-blue-500 rounded-full transition-all duration-500 ease-editorial"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Policy Rule Trigger Frequency */}
        <div className="bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {t(language, 'chartRulesTitle')}
          </h2>
          <div className="space-y-3.5">
            {ruleStats.map((r) => {
              const passRate = Math.round(((r.total - r.failed) / Math.max(1, r.total)) * 100);
              return (
                <div key={r.nameEn} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-4">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {language === 'hi' ? r.nameHi : r.nameEn}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                      {passRate}% {t(language, 'rulePassed').toLowerCase()} · {r.failed}{' '}
                      {t(language, 'ruleFailed').toLowerCase()}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-red-100 dark:bg-red-950/50 overflow-hidden">
                    <div
                      style={{ width: `${passRate}%` }}
                      className="h-full bg-emerald-600 rounded-full transition-all duration-500 ease-editorial"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

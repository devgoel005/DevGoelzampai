import React, { useState } from 'react';
import { RefreshCw, RotateCcw, Check } from 'lucide-react';
import { Language, PolicyConfig } from '../types/invoice';
import { t } from '../i18n/translations';
import { DEFAULT_POLICY } from '../data/seedInvoices';

interface PolicyViewProps {
  policy: PolicyConfig;
  onUpdatePolicy: (next: PolicyConfig) => void;
  onReevaluateAll: () => Promise<void>;
  isReevaluating: boolean;
  language: Language;
}

export const PolicyView: React.FC<PolicyViewProps> = ({
  policy,
  onUpdatePolicy,
  onReevaluateAll,
  isReevaluating,
  language,
}) => {
  const [vendorsText, setVendorsText] = useState(policy.blockedVendors.join(', '));
  const [savedNotice, setSavedNotice] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleApplyAndReevaluate = async () => {
    const parsedVendors = vendorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onUpdatePolicy({ ...policy, blockedVendors: parsedVendors });
    await onReevaluateAll();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const handleReset = () => {
    onUpdatePolicy(DEFAULT_POLICY);
    setVendorsText(DEFAULT_POLICY.blockedVendors.join(', '));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {language === 'en' ? (
              <>
                Automated approval <em className="italic font-medium text-blue-600 dark:text-blue-400">policy</em>
              </>
            ) : (
              t(language, 'policyTitle')
            )}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {t(language, 'policySub')}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#0E1219] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-all whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(language, 'resetDefaults')}</span>
          </button>
          <button
            type="button"
            disabled={isReevaluating}
            onClick={handleApplyAndReevaluate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 active:scale-[0.97] disabled:opacity-60 text-white text-xs font-semibold transition-all whitespace-nowrap"
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{t(language, 'policySaved')}</span>
              </>
            ) : (
              <>
                <RefreshCw className={`w-3.5 h-3.5 ${isReevaluating ? 'animate-spin' : ''}`} />
                <span>{t(language, 'reevaluateAll')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Rule Configuration Form */}
        <div className="lg:col-span-8 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label
                htmlFor="autoApproveLimit"
                className="block text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {t(language, 'autoApproveLabel')}
              </label>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t(language, 'autoApproveHelp')}
              </p>
              <div className="mt-3 relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                  INR
                </span>
                <input
                  id="autoApproveLimit"
                  type="number"
                  min={0}
                  step={5000}
                  value={policy.autoApproveLimit}
                  onChange={(e) =>
                    onUpdatePolicy({ ...policy, autoApproveLimit: Number(e.target.value) || 0 })
                  }
                  className="w-full pl-12 pr-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="taxTolerancePercent"
                className="block text-sm font-medium text-slate-900 dark:text-slate-100"
              >
                {t(language, 'taxToleranceLabel')}
              </label>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t(language, 'taxToleranceHelp')}
              </p>
              <div className="mt-3 relative">
                <input
                  id="taxTolerancePercent"
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={policy.taxTolerancePercent}
                  onChange={(e) =>
                    onUpdatePolicy({ ...policy, taxTolerancePercent: Number(e.target.value) || 0 })
                  }
                  className="w-full pl-4 pr-10 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                  %
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-6 space-y-4">
            {[
              {
                key: 'requirePoNumber' as const,
                label: t(language, 'requirePoLabel'),
                help: t(language, 'requirePoHelp'),
              },
              {
                key: 'requireTaxId' as const,
                label: t(language, 'requireTaxIdLabel'),
                help: t(language, 'requireTaxIdHelp'),
              },
              {
                key: 'blockDuplicateInvoices' as const,
                label: t(language, 'blockDupLabel'),
                help: t(language, 'blockDupHelp'),
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-4 py-2 cursor-pointer"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.label}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.help}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={policy[item.key]}
                  onChange={(e) =>
                    onUpdatePolicy({ ...policy, [item.key]: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 shrink-0"
                />
              </label>
            ))}
          </div>

          <div className="border-t border-slate-200/80 dark:border-slate-800/80 pt-6">
            <label
              htmlFor="blockedVendors"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {t(language, 'blockedVendorsLabel')}
            </label>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t(language, 'blockedVendorsHelp')}
            </p>
            <input
              id="blockedVendors"
              type="text"
              value={vendorsText}
              onChange={(e) => setVendorsText(e.target.value)}
              onBlur={() =>
                onUpdatePolicy({
                  ...policy,
                  blockedVendors: vendorsText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              className="mt-3 w-full px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
            />
          </div>
        </div>

        {/* Right Reference Visual & Deterministic Rule Spec */}
        <div className="lg:col-span-4 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden flex flex-col">
          <div className="h-44 bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 group">
            {!imgError ? (
              <img
                src="/src/assets/images/audit_document_macro_1795962122120.jpg"
                alt="Archival accounting ledger sheets and fountain pen"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover transition-transform duration-500 ease-editorial group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                Audit Standards Reference
              </div>
            )}
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {language === 'hi' ? 'निर्णय मैट्रिक्स तर्क' : 'Deterministic Decision Matrix'}
              </h2>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {language === 'hi'
                  ? 'प्रत्येक PDF चालान पहले मल्टीमॉडल निष्कर्षण से गुजरता है, फिर सर्वर-साइड अंकगणित और नीति जांच निर्णायक स्वीकृति, समीक्षा या अस्वीकृति तय करती है।'
                  : 'Every uploaded PDF undergoes multimodal field extraction first, followed by deterministic server-side arithmetic and compliance verification.'}
              </p>
            </div>
            <div className="space-y-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  {t(language, 'decisionApproved')}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">7 / 7 checks pass</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  {t(language, 'decisionReview')}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">Spend / PO / Tax ID flag</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-medium text-red-700 dark:text-red-400">
                  {t(language, 'decisionRejected')}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">Math / Dup / Watchlist</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

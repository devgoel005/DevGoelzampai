import React, { useState } from 'react';
import { Globe2, Landmark, LogIn, LogOut, Menu, MessageSquare, Upload } from 'lucide-react';
import { AppView, InvoiceScope, Language } from '../types/invoice';
import { t } from '../i18n/translations';
import { useAuth } from '../contexts/AuthContext';

interface TopBarProps {
  activeView: AppView;
  workspaceScope: InvoiceScope;
  onSwitchScope: (scope: InvoiceScope) => void;
  activeInvoiceNumber?: string;
  language: Language;
  onOpenMobileNav: () => void;
  onTriggerUpload: () => void;
  onToggleCopilot: () => void;
  copilotOpen: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  workspaceScope,
  onSwitchScope,
  activeInvoiceNumber,
  language,
  onOpenMobileNav,
  onTriggerUpload,
  onToggleCopilot,
  copilotOpen,
}) => {
  const { user, authReady, authBusy, signInWithGoogle, signOutUser } = useAuth();
  const [imgErr, setImgErr] = useState(false);

  const isIntl = workspaceScope === 'international';

  const viewBreadcrumbMap: Record<AppView, string> = {
    dashboard: t(language, 'breadcrumbDashboard'),
    workbench: t(language, 'breadcrumbWorkbench'),
    international: t(language, 'breadcrumbInternational'),
    details: t(language, 'breadcrumbDetails'),
    ledger: t(language, 'breadcrumbLedger'),
    policy: t(language, 'breadcrumbPolicy'),
    analytics: t(language, 'breadcrumbAnalytics'),
    map: t(language, 'breadcrumbMap'),
  };

  return (
    <header
      className={`workspace-shell h-16 px-4 sm:px-8 backdrop-blur-md border-b flex items-center justify-between gap-4 sticky top-0 z-30 shrink-0 ${
        isIntl
          ? 'bg-[#F4F8FC]/88 dark:bg-[#081322]/88 border-teal-200/80 dark:border-teal-900/60'
          : 'bg-white/85 dark:bg-[#0E1219]/85 border-slate-200/80 dark:border-slate-800/80'
      }`}
    >
      {/* Left: Mobile Menu Trigger + Breadcrumb Trail */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2.5 text-sm min-w-0">
          <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 hidden md:inline">
            {t(language, 'breadcrumbRoot')}
          </span>
          <span className="text-slate-300 dark:text-slate-700 hidden md:inline" aria-hidden="true">
            /
          </span>
          <span className="font-display font-medium text-slate-900 dark:text-slate-100 truncate">
            {viewBreadcrumbMap[activeView]}
          </span>
          {(activeView === 'workbench' || activeView === 'details' || activeView === 'international') &&
            activeInvoiceNumber && (
              <>
                <span className="hidden xl:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                  /
                </span>
                <span className="hidden xl:inline font-numeric text-xs text-slate-500 dark:text-slate-400 truncate">
                  {activeInvoiceNumber}
                </span>
              </>
            )}
        </nav>
      </div>

      {/* Right: iOS Scope Contrast Switcher + Auth + Copilot + Primary Upload CTA */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* iOS Segmented National vs International Switcher */}
        <div
          role="group"
          aria-label="National vs International Workspace Mode"
          className="hidden sm:inline-flex items-center p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70"
        >
          <button
            type="button"
            onClick={() => onSwitchScope('national')}
            className={`ios-press inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap ${
              !isIntl
                ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Landmark className="w-3.5 h-3.5 shrink-0" />
            <span>{t(language, 'scopeNational')}</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchScope('international')}
            className={`ios-press inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap ${
              isIntl
                ? 'bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t(language, 'scopeInternational')}</span>
          </button>
        </div>

        {authReady && (
          user ? (
            <div className="hidden xl:flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70">
              {user.photoURL && !imgErr ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                  className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-slate-900 dark:bg-blue-600 text-white text-[10px] font-semibold flex items-center justify-center">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[110px] truncate">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => signOutUser()}
                title={t(language, 'signOut')}
                className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => signInWithGoogle()}
              className="ios-press hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{t(language, 'signInGoogle')}</span>
            </button>
          )
        )}

        <button
          type="button"
          onClick={onToggleCopilot}
          className={`ios-press inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
            copilotOpen
              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">{t(language, 'copilotBtn')}</span>
        </button>

        <button
          type="button"
          onClick={onTriggerUpload}
          className={`ios-press inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 ${
            isIntl
              ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
              : 'bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700'
          }`}
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span>{t(language, 'uploadPdf')}</span>
        </button>
      </div>
    </header>
  );
};

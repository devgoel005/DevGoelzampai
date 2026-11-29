import React, { useState } from 'react';
import {
  FileSearch,
  Table2,
  ShieldCheck,
  BarChart3,
  Sun,
  Moon,
  Languages,
  FileText,
  RotateCcw,
  X,
  MapPin,
  ClipboardList,
  LogIn,
  LogOut,
  Cloud,
  LayoutDashboard,
  Globe2,
} from 'lucide-react';
import { AppView, InvoiceScope, Language, ThemeMode } from '../types/invoice';
import { t } from '../i18n/translations';
import { SAMPLE_FIXTURES, SampleFixtureSpec } from '../utils/pdfGenerator';
import { useAuth } from '../contexts/AuthContext';

interface SidebarProps {
  activeView: AppView;
  workspaceScope: InvoiceScope;
  onSelectView: (view: AppView) => void;
  language: Language;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onRunSampleFixture: (fixture: SampleFixtureSpec) => void;
  onResetDemo: () => void;
  isAnalyzing: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  ledgerCounts: { total: number; review: number };
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  workspaceScope,
  onSelectView,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  onRunSampleFixture,
  onResetDemo,
  isAnalyzing,
  mobileOpen,
  onCloseMobile,
  ledgerCounts,
}) => {
  const { user, authReady, authBusy, signInWithGoogle, signOutUser } = useAuth();
  const [avatarError, setAvatarError] = useState(false);

  const isIntl = workspaceScope === 'international';

  const initials = (user?.displayName || user?.email || 'VL')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'VL';

  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: t(language, 'navDashboard'), icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
    { id: 'workbench', label: t(language, 'navWorkbench'), icon: <FileSearch className="w-4 h-4 shrink-0" /> },
    { id: 'international', label: t(language, 'navInternational'), icon: <Globe2 className="w-4 h-4 shrink-0" /> },
    { id: 'details', label: t(language, 'navDetails'), icon: <ClipboardList className="w-4 h-4 shrink-0" /> },
    {
      id: 'ledger',
      label: t(language, 'navLedger'),
      icon: <Table2 className="w-4 h-4 shrink-0" />,
      badge: ledgerCounts.review > 0 ? ledgerCounts.review : undefined,
    },
    { id: 'policy', label: t(language, 'navPolicy'), icon: <ShieldCheck className="w-4 h-4 shrink-0" /> },
    { id: 'analytics', label: t(language, 'navAnalytics'), icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
    { id: 'map', label: t(language, 'navMap'), icon: <MapPin className="w-4 h-4 shrink-0" /> },
  ];

  const sidebarContent = (
    <div
      className={`workspace-shell flex flex-col h-full backdrop-blur-md border-r select-none ${
        isIntl
          ? 'bg-[#F4F8FC]/95 dark:bg-[#081322]/95 border-teal-200/80 dark:border-teal-900/60 text-slate-900 dark:text-slate-100'
          : 'bg-white/95 dark:bg-[#0E1219]/95 border-slate-200/80 dark:border-slate-800/80 text-slate-900 dark:text-slate-100'
      }`}
    >
      {/* Brand Zone */}
      <div
        className={`h-16 px-6 flex items-center justify-between border-b shrink-0 ${
          isIntl
            ? 'border-teal-200/80 dark:border-teal-900/60'
            : 'border-slate-200/80 dark:border-slate-800/80'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onSelectView('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md group"
        >
          <span className="font-display text-xl font-semibold tracking-tight whitespace-nowrap text-slate-900 dark:text-slate-100 transition-transform duration-300 ease-ios group-hover:translate-x-0.5">
            Veri
            <em
              className={`italic font-medium transition-colors duration-300 ${
                isIntl ? 'text-teal-700 dark:text-teal-300' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              Ledger
            </em>
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Navigation */}
      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-7">
        <nav aria-label="Workspace Navigation" className="space-y-1">
          {navItems.map((item, idx) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  onCloseMobile();
                }}
                className={`ios-press w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-medium whitespace-nowrap ${
                  active
                    ? item.id === 'international' || isIntl
                      ? 'bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950 shadow-xs'
                      : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span className="font-numeric text-[11px] font-medium opacity-60">
                    0{idx + 1}
                  </span>
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`font-numeric text-xs font-semibold ${
                      active ? 'text-amber-300 dark:text-amber-900' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Sample PDF Fixtures */}
        <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800/80">
          <p className="px-3 mb-2.5 text-[11px] font-medium tracking-wide text-slate-500 dark:text-slate-400">
            {t(language, 'sampleFixtures')}
          </p>
          <div className="space-y-1.5">
            {SAMPLE_FIXTURES.map((fixture) => (
              <button
                key={fixture.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => {
                  onRunSampleFixture(fixture);
                  onCloseMobile();
                }}
                className="w-full text-left px-3 py-2.5 rounded-lg text-xs transition-all duration-200 ease-editorial hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:translate-x-0.5 active:scale-[0.98] disabled:opacity-50 group"
              >
                <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  <FileText className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                  <span className="truncate">
                    {language === 'hi' ? fixture.labelHi : fixture.labelEn}
                  </span>
                </div>
                <div className="pl-5.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-numeric truncate">
                  {fixture.invoiceNumber} · {language === 'hi' ? fixture.tagHi : fixture.tagEn}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Preferences & User Profile */}
      <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3 shrink-0">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-all duration-200 ease-editorial whitespace-nowrap"
          >
            <Languages className="w-3.5 h-3.5 shrink-0" />
            <span>{language === 'en' ? 'EN / हिं' : 'हिं / EN'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-all duration-200 ease-editorial whitespace-nowrap"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5 shrink-0" />
                <span>{t(language, 'themeDark')}</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 shrink-0" />
                <span>{t(language, 'themeLight')}</span>
              </>
            )}
          </button>
        </div>

        {authReady && user ? (
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL && !avatarError ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || user.email}
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                  <Cloud className="w-3 h-3 shrink-0" />
                  <span className="truncate">{t(language, 'cloudSynced')}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={onResetDemo}
                title={t(language, 'resetDemo')}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => signOutUser()}
                title={t(language, 'signOut')}
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {t(language, 'guestWorkspace')}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {t(language, 'guestSignInHint')}
                </div>
              </div>
              <button
                type="button"
                onClick={onResetDemo}
                title={t(language, 'resetDemo')}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              disabled={authBusy || !authReady}
              onClick={() => signInWithGoogle()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 active:scale-[0.98] transition-all disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>{t(language, 'signInGoogle')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      <div
        className={`fixed inset-0 z-50 lg:hidden flex transition-opacity duration-300 ease-editorial ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
          onClick={onCloseMobile}
        />
        <aside
          className={`relative w-72 max-w-[85vw] h-full z-10 transition-transform duration-300 ease-editorial ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {sidebarContent}
        </aside>
      </div>
    </>
  );
};

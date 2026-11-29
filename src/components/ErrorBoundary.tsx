import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { firebaseConfig } from '../firebase';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    const rawMessage = this.state.error.message || 'An unexpected error occurred.';
    let parsedInfo: {
      error?: string;
      operationType?: string;
      path?: string | null;
    } | null = null;

    try {
      const candidate = JSON.parse(rawMessage);
      if (candidate && typeof candidate === 'object' && 'error' in candidate) {
        parsedInfo = candidate;
      }
    } catch {
      // plain Error message
    }

    const detailText = parsedInfo?.error || rawMessage;
    const isQuotaError =
      detailText.includes('Quota exceeded') ||
      detailText.includes('Free daily read units');
    const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] dark:bg-[#0A0D12] p-6 text-slate-900 dark:text-slate-100">
        <div className="max-w-lg w-full bg-white dark:bg-[#0E1219] border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-lg font-semibold">
                {isQuotaError ? 'Database Quota Exceeded' : 'Workspace Sync Error'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isQuotaError
                  ? 'Daily free-tier Firestore quota has been reached. Quota resets tomorrow, or you can upgrade the database plan.'
                  : 'A database permission or connectivity error interrupted workspace synchronization.'}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 font-mono text-xs text-slate-700 dark:text-slate-300 break-words space-y-1">
            {parsedInfo?.operationType && (
              <div>
                <span className="text-slate-400">Operation:</span> {parsedInfo.operationType}
                {parsedInfo.path ? ` (${parsedInfo.path})` : ''}
              </div>
            )}
            <div>{detailText}</div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reload Workspace</span>
            </button>
            {isQuotaError && (
              <a
                href={upgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-blue-600 dark:text-blue-400 underline"
              >
                Open Firebase Database Console
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }
}

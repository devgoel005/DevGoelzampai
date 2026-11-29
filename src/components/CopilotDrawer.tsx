import React, { useEffect, useRef, useState } from 'react';
import { Send, X, Bot, User, Mic, Square, Globe, ExternalLink, Loader2 } from 'lucide-react';
import { ChatMessage, InvoiceRecord, Language, PolicyConfig } from '../types/invoice';
import { t } from '../i18n/translations';
import { useVoiceTranscription } from '../hooks/useVoiceTranscription';

interface CopilotDrawerProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  activeInvoice: InvoiceRecord | null;
  invoices: InvoiceRecord[];
  policy: PolicyConfig;
}

export const CopilotDrawer: React.FC<CopilotDrawerProps> = ({
  open,
  onClose,
  language,
  activeInvoice,
  invoices,
  policy,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const {
    isRecording,
    isTranscribing,
    recordingSeconds,
    voiceError,
    startRecording,
    stopRecording,
    clearVoiceError,
  } = useVoiceTranscription((transcribed) => {
    setInput((prev) => (prev ? `${prev.trim()} ${transcribed}` : transcribed));
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setInput('');
    setLoading(true);
    setError(null);
    clearVoiceError();

    try {
      const ledgerSummary = {
        totalInvoices: invoices.length,
        approvedCount: invoices.filter((i) => (i.manualOverride || i.decision) === 'APPROVE').length,
        reviewCount: invoices.filter((i) => (i.manualOverride || i.decision) === 'REVIEW').length,
        rejectedCount: invoices.filter((i) => (i.manualOverride || i.decision) === 'REJECT').length,
      };

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedHistory.map((m) => ({ role: m.role, content: m.content })),
          activeInvoice,
          ledgerSummary,
          policy,
          language,
          useSearchGrounding,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reach Copilot');
      }

      const botMsg: ChatMessage = {
        id: `msg-${Date.now()}-bot`,
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sources: Array.isArray(data.sources) ? data.sources : undefined,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      setError(err?.message || 'Unable to contact AI Copilot.');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    t(language, 'copilotQuick1'),
    t(language, 'copilotQuick2'),
    t(language, 'copilotQuick3'),
    t(language, 'copilotQuick4'),
  ];

  return (
    <div
      className={`fixed inset-0 z-40 transition-opacity duration-300 ease-editorial ${
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
    >
      {/* Subtle Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/25 dark:bg-black/45 backdrop-blur-[2px]"
      />

      <aside
        aria-label={t(language, 'copilotTitle')}
        className={`absolute inset-y-0 right-0 w-full sm:w-[440px] bg-white dark:bg-[#0E1219] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl transition-transform duration-300 ease-editorial ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bot className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {t(language, 'copilotTitle')}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setUseSearchGrounding((v) => !v)}
              aria-pressed={useSearchGrounding}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-all ${
                useSearchGrounding
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Globe className="w-3 h-3 shrink-0" />
              <span>{t(language, 'webGrounding')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Copilot"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Invoice Context Strip */}
        <div className="px-5 py-2.5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2 shrink-0">
          {activeInvoice ? (
            <div className="flex items-center gap-2 truncate">
              <span className="font-mono font-medium text-slate-900 dark:text-slate-200">
                {activeInvoice.invoiceNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{activeInvoice.vendorName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeInvoice.currency} {activeInvoice.totalAmount.toLocaleString()}
              </span>
            </div>
          ) : (
            <span>{language === 'hi' ? 'संदर्भ: पूरा बहीखाता' : 'Context: Full Ledger'}</span>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t(language, 'copilotWelcome')}
              </p>
              <div className="space-y-2">
                {quickPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 hover:border-blue-500 dark:hover:border-blue-500 hover:translate-x-0.5 active:scale-[0.99] text-xs font-medium text-slate-700 dark:text-slate-300 transition-all duration-200 ease-editorial"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 animate-view-enter ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-7 h-7 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                </div>
              )}
              <div className="max-w-[82%] space-y-1.5">
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {msg.content}
                </div>

                {msg.sources && msg.sources.length > 0 && (
                  <div className="px-2 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1">
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {t(language, 'groundedSources')}
                    </div>
                    <div className="flex flex-col gap-1">
                      {msg.sources.slice(0, 4).map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-md bg-blue-600/10 dark:bg-blue-500/20 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex gap-2.5 items-center text-xs text-slate-500 dark:text-slate-400">
              <div className="w-7 h-7 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <Bot className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <span>{language === 'hi' ? 'विश्लेषण कर रहा है...' : 'Analyzing invoice context...'}</span>
            </div>
          )}

          {(error || voiceError) && (
            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
              {error || voiceError}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Form + Voice Transcription */}
        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2 shrink-0">
          {(isRecording || isTranscribing) && (
            <div className="flex items-center justify-between text-[11px] px-1 text-blue-600 dark:text-blue-400 font-medium">
              <span className="flex items-center gap-1.5">
                {isTranscribing ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{t(language, 'transcribingAudio')}</span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    <span>
                      {language === 'hi' ? 'रिकॉर्डिंग...' : 'Recording'} · {recordingSeconds}s
                    </span>
                  </>
                )}
              </span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              disabled={loading || isTranscribing}
              onClick={isRecording ? stopRecording : startRecording}
              title={isRecording ? t(language, 'stopRecording') : t(language, 'recordVoice')}
              aria-label={isRecording ? t(language, 'stopRecording') : t(language, 'recordVoice')}
              className={`p-2.5 rounded-lg border transition-all duration-200 shrink-0 active:scale-95 ${
                isRecording
                  ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t(language, 'copilotPlaceholder')}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading || isRecording}
              aria-label={t(language, 'copilotSend')}
              className="p-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 active:scale-95 disabled:opacity-50 text-white transition-all duration-200 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
};

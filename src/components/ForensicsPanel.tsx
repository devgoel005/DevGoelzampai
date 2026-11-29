import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  ScanEye,
  PenTool,
  AlertTriangle,
} from 'lucide-react';
import { DocumentForensics, Language } from '../types/invoice';
import { t } from '../i18n/translations';

interface ForensicsPanelProps {
  forensics?: DocumentForensics;
  language: Language;
}

export const ForensicsPanel: React.FC<ForensicsPanelProps> = ({ forensics, language }) => {
  if (!forensics) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800/80 rounded-lg">
        {language === 'hi'
          ? 'इस रिकॉर्ड के लिए फ़ॉरेंसिक स्कैन डेटा उपलब्ध नहीं है। एक नया PDF या बिल अपलोड करें।'
          : 'No image forensic scan recorded for this historical item. Re-upload the PDF to run visual authenticity checks.'}
      </div>
    );
  }

  const verdictConfig = (() => {
    if (forensics.authenticityVerdict === 'LIKELY_AI_OR_FAKE') {
      return {
        label: t(language, 'verdictFakeAi'),
        icon: <ShieldX className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />,
        box: 'border-red-200/80 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/25',
        text: 'text-red-800 dark:text-red-300',
      };
    }
    if (forensics.authenticityVerdict === 'SUSPICIOUS') {
      return {
        label: t(language, 'verdictSuspicious'),
        icon: <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />,
        box: 'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/25',
        text: 'text-amber-800 dark:text-amber-300',
      };
    }
    return {
      label: t(language, 'verdictAuthentic'),
      icon: <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
      box: 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25',
      text: 'text-emerald-800 dark:text-emerald-300',
    };
  })();

  const originLabel = (() => {
    switch (forensics.billOriginType) {
      case 'MANUAL_HANDWRITTEN':
        return t(language, 'originManual');
      case 'SCANNED_PRINTED':
        return t(language, 'originScanned');
      case 'HYBRID':
        return t(language, 'originHybrid');
      default:
        return t(language, 'originDigital');
    }
  })();

  const qualityLabel = (() => {
    switch (forensics.imageQuality) {
      case 'LOW_PIXEL':
        return t(language, 'qualityLowPixel');
      case 'MEDIUM':
        return t(language, 'qualityMedium');
      default:
        return t(language, 'qualityHigh');
    }
  })();

  return (
    <div className="space-y-5">
      {/* Primary Authenticity Verdict Banner */}
      <div className={`p-4 rounded-lg border ${verdictConfig.box} space-y-2`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {verdictConfig.icon}
            <span className={`font-display text-base font-semibold ${verdictConfig.text}`}>
              {verdictConfig.label}
            </span>
          </div>
          <div className="font-numeric text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
            {forensics.authenticityConfidence}% {language === 'hi' ? 'विश्वास' : 'confidence'}
          </div>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {language === 'hi' ? forensics.forensicNotesHi : forensics.forensicNotesEn}
        </p>
      </div>

      {/* Diagnostic Matrix */}
      <dl className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-200/80 dark:border-slate-800/80 text-xs">
        <div className="py-2.5 flex items-baseline justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400 shrink-0">{t(language, 'forensicsOriginLabel')}</dt>
          <dd className="font-medium text-slate-900 dark:text-slate-100 inline-flex items-center justify-end gap-1.5 text-right min-w-0">
            {forensics.handwritingDetected && <PenTool className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
            <span>{originLabel}</span>
          </dd>
        </div>

        <div className="py-2.5 flex items-baseline justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400 shrink-0">{t(language, 'forensicsQualityLabel')}</dt>
          <dd className="font-medium text-slate-900 dark:text-slate-100 flex items-baseline justify-end flex-wrap gap-x-1.5 gap-y-0.5 text-right min-w-0">
            <span className="inline-flex items-center gap-1.5">
              <ScanEye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{qualityLabel}</span>
            </span>
            <span className="text-slate-400">·</span>
            <span className="font-numeric text-[11px] text-slate-500 dark:text-slate-400">
              {forensics.estimatedDpiOrClarity}
            </span>
          </dd>
        </div>

        <div className="py-2.5 flex items-baseline justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400 shrink-0">{t(language, 'forensicsAiRiskLabel')}</dt>
          <dd
            className={`font-numeric font-semibold text-right shrink-0 ${
              forensics.aiGenerationRisk === 'HIGH'
                ? 'text-red-600 dark:text-red-400'
                : forensics.aiGenerationRisk === 'MEDIUM'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {forensics.aiGenerationRisk}
          </dd>
        </div>

        <div className="py-2.5 flex items-baseline justify-between gap-4">
          <dt className="text-slate-500 dark:text-slate-400 shrink-0">{t(language, 'forensicsHandwriting')}</dt>
          <dd className="font-medium text-slate-900 dark:text-slate-100 text-right shrink-0">
            {forensics.handwritingDetected ? t(language, 'yesLabel') : t(language, 'noLabel')}
          </dd>
        </div>

        {forensics.pixelTelemetry && (
          <div className="py-2.5 flex items-baseline justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400 shrink-0">{t(language, 'forensicsResolution')}</dt>
            <dd className="font-numeric text-slate-900 dark:text-slate-100 text-right min-w-0">
              {forensics.pixelTelemetry.width} × {forensics.pixelTelemetry.height} px ·{' '}
              {forensics.pixelTelemetry.sharpnessScore}/100{' '}
              {language === 'hi' ? 'स्पष्टता' : 'sharpness'} ·{' '}
              {forensics.pixelTelemetry.pageCount}{' '}
              {language === 'hi' ? 'पृष्ठ' : forensics.pixelTelemetry.pageCount === 1 ? 'page' : 'pages'}
            </dd>
          </div>
        )}
      </dl>

      {/* Tampering / AI Artifact Signals */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {t(language, 'forensicsSignals')}
        </h4>
        {forensics.tamperingSignals.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400 py-1">
            {t(language, 'forensicsNoSignals')}
          </p>
        ) : (
          <ul className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border border-slate-200/80 dark:border-slate-800/80 rounded-lg">
            {forensics.tamperingSignals.map((sig, i) => (
              <li key={i} className="p-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{sig}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

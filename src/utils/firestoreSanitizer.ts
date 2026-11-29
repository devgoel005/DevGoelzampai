import { serverTimestamp } from 'firebase/firestore';
import {
  DecisionStatus,
  DocumentForensics,
  FxConversionInfo,
  InvoiceRecord,
  PolicyConfig,
} from '../types/invoice';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const ALLOWED_SOURCES = new Set(['uploaded', 'sample', 'ledger']);
const ALLOWED_DECISIONS = new Set<DecisionStatus>(['APPROVE', 'REVIEW', 'REJECT']);

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  if (cleaned.length >= 1 && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`;
}

export function clipString(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback.slice(0, maxLen);
  return raw.slice(0, maxLen);
}

export function nonEmptyString(raw: unknown, maxLen: number, fallback: string): string {
  const clipped = clipString(raw, maxLen, fallback).trim();
  return clipped.length > 0 ? clipped : fallback.slice(0, maxLen);
}

export function clampNumber(raw: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeAuditNote(note: string): string {
  return clipString(note, 2000, '');
}

export function sanitizeUserProfileCreate(
  uid: string,
  displayName: string | null,
  photoURL: string | null
) {
  const payload: Record<string, unknown> = {
    uid: sanitizeId(uid, 'user'),
    displayName: nonEmptyString(displayName, 120, 'Verified Analyst'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (photoURL && typeof photoURL === 'string' && photoURL.trim().length > 0) {
    payload.photoURL = clipString(photoURL.trim(), 500);
  }
  return payload;
}

export function sanitizeUserProfileUpdate(
  displayName: string | null,
  photoURL: string | null
) {
  const payload: Record<string, unknown> = {
    displayName: nonEmptyString(displayName, 120, 'Verified Analyst'),
    updatedAt: serverTimestamp(),
  };
  if (photoURL && typeof photoURL === 'string' && photoURL.trim().length > 0) {
    payload.photoURL = clipString(photoURL.trim(), 500);
  }
  return payload;
}

export function sanitizeUserPrivateCreate(uid: string, email: string | null) {
  return {
    ownerId: sanitizeId(uid, 'user'),
    email: clipString(email || '', 254, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function sanitizePolicyValues(policy: PolicyConfig) {
  const blockedVendors = Array.isArray(policy.blockedVendors)
    ? policy.blockedVendors
        .map((v) => clipString(v, 120).trim())
        .filter((v) => v.length > 0)
        .slice(0, 50)
    : [];

  return {
    autoApproveLimit: clampNumber(policy.autoApproveLimit, 0, 100_000_000, 100_000),
    taxTolerancePercent: clampNumber(policy.taxTolerancePercent, 0, 100, 1),
    requirePoNumber: Boolean(policy.requirePoNumber),
    requireTaxId: Boolean(policy.requireTaxId),
    blockDuplicateInvoices: Boolean(policy.blockDuplicateInvoices),
    blockedVendors,
  };
}

export function sanitizePolicyForCreate(policy: PolicyConfig, ownerId: string) {
  return {
    ownerId: sanitizeId(ownerId, 'user'),
    ...sanitizePolicyValues(policy),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function sanitizePolicyForUpdate(policy: PolicyConfig) {
  return {
    ...sanitizePolicyValues(policy),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeForensics(forensics: DocumentForensics): Record<string, unknown> {
  const verdict = ['AUTHENTIC', 'SUSPICIOUS', 'LIKELY_AI_OR_FAKE'].includes(
    forensics.authenticityVerdict
  )
    ? forensics.authenticityVerdict
    : 'AUTHENTIC';
  const aiRisk = ['LOW', 'MEDIUM', 'HIGH'].includes(forensics.aiGenerationRisk)
    ? forensics.aiGenerationRisk
    : 'LOW';
  const origin = [
    'DIGITAL_SYSTEM',
    'SCANNED_PRINTED',
    'MANUAL_HANDWRITTEN',
    'HYBRID',
  ].includes(forensics.billOriginType)
    ? forensics.billOriginType
    : 'DIGITAL_SYSTEM';
  const quality = ['HIGH', 'MEDIUM', 'LOW_PIXEL'].includes(forensics.imageQuality)
    ? forensics.imageQuality
    : 'HIGH';

  const result: Record<string, unknown> = {
    authenticityVerdict: verdict,
    authenticityConfidence: clampNumber(forensics.authenticityConfidence, 0, 100, 90),
    aiGenerationRisk: aiRisk,
    billOriginType: origin,
    imageQuality: quality,
    estimatedDpiOrClarity: clipString(forensics.estimatedDpiOrClarity, 200, 'Standard'),
    handwritingDetected: Boolean(forensics.handwritingDetected),
    tamperingSignals: Array.isArray(forensics.tamperingSignals)
      ? forensics.tamperingSignals.map((s) => clipString(s, 300)).slice(0, 20)
      : [],
    forensicNotesEn: clipString(forensics.forensicNotesEn, 1000, ''),
    forensicNotesHi: clipString(forensics.forensicNotesHi, 1000, ''),
  };

  if (forensics.pixelTelemetry) {
    result.pixelTelemetry = {
      width: clampNumber(forensics.pixelTelemetry.width, 0, 50000, 0),
      height: clampNumber(forensics.pixelTelemetry.height, 0, 50000, 0),
      megapixels: clampNumber(forensics.pixelTelemetry.megapixels, 0, 500, 0),
      sharpnessScore: clampNumber(forensics.pixelTelemetry.sharpnessScore, 0, 100000, 0),
      hasVectorText: Boolean(forensics.pixelTelemetry.hasVectorText),
      pageCount: clampNumber(forensics.pixelTelemetry.pageCount, 0, 1000, 1),
      isLowPixel: Boolean(forensics.pixelTelemetry.isLowPixel),
    };
  }

  return result;
}

function sanitizeFxConversion(fx: FxConversionInfo): Record<string, unknown> {
  const result: Record<string, unknown> = {
    sourceCurrency: nonEmptyString(fx.sourceCurrency, 16, 'USD'),
    targetCurrency: 'INR',
    exchangeRate: clampNumber(fx.exchangeRate, 0.0001, 1_000_000, 1),
    convertedSubtotalInr: clampNumber(fx.convertedSubtotalInr, -1e12, 1e12, 0),
    convertedTaxInr: clampNumber(fx.convertedTaxInr, -1e12, 1e12, 0),
    convertedDiscountInr: clampNumber(fx.convertedDiscountInr, -1e12, 1e12, 0),
    convertedTotalInr: clampNumber(fx.convertedTotalInr, -1e12, 1e12, 0),
    rateFetchedAt: nonEmptyString(fx.rateFetchedAt, 64, new Date().toISOString()),
    rateProvider: nonEmptyString(fx.rateProvider, 120, 'Google Search Live FX'),
  };

  if (Array.isArray(fx.sources) && fx.sources.length > 0) {
    result.sources = fx.sources
      .filter((s) => s && typeof s.uri === 'string' && s.uri.startsWith('http'))
      .slice(0, 10)
      .map((s) => ({
        title: nonEmptyString(s.title, 300, 'Google FX Source'),
        uri: nonEmptyString(s.uri, 500, 'https://www.google.com'),
      }));
  }

  return result;
}

export function sanitizeInvoiceForCreate(record: InvoiceRecord, ownerId: string) {
  const safeId = sanitizeId(record.id, 'inv');
  const safeOwner = sanitizeId(ownerId, 'user');
  const mimeType = ALLOWED_MIME_TYPES.has(record.mimeType)
    ? record.mimeType
    : 'application/pdf';
  const source = ALLOWED_SOURCES.has(record.source) ? record.source : 'uploaded';
  const decision = ALLOWED_DECISIONS.has(record.decision) ? record.decision : 'REVIEW';
  const currency = nonEmptyString(record.currency, 16, 'INR').toUpperCase();
  const scope =
    record.scope === 'international' || record.scope === 'national'
      ? record.scope
      : currency !== 'INR'
        ? 'international'
        : 'national';

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: safeOwner,
    fileName: nonEmptyString(record.fileName, 255, 'invoice.pdf'),
    mimeType,
    uploadedAt: nonEmptyString(record.uploadedAt, 64, new Date().toISOString()),
    processingMs: clampNumber(record.processingMs, 0, 600000, 0),
    source,
    scope,
    invoiceNumber: nonEmptyString(record.invoiceNumber, 100, safeId),
    issueDate: clipString(record.issueDate, 40, ''),
    dueDate: clipString(record.dueDate, 40, ''),
    poNumber: clipString(record.poNumber, 100, ''),
    currency,
    vendorName: nonEmptyString(record.vendorName, 200, 'Unknown Vendor'),
    vendorTaxId: clipString(record.vendorTaxId, 64, ''),
    vendorAddress: clipString(record.vendorAddress, 300, ''),
    vendorEmail: clipString(record.vendorEmail, 200, ''),
    buyerName: clipString(record.buyerName, 200, ''),
    buyerTaxId: clipString(record.buyerTaxId, 64, ''),
    paymentTerms: clipString(record.paymentTerms, 100, ''),
    category: clipString(record.category, 100, 'Office & Operations'),
    subtotal: clampNumber(record.subtotal, -1e12, 1e12, 0),
    taxAmount: clampNumber(record.taxAmount, -1e12, 1e12, 0),
    discountAmount: clampNumber(record.discountAmount, -1e12, 1e12, 0),
    totalAmount: clampNumber(record.totalAmount, -1e12, 1e12, 0),
    computedSubtotal: clampNumber(record.computedSubtotal, -1e12, 1e12, 0),
    expectedTotal: clampNumber(record.expectedTotal, -1e12, 1e12, 0),
    lineItems: (Array.isArray(record.lineItems) ? record.lineItems : [])
      .slice(0, 50)
      .map((item) => ({
        description: nonEmptyString(item.description, 300, 'Line item'),
        hsnOrSku: clipString(item.hsnOrSku, 64, ''),
        quantity: clampNumber(item.quantity, -1e9, 1e9, 0),
        unitPrice: clampNumber(item.unitPrice, -1e12, 1e12, 0),
        taxRatePercent: clampNumber(item.taxRatePercent, 0, 100, 0),
        lineTotal: clampNumber(item.lineTotal, -1e12, 1e12, 0),
      })),
    confidenceScores: {
      overall: clampNumber(record.confidenceScores?.overall, 0, 100, 90),
      vendor: clampNumber(record.confidenceScores?.vendor, 0, 100, 90),
      amounts: clampNumber(record.confidenceScores?.amounts, 0, 100, 90),
      lineItems: clampNumber(record.confidenceScores?.lineItems, 0, 100, 90),
      taxId: clampNumber(record.confidenceScores?.taxId, 0, 100, 90),
    },
    anomalies: (Array.isArray(record.anomalies) ? record.anomalies : [])
      .slice(0, 25)
      .map((a) => ({
        code: nonEmptyString(a.code, 64, 'ANOMALY'),
        severity: ['high', 'medium', 'low'].includes(a.severity) ? a.severity : 'medium',
        messageEn: clipString(a.messageEn, 500, ''),
        messageHi: clipString(a.messageHi, 500, ''),
      })),
    ruleChecks: (Array.isArray(record.ruleChecks) ? record.ruleChecks : [])
      .slice(0, 20)
      .map((r) => ({
        id: nonEmptyString(r.id, 64, 'rule'),
        nameEn: clipString(r.nameEn, 200, ''),
        nameHi: clipString(r.nameHi, 200, ''),
        passed: Boolean(r.passed),
        severity: ['high', 'medium', 'low'].includes(r.severity) ? r.severity : 'medium',
        detailEn: clipString(r.detailEn, 500, ''),
        detailHi: clipString(r.detailHi, 500, ''),
      })),
    decision,
    decisionReasonEn: clipString(record.decisionReasonEn, 1000, ''),
    decisionReasonHi: clipString(record.decisionReasonHi, 1000, ''),
    summaryEn: clipString(record.summaryEn, 2000, ''),
    summaryHi: clipString(record.summaryHi, 2000, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (record.fxConversion) {
    payload.fxConversion = sanitizeFxConversion(record.fxConversion);
  }
  if (record.forensics) {
    payload.forensics = sanitizeForensics(record.forensics);
  }
  if (record.manualOverride && ALLOWED_DECISIONS.has(record.manualOverride)) {
    payload.manualOverride = record.manualOverride;
  }
  if (typeof record.auditNote === 'string' && record.auditNote.length > 0) {
    payload.auditNote = sanitizeAuditNote(record.auditNote);
  }

  return payload;
}

export function sanitizeInvoiceReevaluation(record: InvoiceRecord) {
  const decision = ALLOWED_DECISIONS.has(record.decision) ? record.decision : 'REVIEW';
  return {
    computedSubtotal: clampNumber(record.computedSubtotal, -1e12, 1e12, 0),
    expectedTotal: clampNumber(record.expectedTotal, -1e12, 1e12, 0),
    ruleChecks: (Array.isArray(record.ruleChecks) ? record.ruleChecks : [])
      .slice(0, 20)
      .map((r) => ({
        id: nonEmptyString(r.id, 64, 'rule'),
        nameEn: clipString(r.nameEn, 200, ''),
        nameHi: clipString(r.nameHi, 200, ''),
        passed: Boolean(r.passed),
        severity: ['high', 'medium', 'low'].includes(r.severity) ? r.severity : 'medium',
        detailEn: clipString(r.detailEn, 500, ''),
        detailHi: clipString(r.detailHi, 500, ''),
      })),
    decision,
    decisionReasonEn: clipString(record.decisionReasonEn, 1000, ''),
    decisionReasonHi: clipString(record.decisionReasonHi, 1000, ''),
    updatedAt: serverTimestamp(),
  };
}

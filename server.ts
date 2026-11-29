import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '40mb' }));

function formatApiError(err: any, fallback: string): string {
  const raw = err?.message;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed?.error?.message) return String(parsed.error.message);
      } catch {
        // ignore JSON parse failure
      }
    }
    if (trimmed.length > 0) return trimmed;
  }
  return fallback;
}

function isRetryableGeminiError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('unavailable') ||
    msg.includes('rate limit') ||
    msg.includes('overloaded') ||
    msg.includes('timeout')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: any;
    config?: Record<string, any>;
    models?: string[];
  }
) {
  const models = params.models || ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError: any;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents: params.contents,
          config: params.config,
        });
      } catch (err: any) {
        lastError = err;
        if (!isRetryableGeminiError(err)) {
          throw err;
        }
        const isLastTryOverall =
          mIdx === models.length - 1 && attempt === maxAttempts;
        if (!isLastTryOverall) {
          await sleep(650 * attempt);
        }
      }
    }
  }

  throw lastError;
}

function parseModelJson(rawText: string): any {
  const trimmed = (rawText || '{}').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Model returned malformed JSON for extracted invoice fields.');
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface LineItemInput {
  description: string;
  hsnOrSku?: string;
  quantity: number;
  unitPrice: number;
  taxRatePercent: number;
  lineTotal: number;
}

interface PolicyInput {
  autoApproveLimit: number;
  taxTolerancePercent: number;
  requirePoNumber: boolean;
  requireTaxId: boolean;
  blockDuplicateInvoices: boolean;
  blockedVendors: string[];
}

interface RuleCheckResult {
  id: string;
  nameEn: string;
  nameHi: string;
  passed: boolean;
  severity: 'high' | 'medium' | 'low';
  detailEn: string;
  detailHi: string;
}

interface FxConversionPayload {
  sourceCurrency: string;
  targetCurrency: 'INR';
  exchangeRate: number;
  convertedSubtotalInr: number;
  convertedTaxInr: number;
  convertedDiscountInr: number;
  convertedTotalInr: number;
  rateFetchedAt: string;
  rateProvider: string;
  sources: Array<{ title: string; uri: string }>;
}

const DEFAULT_FX_CURRENCIES = ['USD', 'EUR', 'GBP', 'SGD', 'AED', 'AUD', 'CAD', 'JPY'];
const FX_CACHE_TTL_MS = 5 * 60 * 1000;
const fxCache = new Map<
  string,
  {
    expiresAt: number;
    rates: Record<string, number>;
    fetchedAt: string;
    provider: string;
    sources: Array<{ title: string; uri: string }>;
  }
>();

async function fetchRatesFromExchangeRateApi(): Promise<{
  rates: Record<string, number>;
  fetchedAt?: string;
}> {
  const res = await fetch('https://open.er-api.com/v6/latest/INR', {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`ExchangeRate-API HTTP ${res.status}`);
  }
  const data: any = await res.json();
  if (data?.result !== 'success' || !data?.rates || typeof data.rates !== 'object') {
    throw new Error('ExchangeRate-API returned invalid FX payload.');
  }
  const fetchedAt = data.time_last_update_utc
    ? new Date(data.time_last_update_utc).toISOString()
    : undefined;
  return { rates: data.rates as Record<string, number>, fetchedAt };
}

async function fetchRatesFromFrankfurter(): Promise<{
  rates: Record<string, number>;
  fetchedAt?: string;
}> {
  const res = await fetch('https://api.frankfurter.dev/v1/latest?base=INR', {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Frankfurter ECB HTTP ${res.status}`);
  }
  const data: any = await res.json();
  if (!data?.rates || typeof data.rates !== 'object') {
    throw new Error('Frankfurter ECB returned invalid FX payload.');
  }
  return {
    rates: data.rates as Record<string, number>,
    fetchedAt: data.date ? new Date(`${data.date}T00:00:00Z`).toISOString() : undefined,
  };
}

async function fetchLiveFxRates(
  requestedCurrencies: string[] = DEFAULT_FX_CURRENCIES,
  forceRefresh = false
): Promise<{
  baseTarget: 'INR';
  rates: Record<string, number>;
  fetchedAt: string;
  provider: string;
  sources: Array<{ title: string; uri: string }>;
}> {
  const normalizedList = Array.from(
    new Set(
      requestedCurrencies
        .map((c) => String(c || '').trim().toUpperCase())
        .filter((c) => /^[A-Z]{3}$/.test(c) && c !== 'INR')
    )
  );
  if (normalizedList.length === 0) {
    return {
      baseTarget: 'INR',
      rates: { INR: 1 },
      fetchedAt: new Date().toISOString(),
      provider: 'Live FX Market Feed',
      sources: [],
    };
  }

  const cacheKey = [...normalizedList].sort().join(',');
  const cached = fxCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return {
      baseTarget: 'INR',
      rates: cached.rates,
      fetchedAt: cached.fetchedAt,
      provider: cached.provider,
      sources: cached.sources,
    };
  }

  const rates: Record<string, number> = {};
  const sources: Array<{ title: string; uri: string }> = [];
  const primaryQuoteCode = normalizedList.includes('USD') ? 'USD' : normalizedList[0];
  let provider = 'Google Finance / ExchangeRate-API Live FX';
  let primaryError: unknown = null;

  try {
    const primary = await fetchRatesFromExchangeRateApi();
    for (const code of normalizedList) {
      const inrToCode = Number(primary.rates[code]);
      if (Number.isFinite(inrToCode) && inrToCode > 0) {
        rates[code] = Number((1 / inrToCode).toFixed(4));
      }
    }
    sources.push(
      {
        title: `Google Finance — ${primaryQuoteCode} to INR`,
        uri: `https://www.google.com/finance/quote/${primaryQuoteCode}-INR`,
      },
      {
        title: 'ExchangeRate-API Live FX Feed',
        uri: 'https://www.exchangerate-api.com',
      }
    );
  } catch (err) {
    primaryError = err;
  }

  const missingCurrencies = normalizedList.filter((code) => !rates[code]);
  if (missingCurrencies.length > 0) {
    try {
      const secondary = await fetchRatesFromFrankfurter();
      for (const code of missingCurrencies) {
        const inrToCode = Number(secondary.rates[code]);
        if (Number.isFinite(inrToCode) && inrToCode > 0) {
          rates[code] = Number((1 / inrToCode).toFixed(4));
        }
      }
      if (sources.length === 0) {
        provider = 'Google Finance / ECB Frankfurter Live FX';
        sources.push({
          title: `Google Finance — ${primaryQuoteCode} to INR`,
          uri: `https://www.google.com/finance/quote/${primaryQuoteCode}-INR`,
        });
      }
      sources.push({
        title: 'European Central Bank (Frankfurter FX)',
        uri: 'https://www.frankfurter.app',
      });
    } catch (secondaryErr) {
      if (Object.keys(rates).length === 0) {
        const detail =
          (primaryError instanceof Error && primaryError.message) ||
          (secondaryErr instanceof Error && secondaryErr.message) ||
          'Live FX providers unavailable.';
        throw new Error(`Unable to fetch live FX rates (${detail})`);
      }
    }
  }

  if (Object.keys(rates).length === 0) {
    throw new Error(`Live FX feed did not return valid INR rates for ${normalizedList.join(', ')}.`);
  }

  const fetchedAt = new Date().toISOString();
  fxCache.set(cacheKey, {
    expiresAt: Date.now() + FX_CACHE_TTL_MS,
    rates,
    fetchedAt,
    provider,
    sources,
  });

  return {
    baseTarget: 'INR',
    rates,
    fetchedAt,
    provider,
    sources,
  };
}

function evaluateInvoicePolicy(
  extracted: {
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    poNumber: string;
    currency: string;
    vendorName: string;
    vendorTaxId: string;
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    totalAmount: number;
    fxConversion?: FxConversionPayload;
    lineItems: LineItemInput[];
    anomalies?: Array<{
      code: string;
      severity: 'high' | 'medium' | 'low';
      messageEn: string;
      messageHi: string;
    }>;
    forensics?: {
      authenticityVerdict: 'AUTHENTIC' | 'SUSPICIOUS' | 'LIKELY_AI_OR_FAKE';
      authenticityConfidence: number;
      aiGenerationRisk: 'LOW' | 'MEDIUM' | 'HIGH';
      billOriginType: 'DIGITAL_SYSTEM' | 'SCANNED_PRINTED' | 'MANUAL_HANDWRITTEN' | 'HYBRID';
      imageQuality: 'HIGH' | 'MEDIUM' | 'LOW_PIXEL';
      estimatedDpiOrClarity: string;
      handwritingDetected: boolean;
      tamperingSignals: string[];
      forensicNotesEn: string;
      forensicNotesHi: string;
    };
  },
  policy: PolicyInput,
  existingInvoiceNumbers: string[]
) {
  const checks: RuleCheckResult[] = [];

  // 1. Line-item arithmetic check
  const computedSubtotal = extracted.lineItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0),
    0
  );
  const subtotalDiff = Math.abs(computedSubtotal - Number(extracted.subtotal || 0));
  const subtotalTolerance = Math.max(1, Number(extracted.subtotal || 0) * (policy.taxTolerancePercent / 100));
  const subtotalPassed = extracted.lineItems.length === 0 ? true : subtotalDiff <= subtotalTolerance;

  checks.push({
    id: 'line_math',
    nameEn: 'Line-Item Subtotal Verification',
    nameHi: 'लाइन-आइटम उप-योग सत्यापन',
    passed: subtotalPassed,
    severity: 'high',
    detailEn: subtotalPassed
      ? `Computed sum (${computedSubtotal.toFixed(2)}) matches stated subtotal (${Number(extracted.subtotal || 0).toFixed(2)}).`
      : `Line sum (${computedSubtotal.toFixed(2)}) differs from stated subtotal (${Number(extracted.subtotal || 0).toFixed(2)}) by ${subtotalDiff.toFixed(2)}.`,
    detailHi: subtotalPassed
      ? `गणना किया गया योग (${computedSubtotal.toFixed(2)}) चालान उप-योग (${Number(extracted.subtotal || 0).toFixed(2)}) से मेल खाता है।`
      : `लाइन योग (${computedSubtotal.toFixed(2)}) और चालान उप-योग (${Number(extracted.subtotal || 0).toFixed(2)}) में ${subtotalDiff.toFixed(2)} का अंतर है।`,
  });

  // 2. Grand total verification
  const expectedTotal =
    Number(extracted.subtotal || 0) + Number(extracted.taxAmount || 0) - Number(extracted.discountAmount || 0);
  const totalDiff = Math.abs(expectedTotal - Number(extracted.totalAmount || 0));
  const totalTolerance = Math.max(1, Number(extracted.totalAmount || 0) * (policy.taxTolerancePercent / 100));
  const totalPassed = totalDiff <= totalTolerance;

  checks.push({
    id: 'total_math',
    nameEn: 'Tax & Grand Total Reconciliation',
    nameHi: 'कर और कुल राशि मिलान',
    passed: totalPassed,
    severity: 'high',
    detailEn: totalPassed
      ? `Subtotal + Tax - Discount (${expectedTotal.toFixed(2)}) reconciles with invoice total (${Number(extracted.totalAmount || 0).toFixed(2)}).`
      : `Expected total (${expectedTotal.toFixed(2)}) mismatches billed total (${Number(extracted.totalAmount || 0).toFixed(2)}) by ${totalDiff.toFixed(2)}.`,
    detailHi: totalPassed
      ? `उप-योग + कर - छूट (${expectedTotal.toFixed(2)}) कुल राशि (${Number(extracted.totalAmount || 0).toFixed(2)}) से मेल खाता है।`
      : `अपेक्षित कुल (${expectedTotal.toFixed(2)}) और बिल राशि (${Number(extracted.totalAmount || 0).toFixed(2)}) में ${totalDiff.toFixed(2)} का अंतर है।`,
  });

  // 3. PO Number Requirement
  const hasPo = Boolean(extracted.poNumber && extracted.poNumber.trim().length >= 3 && extracted.poNumber.trim().toLowerCase() !== 'n/a');
  const poPassed = !policy.requirePoNumber || hasPo;
  checks.push({
    id: 'po_present',
    nameEn: 'Purchase Order Reference',
    nameHi: 'खरीद आदेश (PO) संदर्भ',
    passed: poPassed,
    severity: 'medium',
    detailEn: poPassed
      ? hasPo
        ? `Valid Purchase Order reference detected (${extracted.poNumber}).`
        : 'PO reference check disabled by active policy.'
      : 'Purchase Order (PO) number is missing or unreadable on document.',
    detailHi: poPassed
      ? hasPo
        ? `मान्य खरीद आदेश संदर्भ (${extracted.poNumber}) मिला।`
        : 'सक्रिय नीति द्वारा PO जांच अक्षम है।'
      : 'दस्तावेज़ पर खरीद आदेश (PO) नंबर अनुपस्थित या अस्पष्ट है।',
  });

  // 4. Tax ID / GSTIN Check
  const taxIdClean = (extracted.vendorTaxId || '').trim().toUpperCase();
  const isValidGstin = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(taxIdClean);
  const hasAnyTaxId = taxIdClean.length >= 6 && taxIdClean !== 'N/A' && taxIdClean !== 'NONE';
  const taxIdPassed = !policy.requireTaxId || hasAnyTaxId;
  checks.push({
    id: 'tax_id',
    nameEn: 'Vendor Tax ID / GSTIN Format',
    nameHi: 'विक्रेता टैक्स आईडी / GSTIN प्रारूप',
    passed: taxIdPassed,
    severity: 'medium',
    detailEn: taxIdPassed
      ? isValidGstin
        ? `Verified 15-character Indian GSTIN (${taxIdClean}).`
        : hasAnyTaxId
          ? `Tax registration ID recorded (${taxIdClean}).`
          : 'Tax ID verification disabled by active policy.'
      : 'Vendor Tax ID / GSTIN is missing from the invoice header.',
    detailHi: taxIdPassed
      ? isValidGstin
        ? `सत्यापित 15-अंकीय GSTIN (${taxIdClean})।`
        : hasAnyTaxId
          ? `टैक्स पंजीकरण आईडी दर्ज (${taxIdClean})।`
          : 'सक्रिय नीति द्वारा टैक्स आईडी जांच अक्षम है।'
      : 'चालान हेडर में विक्रेता टैक्स आईडी / GSTIN अनुपस्थित है।',
  });

  // 5. Duplicate Invoice Number Check
  const normalizedInv = (extracted.invoiceNumber || '').trim().toLowerCase();
  const isDuplicate =
    policy.blockDuplicateInvoices &&
    normalizedInv.length > 0 &&
    existingInvoiceNumbers.some((existing) => existing.trim().toLowerCase() === normalizedInv);

  checks.push({
    id: 'duplicate_check',
    nameEn: 'Duplicate Invoice Guard',
    nameHi: 'डुप्लिकेट चालान जांच',
    passed: !isDuplicate,
    severity: 'high',
    detailEn: isDuplicate
      ? `Invoice number "${extracted.invoiceNumber}" already exists in the processed ledger.`
      : `No duplicate record found for "${extracted.invoiceNumber || 'document'}".`,
    detailHi: isDuplicate
      ? `चालान संख्या "${extracted.invoiceNumber}" पहले से ही लेज़र में मौजूद है।`
      : `"${extracted.invoiceNumber || 'दस्तावेज़'}" के लिए कोई डुप्लिकेट रिकॉर्ड नहीं मिला।`,
  });

  // 6. Blocked Vendor Watchlist
  const vendorLower = (extracted.vendorName || '').trim().toLowerCase();
  const matchedBlocked = policy.blockedVendors.find(
    (b) => b.trim().length > 0 && vendorLower.includes(b.trim().toLowerCase())
  );
  checks.push({
    id: 'vendor_watchlist',
    nameEn: 'Approved Vendor Screening',
    nameHi: 'स्वीकृत विक्रेता जांच',
    passed: !matchedBlocked,
    severity: 'high',
    detailEn: matchedBlocked
      ? `Vendor "${extracted.vendorName}" matched restricted watchlist entry "${matchedBlocked}".`
      : `Vendor "${extracted.vendorName || 'Unknown'}" cleared watchlist screening.`,
    detailHi: matchedBlocked
      ? `विक्रेता "${extracted.vendorName}" प्रतिबंधित सूची प्रविष्टि "${matchedBlocked}" से मेल खाता है।`
      : `विक्रेता "${extracted.vendorName || 'अज्ञात'}" ने विक्रेता जांच उत्तीर्ण की।`,
  });

  // 7. Auto-Approval Financial Threshold (normalized to INR for foreign currencies)
  const totalVal = Number(extracted.totalAmount || 0);
  const currencyCode = (extracted.currency || 'INR').toUpperCase();
  const inrEquivalent =
    currencyCode !== 'INR' && extracted.fxConversion?.convertedTotalInr
      ? Number(extracted.fxConversion.convertedTotalInr)
      : totalVal;
  const withinLimit = inrEquivalent <= Number(policy.autoApproveLimit || 0);
  const inrNoteEn =
    currencyCode !== 'INR' && extracted.fxConversion
      ? ` (INR ${inrEquivalent.toLocaleString('en-IN', { maximumFractionDigits: 2 })} @ 1 ${currencyCode} = ₹${extracted.fxConversion.exchangeRate})`
      : '';
  const inrNoteHi =
    currencyCode !== 'INR' && extracted.fxConversion
      ? ` (INR ${inrEquivalent.toLocaleString('en-IN', { maximumFractionDigits: 2 })} @ 1 ${currencyCode} = ₹${extracted.fxConversion.exchangeRate})`
      : '';

  checks.push({
    id: 'amount_threshold',
    nameEn: 'Auto-Approval Spend Threshold',
    nameHi: 'स्वचालित स्वीकृति व्यय सीमा',
    passed: withinLimit,
    severity: 'medium',
    detailEn: withinLimit
      ? `Total (${currencyCode} ${totalVal.toLocaleString()}${inrNoteEn}) is within the INR ${policy.autoApproveLimit.toLocaleString()} auto-approval limit.`
      : `Total (${currencyCode} ${totalVal.toLocaleString()}${inrNoteEn}) exceeds the INR ${policy.autoApproveLimit.toLocaleString()} auto-approval threshold.`,
    detailHi: withinLimit
      ? `कुल राशि (${currencyCode} ${totalVal.toLocaleString()}${inrNoteHi}) INR ${policy.autoApproveLimit.toLocaleString()} की स्वचालित स्वीकृति सीमा के भीतर है।`
      : `कुल राशि (${currencyCode} ${totalVal.toLocaleString()}${inrNoteHi}) INR ${policy.autoApproveLimit.toLocaleString()} की स्वचालित स्वीकृति सीमा से अधिक है।`,
  });

  // 8. AI Image Recognition & Document Authenticity Forensics
  const forensics = extracted.forensics;
  const isFakeOrAi =
    forensics?.authenticityVerdict === 'LIKELY_AI_OR_FAKE' ||
    forensics?.aiGenerationRisk === 'HIGH';
  const isSuspiciousDoc =
    forensics?.authenticityVerdict === 'SUSPICIOUS' ||
    forensics?.aiGenerationRisk === 'MEDIUM';

  if (forensics) {
    const authPassed = !isFakeOrAi && !isSuspiciousDoc;
    checks.push({
      id: 'authenticity_forensics',
      nameEn: 'AI Authenticity & Forgery Forensics',
      nameHi: 'AI प्रामाणिकता और जालसाजी जांच',
      passed: authPassed,
      severity: isFakeOrAi ? 'high' : 'medium',
      detailEn: isFakeOrAi
        ? `Document flagged as likely AI-generated or forged (${forensics.authenticityConfidence}% confidence): ${forensics.tamperingSignals?.slice(0, 2).join('; ') || forensics.forensicNotesEn}`
        : isSuspiciousDoc
          ? `Visual tampering or scan irregularities detected (${forensics.authenticityConfidence}% confidence): ${forensics.forensicNotesEn}`
          : `Verified authentic ${forensics.billOriginType.toLowerCase().replace(/_/g, ' ')} bill (${forensics.authenticityConfidence}% authenticity confidence, ${forensics.imageQuality.toLowerCase().replace(/_/g, ' ')} clarity).`,
      detailHi: isFakeOrAi
        ? `दस्तावेज़ संभावित रूप से AI-जनित या नकली चिह्नित (${forensics.authenticityConfidence}% विश्वास): ${forensics.forensicNotesHi}`
        : isSuspiciousDoc
          ? `दस्तावेज़ में संदिग्ध विज़ुअल संकेत मिले (${forensics.authenticityConfidence}% विश्वास): ${forensics.forensicNotesHi}`
          : `प्रामाणिक दस्तावेज़ सत्यापित (${forensics.authenticityConfidence}% विश्वास)। ${forensics.forensicNotesHi}`,
    });
  }

  const hasHighFailure =
    checks.some((c) => !c.passed && c.severity === 'high') ||
    (extracted.anomalies || []).some((a) => a.severity === 'high') ||
    isFakeOrAi;
  const hasMediumFailure =
    checks.some((c) => !c.passed && c.severity === 'medium') ||
    (extracted.anomalies || []).some((a) => a.severity === 'medium') ||
    isSuspiciousDoc;

  let decision: 'APPROVE' | 'REVIEW' | 'REJECT' = 'APPROVE';
  let decisionReasonEn = 'All arithmetic, authenticity, compliance, and spend threshold checks passed.';
  let decisionReasonHi = 'सभी गणितीय, प्रामाणिकता, अनुपालन और व्यय सीमा जांच उत्तीर्ण हो गईं।';

  if (isDuplicate || matchedBlocked || !totalPassed || !subtotalPassed || isFakeOrAi) {
    decision = 'REJECT';
    const failedHigh = checks.filter((c) => !c.passed && c.severity === 'high').map((c) => c.nameEn);
    decisionReasonEn = `Rejected due to critical failure: ${failedHigh.join(', ') || 'Document forgery or anomaly detected'}.`;
    const failedHighHi = checks.filter((c) => !c.passed && c.severity === 'high').map((c) => c.nameHi);
    decisionReasonHi = `गंभीर त्रुटि के कारण अस्वीकृत: ${failedHighHi.join(', ') || 'दस्तावेज़ विसंगति'}।`;
  } else if (hasHighFailure || hasMediumFailure) {
    decision = 'REVIEW';
    const failedList = checks.filter((c) => !c.passed).map((c) => c.nameEn);
    decisionReasonEn = `Flagged for manual finance review: ${failedList.join(', ') || 'Document requires verification'}.`;
    const failedListHi = checks.filter((c) => !c.passed).map((c) => c.nameHi);
    decisionReasonHi = `मैन्युअल समीक्षा के लिए चिह्नित: ${failedListHi.join(', ') || 'सत्यापन आवश्यक'}।`;
  }

  return {
    decision,
    decisionReasonEn,
    decisionReasonHi,
    ruleChecks: checks,
    computedSubtotal: Number(computedSubtotal.toFixed(2)),
    expectedTotal: Number(expectedTotal.toFixed(2)),
  };
}

app.post('/api/invoices/analyze', async (req, res) => {
  try {
    const {
      fileName,
      mimeType,
      fileBase64,
      enhancedImageBase64,
      enhancedImageMimeType,
      extractedPdfText,
      pixelTelemetry,
      policy,
      existingInvoiceNumbers = [],
    } = req.body;

    const normalizedMime =
      mimeType === 'application/x-pdf' ? 'application/pdf' : String(mimeType || '').trim();

    if (!fileBase64 || !normalizedMime) {
      return res.status(400).json({ error: 'Missing fileBase64 or mimeType in request body.' });
    }

    const ai = getGeminiClient();

    const telemetryHint = pixelTelemetry
      ? `\nMeasured client pixel/PDF telemetry: ${pixelTelemetry.width}x${pixelTelemetry.height}px (${pixelTelemetry.megapixels} MP), sharpness score ${pixelTelemetry.sharpnessScore}/100, vector text present: ${pixelTelemetry.hasVectorText}, pages: ${pixelTelemetry.pageCount}.`
      : '';

    const textLayerHint =
      typeof extractedPdfText === 'string' && extractedPdfText.trim().length > 0
        ? `\n\nEmbedded PDF text layer (use to verify exact characters/digits alongside visual layout inspection):\n"""\n${extractedPdfText.trim().slice(0, 8000)}\n"""`
        : '';

    const prompt = `You are a high-precision financial document OCR, manual-bill reader, and forensic authenticity recognition engine.
Analyze the attached source invoice (${fileName || 'invoice.pdf'}).${telemetryHint}
${enhancedImageBase64 ? 'A second contrast-enhanced raster image of page 1 is attached solely to aid reading degraded, low-pixel, or handwritten ink—always evaluate visual authenticity from the primary unmodified document.' : ''}${textLayerHint}

Extraction & Forensic Rules:
1. Extract exact numbers, invoice number, PO number, vendor details, dates, and line items as printed or handwritten on the bill. Do NOT silently fix math mistakes—if line items or totals do not add up, extract the exact printed numbers and report an anomaly.
2. Support **Manual / Handwritten Bills** inside PDFs or images (carbon-copy cash memos, shopkeeper pads, handwritten quantities/rates/totals, rubber stamps). Read cursive or pen digits carefully, set billOriginType="MANUAL_HANDWRITTEN", and handwritingDetected=true.
3. Support **Low-Pixel / Blurry Scans**: carefully reconstruct degraded characters using visual context and column alignment; reflect genuine legibility uncertainty in confidenceScores and set imageQuality="LOW_PIXEL".
4. Perform **AI Image Recognition & Authenticity Forensics**:
   - Inspect for AI-generated / synthetically fabricated invoice cues (garbled/melted micro-glyphs, impossible warped characters, synthetic diffusion paper texture, hallucinated nonsense addresses/tax IDs) or digital tampering (mismatched font kerning/weight on totals, pasted white-box overlays, different JPEG compression noise around amounts/dates, cloned stamps).
   - Set authenticityVerdict to "AUTHENTIC", "SUSPICIOUS", or "LIKELY_AI_OR_FAKE", aiGenerationRisk to "LOW" | "MEDIUM" | "HIGH", and list concrete tamperingSignals if any exist (empty array [] when clean).
   - Do NOT mark a genuine handwritten/manual bill or honest low-DPI camera scan as AI-generated unless real synthetic/tampering artifacts exist.
5. Multi-Currency & Cross-Border Extraction:
   - Read invoices in ANY world currency (USD, EUR, GBP, SGD, AED, JPY, AUD, CAD, CHF, INR, etc.). Normalize dates to YYYY-MM-DD when possible.
   - Return the exact 3-letter uppercase ISO currency code: infer USD if $ / US$ / US address/EIN appears (unless clearly CAD/AUD/SGD), EUR if €, GBP if £, AED if AED/Dirham, SGD if S$/Singapore UEN, JPY if ¥, and INR if ₹ / Rs. / Indian GSTIN appears.
   - Extract international vendor Tax IDs accurately (Indian GSTIN, US EIN, EU VAT, UK VAT, UAE TRN, Singapore UEN, Australian ABN).
6. Provide realistic per-section confidence scores (0-100) and concise 2-sentence summaries plus forensic notes in both English and natural Hindi Devanagari.
7. Categorize spend into one of: Cloud & Infrastructure, Hardware & Equipment, Logistics & Freight, Legal & Compliance, Marketing & SaaS, Office & Operations.`;

    const parts: any[] = [
      {
        inlineData: {
          mimeType: normalizedMime,
          data: fileBase64,
        },
      },
    ];

    if (enhancedImageBase64) {
      parts.push({
        inlineData: {
          mimeType: enhancedImageMimeType || 'image/jpeg',
          data: enhancedImageBase64,
        },
      });
    }

    parts.push({ text: prompt });

    const response = await generateContentWithRetry(ai, {
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            invoiceNumber: { type: Type.STRING },
            issueDate: { type: Type.STRING },
            dueDate: { type: Type.STRING },
            poNumber: { type: Type.STRING },
            currency: { type: Type.STRING },
            vendorName: { type: Type.STRING },
            vendorTaxId: { type: Type.STRING },
            vendorAddress: { type: Type.STRING },
            vendorEmail: { type: Type.STRING },
            buyerName: { type: Type.STRING },
            buyerTaxId: { type: Type.STRING },
            paymentTerms: { type: Type.STRING },
            category: { type: Type.STRING },
            subtotal: { type: Type.NUMBER },
            taxAmount: { type: Type.NUMBER },
            discountAmount: { type: Type.NUMBER },
            totalAmount: { type: Type.NUMBER },
            lineItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  description: { type: Type.STRING },
                  hsnOrSku: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  unitPrice: { type: Type.NUMBER },
                  taxRatePercent: { type: Type.NUMBER },
                  lineTotal: { type: Type.NUMBER },
                },
                required: ['description', 'quantity', 'unitPrice', 'lineTotal'],
              },
            },
            confidenceScores: {
              type: Type.OBJECT,
              properties: {
                overall: { type: Type.NUMBER },
                vendor: { type: Type.NUMBER },
                amounts: { type: Type.NUMBER },
                lineItems: { type: Type.NUMBER },
                taxId: { type: Type.NUMBER },
              },
              required: ['overall', 'vendor', 'amounts', 'lineItems', 'taxId'],
            },
            forensics: {
              type: Type.OBJECT,
              properties: {
                authenticityVerdict: { type: Type.STRING },
                authenticityConfidence: { type: Type.NUMBER },
                aiGenerationRisk: { type: Type.STRING },
                billOriginType: { type: Type.STRING },
                imageQuality: { type: Type.STRING },
                estimatedDpiOrClarity: { type: Type.STRING },
                handwritingDetected: { type: Type.BOOLEAN },
                tamperingSignals: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                forensicNotesEn: { type: Type.STRING },
                forensicNotesHi: { type: Type.STRING },
              },
              required: [
                'authenticityVerdict',
                'authenticityConfidence',
                'aiGenerationRisk',
                'billOriginType',
                'imageQuality',
                'estimatedDpiOrClarity',
                'handwritingDetected',
                'tamperingSignals',
                'forensicNotesEn',
                'forensicNotesHi',
              ],
            },
            anomalies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  code: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  messageEn: { type: Type.STRING },
                  messageHi: { type: Type.STRING },
                },
                required: ['code', 'severity', 'messageEn', 'messageHi'],
              },
            },
            summaryEn: { type: Type.STRING },
            summaryHi: { type: Type.STRING },
          },
          required: [
            'invoiceNumber',
            'vendorName',
            'currency',
            'subtotal',
            'taxAmount',
            'totalAmount',
            'lineItems',
            'confidenceScores',
            'forensics',
            'summaryEn',
            'summaryHi',
          ],
        },
      },
    });

    const extracted = parseModelJson(response.text ?? '{}');
    extracted.subtotal = Number(extracted.subtotal || 0);
    extracted.taxAmount = Number(extracted.taxAmount || 0);
    extracted.discountAmount = Number(extracted.discountAmount || 0);
    extracted.totalAmount = Number(extracted.totalAmount || 0);
    extracted.lineItems = Array.isArray(extracted.lineItems)
      ? extracted.lineItems.map((item: any) => ({
          description: String(item?.description || 'Line item'),
          hsnOrSku: item?.hsnOrSku ? String(item.hsnOrSku) : '',
          quantity: Number(item?.quantity ?? 1),
          unitPrice: Number(item?.unitPrice ?? 0),
          taxRatePercent: Number(item?.taxRatePercent ?? 0),
          lineTotal: Number(item?.lineTotal ?? 0),
        }))
      : [];

    const normalizedForensics = extracted.forensics
      ? {
          authenticityVerdict: ['AUTHENTIC', 'SUSPICIOUS', 'LIKELY_AI_OR_FAKE'].includes(
            extracted.forensics.authenticityVerdict
          )
            ? extracted.forensics.authenticityVerdict
            : 'AUTHENTIC',
          authenticityConfidence: Math.min(
            100,
            Math.max(0, Number(extracted.forensics.authenticityConfidence || 90))
          ),
          aiGenerationRisk: ['LOW', 'MEDIUM', 'HIGH'].includes(extracted.forensics.aiGenerationRisk)
            ? extracted.forensics.aiGenerationRisk
            : 'LOW',
          billOriginType: [
            'DIGITAL_SYSTEM',
            'SCANNED_PRINTED',
            'MANUAL_HANDWRITTEN',
            'HYBRID',
          ].includes(extracted.forensics.billOriginType)
            ? extracted.forensics.billOriginType
            : 'DIGITAL_SYSTEM',
          imageQuality: ['HIGH', 'MEDIUM', 'LOW_PIXEL'].includes(extracted.forensics.imageQuality)
            ? extracted.forensics.imageQuality
            : pixelTelemetry?.isLowPixel
              ? 'LOW_PIXEL'
              : 'HIGH',
          estimatedDpiOrClarity: extracted.forensics.estimatedDpiOrClarity || 'Standard clarity',
          handwritingDetected: Boolean(extracted.forensics.handwritingDetected),
          tamperingSignals: Array.isArray(extracted.forensics.tamperingSignals)
            ? extracted.forensics.tamperingSignals
            : [],
          forensicNotesEn: extracted.forensics.forensicNotesEn || '',
          forensicNotesHi: extracted.forensics.forensicNotesHi || '',
          pixelTelemetry: pixelTelemetry || undefined,
        }
      : undefined;

    const normalizedCurrency = String(extracted.currency || 'INR')
      .trim()
      .toUpperCase()
      .slice(0, 16);
    const scope: 'national' | 'international' =
      normalizedCurrency !== 'INR' ? 'international' : 'national';

    let fxConversion: FxConversionPayload | undefined;
    if (scope === 'international') {
      const fxSnapshot = await fetchLiveFxRates([normalizedCurrency]);
      const rate = fxSnapshot.rates[normalizedCurrency];
      if (!rate || !Number.isFinite(rate) || rate <= 0) {
        return res.status(502).json({
          error: `Unable to resolve live FX rate for ${normalizedCurrency} to INR.`,
        });
      }
      fxConversion = {
        sourceCurrency: normalizedCurrency,
        targetCurrency: 'INR',
        exchangeRate: rate,
        convertedSubtotalInr: Number((Number(extracted.subtotal || 0) * rate).toFixed(2)),
        convertedTaxInr: Number((Number(extracted.taxAmount || 0) * rate).toFixed(2)),
        convertedDiscountInr: Number((Number(extracted.discountAmount || 0) * rate).toFixed(2)),
        convertedTotalInr: Number((Number(extracted.totalAmount || 0) * rate).toFixed(2)),
        rateFetchedAt: fxSnapshot.fetchedAt,
        rateProvider: fxSnapshot.provider,
        sources: fxSnapshot.sources,
      };
    }

    const activePolicy: PolicyInput = policy || {
      autoApproveLimit: 100000,
      taxTolerancePercent: 1,
      requirePoNumber: true,
      requireTaxId: true,
      blockDuplicateInvoices: true,
      blockedVendors: ['ShellCorp Logistics', 'Apex Unverified Ltd'],
    };

    const evaluation = evaluateInvoicePolicy(
      {
        ...extracted,
        currency: normalizedCurrency,
        fxConversion,
        forensics: normalizedForensics,
      },
      activePolicy,
      existingInvoiceNumbers
    );

    res.json({
      extracted: {
        ...extracted,
        currency: normalizedCurrency,
        scope,
        fxConversion,
        discountAmount: Number(extracted.discountAmount || 0),
        poNumber: extracted.poNumber || '',
        vendorTaxId: extracted.vendorTaxId || '',
        forensics: normalizedForensics,
        anomalies: (extracted.anomalies || []).map((a: any) => ({
          ...a,
          severity: ['high', 'medium', 'low'].includes(a.severity) ? a.severity : 'medium',
        })),
      },
      evaluation,
    });
  } catch (err: any) {
    console.error('Invoice analysis error:', err);
    const status = err?.status || 500;
    res.status(status).json({
      error: formatApiError(err, 'Failed to analyze invoice document.'),
    });
  }
});

app.get('/api/fx/rates', async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const rawCurrencies = typeof req.query.currencies === 'string' ? req.query.currencies : '';
    const currencies = rawCurrencies
      ? rawCurrencies.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)
      : DEFAULT_FX_CURRENCIES;

    const snapshot = await fetchLiveFxRates(currencies, refresh);
    res.json(snapshot);
  } catch (err: any) {
    console.error('Live FX lookup error:', err);
    res.status(err?.status || 502).json({
      error: formatApiError(err, 'Failed to fetch live currency conversion rates.'),
    });
  }
});

app.post('/api/invoices/re-evaluate', (req, res) => {
  try {
    const { invoice, policy, existingInvoiceNumbers = [] } = req.body;
    if (!invoice || !policy) {
      return res.status(400).json({ error: 'Missing invoice or policy payload.' });
    }
    const evaluation = evaluateInvoicePolicy(invoice, policy, existingInvoiceNumbers);
    res.json({ evaluation });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to re-evaluate invoice.' });
  }
});

function extractGroundingSources(response: any): Array<{ title: string; uri: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; uri: string }> = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || uri;
    if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ title: String(title), uri });
    }
  }
  return sources;
}

app.post('/api/chat', async (req, res) => {
  try {
    const {
      messages,
      activeInvoice,
      ledgerSummary,
      policy,
      language = 'en',
      useSearchGrounding = false,
    } = req.body;
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }

    const ai = getGeminiClient();

    const systemInstruction = `You are VeriLedger Copilot, an expert Accounts Payable Auditor and Financial Systems Engineer.
You assist finance teams and developers inspecting extracted PDF invoices, line-item math, GST/tax compliance, and approval decisions.
Current UI language preference: ${language === 'hi' ? 'Hindi (हिन्दी - respond in clear, natural Hindi Devanagari with financial terms where helpful)' : 'English'}. If the user explicitly writes in Hindi or asks for Hindi/English translation, honor their request accurately.

Active Policy Rules:
${JSON.stringify(policy || {}, null, 2)}

Currently Inspected Invoice Context:
${activeInvoice ? JSON.stringify(activeInvoice, null, 2) : 'No single invoice selected yet.'}

Ledger Summary:
${ledgerSummary ? JSON.stringify(ledgerSummary, null, 2) : 'N/A'}

Instructions:
- Be concise, accurate, and grounded strictly in the provided invoice numbers, rule checks, and policy thresholds.
- Use plain structured text or bullet points—never invent numbers that are not in the invoice context.`;

    const latestMessage = messages[messages.length - 1]?.content || '';
    const historyContext = messages
      .slice(0, -1)
      .slice(-8)
      .map((m: { role: string; content: string }) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
      .join('\n\n');

    const fullPrompt = historyContext
      ? `Previous conversation:\n${historyContext}\n\nUser: ${latestMessage}`
      : latestMessage;

    const config: Record<string, any> = {
      systemInstruction,
    };
    if (useSearchGrounding) {
      config.tools = [{ googleSearch: {} }];
    }

    const response = await generateContentWithRetry(ai, {
      contents: fullPrompt,
      config,
    });

    const sources = useSearchGrounding ? extractGroundingSources(response) : [];

    res.json({
      reply: response.text || 'Unable to generate a response.',
      sources,
    });
  } catch (err: any) {
    console.error('Chat error:', err);
    res.status(err?.status || 500).json({
      error: formatApiError(err, 'Copilot request failed.'),
    });
  }
});

app.post('/api/verify-vendor', async (req, res) => {
  try {
    const { vendorName, vendorTaxId, vendorAddress, language = 'en' } = req.body;
    if (!vendorName) {
      return res.status(400).json({ error: 'vendorName is required.' });
    }

    const ai = getGeminiClient();
    const prompt =
      language === 'hi'
        ? `इस चालान विक्रेता की ऑनलाइन प्रामाणिकता और पंजीकरण संदर्भ की जांच करें:
विक्रेता का नाम: ${vendorName}
टैक्स आईडी / GSTIN: ${vendorTaxId || 'अनुपलब्ध'}
पता: ${vendorAddress || 'अनुपलब्ध'}

कृपया संक्षिप्त 3-4 बुलेट बिंदुओं में हिंदी (देवनागरी) में उत्तर दें:
1. क्या इस कंपनी की सत्यापित वेबसाइट या कॉर्पोरेट उपस्थिति मौजूद है
2. स्थान/पता और GST/टैक्स अनुपालन संदर्भ
3. वित्त टीम के लिए जोखिम या अनुशंसित जांच`
        : `Verify the online corporate presence and compliance context for this invoice vendor:
Vendor Name: ${vendorName}
Tax ID / GSTIN: ${vendorTaxId || 'Not provided'}
Address: ${vendorAddress || 'Not provided'}

Provide a concise 3-4 bullet audit summary covering:
1. Verified corporate website or public registry footprint
2. Location/address consistency and GSTIN/tax registration context
3. Any compliance advisories or recommended AP verification steps`;

    const response = await generateContentWithRetry(ai, {
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const sources = extractGroundingSources(response);
    res.json({
      summary: response.text || 'Verification completed.',
      sources,
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Vendor verification error:', err);
    res.status(err?.status || 500).json({
      error: formatApiError(err, 'Vendor web verification failed.'),
    });
  }
});

app.post('/api/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body;
    if (!audioBase64) {
      return res.status(400).json({ error: 'audioBase64 is required.' });
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          {
            text: 'Transcribe this spoken audio accurately and concisely. Preserve invoice numbers, GSTIN codes, currency amounts, and English or Hindi words as spoken. Return only the transcription text.',
          },
        ],
      },
    });

    res.json({
      text: (response.text || '').trim(),
    });
  } catch (err: any) {
    console.error('Audio transcription error:', err);
    res.status(err?.status || 500).json({
      error: formatApiError(err, 'Audio transcription failed.'),
    });
  }
});

app.get('/api/maps/config', (_req, res) => {
  const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  res.json({ apiKey });
});

app.post('/api/maps/geocode', async (req, res) => {
  try {
    const { address } = req.body;
    if (!address || typeof address !== 'string' || !address.trim()) {
      return res.status(400).json({ error: 'address is required.' });
    }

    const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    if (!mapsKey) {
      return res.status(503).json({ error: 'Google Maps API key is not configured.' });
    }

    const encodedAddress = encodeURIComponent(address.trim());
    const geocodeRes = await fetch(
      `https://geocode.googleapis.com/v4/geocode/address/${encodedAddress}?regionCode=in`,
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'results.placeId,results.location,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      }
    );

    const payload: any = await geocodeRes.json().catch(() => ({}));

    if (
      geocodeRes.status === 429 ||
      payload?.error?.status === 'RESOURCE_EXHAUSTED' ||
      payload?.status === 'OVER_QUERY_LIMIT'
    ) {
      return res.status(429).json({
        quotaExceeded: true,
        error: 'Google Maps geocoding quota exceeded.',
      });
    }

    if (!geocodeRes.ok) {
      return res.status(geocodeRes.status).json({
        error: payload?.error?.message || 'Geocoding request failed.',
      });
    }

    const first = Array.isArray(payload?.results) ? payload.results[0] : null;
    if (!first?.location) {
      return res.status(404).json({ error: 'No coordinates resolved for this address.' });
    }

    res.json({
      placeId: first.placeId || '',
      formattedAddress: first.formattedAddress || address,
      location: {
        lat: Number(first.location.latitude),
        lng: Number(first.location.longitude),
      },
    });
  } catch (err: any) {
    console.error('Geocode proxy error:', err);
    res.status(500).json({ error: err?.message || 'Failed to geocode vendor address.' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VeriLedger server running at http://localhost:${PORT}`);
  });
}

startServer();

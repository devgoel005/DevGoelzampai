export type DecisionStatus = 'APPROVE' | 'REVIEW' | 'REJECT';
export type AppView =
  | 'dashboard'
  | 'workbench'
  | 'international'
  | 'details'
  | 'ledger'
  | 'policy'
  | 'analytics'
  | 'map';
export type InvoiceScope = 'national' | 'international';
export type Language = 'en' | 'hi';
export type ThemeMode = 'light' | 'dark';

export type AuthenticityVerdict = 'AUTHENTIC' | 'SUSPICIOUS' | 'LIKELY_AI_OR_FAKE';
export type BillOriginType = 'DIGITAL_SYSTEM' | 'SCANNED_PRINTED' | 'MANUAL_HANDWRITTEN' | 'HYBRID';
export type ImageQualityLevel = 'HIGH' | 'MEDIUM' | 'LOW_PIXEL';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface ImagePixelTelemetry {
  width: number;
  height: number;
  megapixels: number;
  sharpnessScore: number;
  hasVectorText: boolean;
  pageCount: number;
  isLowPixel: boolean;
}

export interface DocumentForensics {
  authenticityVerdict: AuthenticityVerdict;
  authenticityConfidence: number;
  aiGenerationRisk: RiskLevel;
  billOriginType: BillOriginType;
  imageQuality: ImageQualityLevel;
  estimatedDpiOrClarity: string;
  handwritingDetected: boolean;
  tamperingSignals: string[];
  forensicNotesEn: string;
  forensicNotesHi: string;
  pixelTelemetry?: ImagePixelTelemetry;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface FxConversionInfo {
  sourceCurrency: string;
  targetCurrency: 'INR';
  exchangeRate: number;
  convertedSubtotalInr: number;
  convertedTaxInr: number;
  convertedDiscountInr: number;
  convertedTotalInr: number;
  rateFetchedAt: string;
  rateProvider: string;
  sources?: GroundingSource[];
}

export interface FxRatesSnapshot {
  baseTarget: 'INR';
  rates: Record<string, number>;
  fetchedAt: string;
  provider: string;
  sources: GroundingSource[];
}

export interface VendorVerificationResult {
  summary: string;
  sources: GroundingSource[];
  checkedAt: string;
}

export interface LineItem {
  description: string;
  hsnOrSku?: string;
  quantity: number;
  unitPrice: number;
  taxRatePercent: number;
  lineTotal: number;
}

export interface ConfidenceScores {
  overall: number;
  vendor: number;
  amounts: number;
  lineItems: number;
  taxId: number;
}

export interface DocumentAnomaly {
  code: string;
  severity: 'high' | 'medium' | 'low';
  messageEn: string;
  messageHi: string;
}

export interface RuleCheck {
  id: string;
  nameEn: string;
  nameHi: string;
  passed: boolean;
  severity: 'high' | 'medium' | 'low';
  detailEn: string;
  detailHi: string;
}

export interface PolicyConfig {
  autoApproveLimit: number;
  taxTolerancePercent: number;
  requirePoNumber: boolean;
  requireTaxId: boolean;
  blockDuplicateInvoices: boolean;
  blockedVendors: string[];
}

export interface InvoiceRecord {
  id: string;
  fileName: string;
  mimeType: string;
  pdfUrl?: string;
  uploadedAt: string;
  processingMs: number;
  source: 'uploaded' | 'sample' | 'ledger';
  scope?: InvoiceScope;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  poNumber: string;
  currency: string;
  vendorName: string;
  vendorTaxId: string;
  vendorAddress: string;
  vendorEmail: string;
  buyerName: string;
  buyerTaxId: string;
  paymentTerms: string;
  category: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  computedSubtotal: number;
  expectedTotal: number;
  fxConversion?: FxConversionInfo;
  lineItems: LineItem[];
  confidenceScores: ConfidenceScores;
  anomalies: DocumentAnomaly[];
  ruleChecks: RuleCheck[];
  forensics?: DocumentForensics;
  decision: DecisionStatus;
  manualOverride?: DecisionStatus;
  auditNote?: string;
  decisionReasonEn: string;
  decisionReasonHi: string;
  summaryEn: string;
  summaryHi: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: GroundingSource[];
}

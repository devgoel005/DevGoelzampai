import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { InvoiceRecord } from '../types/invoice';

export interface SampleFixtureSpec {
  id: string;
  scope: 'national' | 'international';
  labelEn: string;
  labelHi: string;
  tagEn: string;
  tagHi: string;
  fileName: string;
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
  items: Array<{
    description: string;
    hsn: string;
    qty: number;
    rate: number;
    taxPct: number;
  }>;
  statedSubtotal: number;
  statedTax: number;
  statedDiscount: number;
  statedTotal: number;
  notes?: string;
  renderKind?: 'vector' | 'manual-lowres';
}

export const SAMPLE_FIXTURES: SampleFixtureSpec[] = [
  {
    id: 'fixture-clean-gst',
    scope: 'national',
    labelEn: 'Clean GST Tax Invoice',
    labelHi: 'स्वच्छ GST टैक्स चालान',
    tagEn: 'Expected: Approve',
    tagHi: 'अपेक्षित: स्वीकृत',
    fileName: 'INV-2026-0914-KinetixCloud.pdf',
    invoiceNumber: 'INV-2026-0914',
    issueDate: '2026-11-18',
    dueDate: '2026-12-18',
    poNumber: 'PO-44890',
    currency: 'INR',
    vendorName: 'Kinetix Cloud Infrastructure Pvt Ltd',
    vendorTaxId: '29AABCK4821M1Z7',
    vendorAddress: '14th Floor, Prestige Trade Tower, Bengaluru 560001',
    vendorEmail: 'billing@kinetixcloud.in',
    buyerName: 'VeriLedger Technologies Pvt Ltd',
    buyerTaxId: '27AADCV9012K1Z4',
    paymentTerms: 'Net 30',
    items: [
      { description: 'Dedicated GPU Inference Cluster (A100 Node x2)', hsn: '998315', qty: 2, rate: 24000, taxPct: 18 },
      { description: 'Managed PostgreSQL High-Availability Storage', hsn: '998315', qty: 1, rate: 16500, taxPct: 18 },
      { description: 'Enterprise VPC Egress & WAF Protection', hsn: '998316', qty: 1, rate: 8500, taxPct: 18 },
    ],
    statedSubtotal: 73000,
    statedTax: 13140,
    statedDiscount: 0,
    statedTotal: 86140,
    notes: 'Thank you for your business. Remit via NEFT/RTGS within 30 days.',
  },
  {
    id: 'fixture-high-value',
    scope: 'national',
    labelEn: 'High-Value Hardware Purchase',
    labelHi: 'उच्च-मूल्य हार्डवेयर खरीद',
    tagEn: 'Expected: Review',
    tagHi: 'अपेक्षित: समीक्षा',
    fileName: 'INV-2026-0919-DeccanSystems.pdf',
    invoiceNumber: 'INV-2026-0919',
    issueDate: '2026-11-22',
    dueDate: '2026-12-22',
    poNumber: 'PO-44912',
    currency: 'INR',
    vendorName: 'Deccan Enterprise Hardware Systems',
    vendorTaxId: '27AAACD7719P1Z9',
    vendorAddress: 'Plot 18, MIDC Industrial Estate, Pune 411018',
    vendorEmail: 'ar@deccansystems.co.in',
    buyerName: 'VeriLedger Technologies Pvt Ltd',
    buyerTaxId: '27AADCV9012K1Z4',
    paymentTerms: 'Net 30',
    items: [
      { description: 'Rackmount Server Chassis 2U Dual Xeon', hsn: '847150', qty: 2, rate: 62000, taxPct: 18 },
      { description: '100GbE Managed Core Fiber Switch', hsn: '851762', qty: 1, rate: 38000, taxPct: 18 },
    ],
    statedSubtotal: 162000,
    statedTax: 29160,
    statedDiscount: 5000,
    statedTotal: 186160,
    notes: 'Hardware warranty covered for 36 months onsite.',
  },
  {
    id: 'fixture-math-mismatch',
    scope: 'national',
    labelEn: 'Tax Mismatch & Missing PO',
    labelHi: 'गणित त्रुटि और गुम PO',
    tagEn: 'Expected: Reject',
    tagHi: 'अपेक्षित: अस्वीकृत',
    fileName: 'INV-2026-0925-VanguardFreight.pdf',
    invoiceNumber: 'INV-2026-0925',
    issueDate: '2026-11-24',
    dueDate: '2026-12-09',
    poNumber: '',
    currency: 'INR',
    vendorName: 'Vanguard Express Freight Carriers',
    vendorTaxId: '07AAACV3310R1Z2',
    vendorAddress: 'Sector 18, Cargo Complex, Gurugram 122015',
    vendorEmail: 'accounts@vanguardfreight.in',
    buyerName: 'VeriLedger Technologies Pvt Ltd',
    buyerTaxId: '27AADCV9012K1Z4',
    paymentTerms: 'Net 15',
    items: [
      { description: 'Air Cargo Priority Pallet Delivery (DEL-BLR)', hsn: '996511', qty: 3, rate: 12000, taxPct: 18 },
      { description: 'Cold-Chain Tamper-Evident Packaging', hsn: '392310', qty: 10, rate: 950, taxPct: 18 },
    ],
    // Intentional math error on invoice: 3*12000 + 10*950 = 45500, but stated subtotal is 49500 and total is inflated!
    statedSubtotal: 49500,
    statedTax: 8910,
    statedDiscount: 0,
    statedTotal: 61200,
    notes: 'Urgent dispatch surcharge applied manually.',
  },
  {
    id: 'fixture-manual-lowres',
    scope: 'national',
    labelEn: 'Manual Handwritten Bill (Low-Pixel)',
    labelHi: 'हस्तलिखित बिल (कम पिक्सेल स्कैन)',
    tagEn: 'OCR + Forensics',
    tagHi: 'OCR + प्रामाणिकता',
    fileName: 'INV-2026-0931-SharmaStationers-Scan.pdf',
    invoiceNumber: 'INV-2026-0931',
    issueDate: '2026-11-26',
    dueDate: '2026-12-11',
    poNumber: 'PO-44960',
    currency: 'INR',
    vendorName: 'Sharma Paper & Office Mart',
    vendorTaxId: '07AAACS4912D1Z4',
    vendorAddress: 'Chawri Bazar, Old Delhi 110006',
    vendorEmail: 'sharmamart.delhi@gmail.com',
    buyerName: 'VeriLedger Technologies Pvt Ltd',
    buyerTaxId: '27AADCV9012K1Z4',
    paymentTerms: 'Net 15',
    items: [
      { description: 'A4 Copier Paper Boxes (5000 sheets x4)', hsn: '480256', qty: 4, rate: 2250, taxPct: 12 },
      { description: 'Thermal Receipt Rolls & Archival Binders', hsn: '482010', qty: 10, rate: 450, taxPct: 12 },
    ],
    statedSubtotal: 13500,
    statedTax: 1620,
    statedDiscount: 0,
    statedTotal: 15120,
    notes: 'Cash Memo #931 - Paid by Corporate Card / Stamp Verified',
    renderKind: 'manual-lowres',
  },
  {
    id: 'fixture-intl-usd',
    scope: 'international',
    labelEn: 'US Cloud & AI Compute (USD)',
    labelHi: 'US क्लाउड और AI कंप्यूट (USD)',
    tagEn: 'USD -> INR Live FX',
    tagHi: 'USD -> INR लाइव FX',
    fileName: 'INV-INTL-2026-409-ApexSiliconUS.pdf',
    invoiceNumber: 'INV-INTL-2026-409',
    issueDate: '2026-11-27',
    dueDate: '2026-12-27',
    poNumber: 'PO-45018',
    currency: 'USD',
    vendorName: 'Apex Silicon Cloud Services Inc.',
    vendorTaxId: '74-3910482',
    vendorAddress: '401 Congress Ave, Austin, TX 78701, United States',
    vendorEmail: 'ar@apexsilicon.com',
    buyerName: 'VeriLedger Technologies Pvt Ltd',
    buyerTaxId: '27AADCV9012K1Z4',
    paymentTerms: 'Net 30 (USD Wire)',
    items: [
      { description: 'Enterprise Inference API Credits (US-East)', hsn: 'CLOUD-API', qty: 2, rate: 360, taxPct: 8 },
      { description: 'Dedicated Zero-Retention Security Vault', hsn: 'SEC-VAULT', qty: 1, rate: 180, taxPct: 8 },
    ],
    statedSubtotal: 900,
    statedTax: 72,
    statedDiscount: 0,
    statedTotal: 972,
    notes: 'Billed in USD ($972.00). Convert to INR at live Google FX spot rate.',
  },
  {
    id: 'fixture-intl-eur',
    scope: 'international',
    labelEn: 'EU SaaS Compliance Suite (EUR)',
    labelHi: 'EU SaaS अनुपालन सूट (EUR)',
    tagEn: 'EUR -> INR Live FX',
    tagHi: 'EUR -> INR लाइव FX',
    fileName: 'INV-INTL-2026-512-NordicFinTech.pdf',
    invoiceNumber: 'INV-INTL-2026-512',
    issueDate: '2026-11-28',
    dueDate: '2026-12-28',
    poNumber: 'PO-45044',
    currency: 'EUR',
    vendorName: 'Nordic FinTech Compliance GmbH',
    vendorTaxId: 'DE312894015',
    vendorAddress: 'Friedrichstrasse 114A, 10117 Berlin, Germany',
    vendorEmail: 'billing@nordicfintech.eu',
    buyerName: 'VeriLedger Technologies Pvt Ltd',
    buyerTaxId: '27AADCV9012K1Z4',
    paymentTerms: 'Net 30 (SEPA)',
    items: [
      { description: 'Cross-Border KYC & AML Sanctions Module', hsn: 'EU-AML-10', qty: 1, rate: 1400, taxPct: 19 },
    ],
    statedSubtotal: 1400,
    statedTax: 266,
    statedDiscount: 0,
    statedTotal: 1666,
    notes: 'Reverse-charge / German VAT 19% included. Billed in EUR.',
  },
];

async function renderManualLowResPdf(spec: SampleFixtureSpec): Promise<{ blob: Blob; base64: string }> {
  // Intentionally low-pixel (~540x760) scanned manual cash-memo raster embedded into an A4 PDF
  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 760;
  const ctx = canvas.getContext('2d')!;

  // Warm aged paper background + slight grain
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90,75,55,0.06)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }

  // Slight realistic scanner tilt
  ctx.save();
  ctx.translate(270, 380);
  ctx.rotate(-0.012);
  ctx.translate(-270, -380);

  // Ruled ledger border & header
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, 492, 712);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('CASH / CREDIT MEMO — MANUAL TAX BILL', 38, 56);
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(spec.vendorName.toUpperCase(), 38, 82);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText(`GSTIN: ${spec.vendorTaxId}`, 38, 102);
  ctx.fillText(spec.vendorAddress, 38, 120);

  // Handwritten blue-ink pen details
  ctx.fillStyle = '#1d3b8b';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText(`Bill No: ${spec.invoiceNumber}`, 330, 152);
  ctx.fillText(`Date: ${spec.issueDate}`, 330, 174);
  ctx.fillText(`PO Ref: ${spec.poNumber}`, 330, 196);
  ctx.fillText(`Billed To: ${spec.buyerName}`, 38, 168);
  ctx.fillText(`Buyer GSTIN: ${spec.buyerTaxId}`, 38, 190);

  // Ruled table lines
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(24, 218);
  ctx.lineTo(516, 218);
  ctx.moveTo(24, 246);
  ctx.lineTo(516, 246);
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('Particulars (Handwritten)', 36, 236);
  ctx.fillText('HSN', 255, 236);
  ctx.fillText('Qty', 315, 236);
  ctx.fillText('Rate', 365, 236);
  ctx.fillText('Amount', 440, 236);

  let y = 278;
  ctx.fillStyle = '#1d3b8b';
  ctx.font = 'italic 14px Georgia, serif';
  for (const item of spec.items) {
    ctx.fillText(item.description.slice(0, 32), 36, y);
    ctx.fillText(item.hsn, 255, y);
    ctx.fillText(String(item.qty), 320, y);
    ctx.fillText(String(item.rate), 365, y);
    ctx.fillText((item.qty * item.rate).toFixed(2), 440, y);
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(24, y + 12);
    ctx.lineTo(516, y + 12);
    ctx.stroke();
    y += 42;
  }

  // Handwritten Totals
  y += 28;
  ctx.fillStyle = '#1d3b8b';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(`Sub Total: INR ${spec.statedSubtotal.toFixed(2)}`, 315, y);
  y += 24;
  ctx.fillText(`GST (12%): INR ${spec.statedTax.toFixed(2)}`, 315, y);
  y += 28;
  ctx.font = 'italic bold 16px Georgia, serif';
  ctx.fillText(`GRAND TOTAL: INR ${spec.statedTotal.toFixed(2)}`, 290, y);

  // Rubber Stamp seal
  ctx.save();
  ctx.translate(145, 560);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-72, -26, 144, 52);
  ctx.fillStyle = 'rgba(185, 28, 28, 0.72)';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('SHARMA MART', -46, -4);
  ctx.fillText('STAMP VERIFIED', -56, 14);
  ctx.restore();

  ctx.restore();

  // Export JPEG at moderate quality to simulate low-pixel camera scan, then embed inside PDF
  const dataUrl = canvas.toDataURL('image/jpeg', 0.58);
  const jpgBytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const jpgImage = await pdfDoc.embedJpg(jpgBytes);
  page.drawImage(jpgImage, { x: 0, y: 0, width: 595.28, height: 841.89 });

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  return { blob, base64: uint8ToBase64(bytes) };
}

export async function generateSampleInvoicePdf(spec: SampleFixtureSpec): Promise<{ blob: Blob; base64: string }> {
  if (spec.renderKind === 'manual-lowres') {
    return renderManualLowResPdf(spec);
  }
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const dark = rgb(0.08, 0.1, 0.14);
  const muted = rgb(0.4, 0.45, 0.52);
  const line = rgb(0.84, 0.87, 0.9);
  const accent = rgb(0.09, 0.28, 0.58);

  let y = 790;

  // Header bar
  page.drawText('TAX INVOICE', { x: 48, y, size: 22, font: fontBold, color: accent });
  page.drawText(`Invoice #: ${spec.invoiceNumber}`, { x: 380, y: y + 4, size: 11, font: fontBold, color: dark });
  y -= 18;
  page.drawText(`Issue Date: ${spec.issueDate}`, { x: 380, y, size: 9.5, font: fontRegular, color: muted });
  y -= 14;
  page.drawText(`Due Date: ${spec.dueDate}`, { x: 380, y, size: 9.5, font: fontRegular, color: muted });
  y -= 14;
  page.drawText(`PO Number: ${spec.poNumber || 'N/A'}`, { x: 380, y, size: 9.5, font: fontRegular, color: muted });

  // Vendor block
  y = 752;
  page.drawText(spec.vendorName, { x: 48, y, size: 12, font: fontBold, color: dark });
  y -= 15;
  page.drawText(`GSTIN / Tax ID: ${spec.vendorTaxId}`, { x: 48, y, size: 9.5, font: fontRegular, color: muted });
  y -= 14;
  page.drawText(spec.vendorAddress, { x: 48, y, size: 9.5, font: fontRegular, color: muted });
  y -= 14;
  page.drawText(`Email: ${spec.vendorEmail}`, { x: 48, y, size: 9.5, font: fontRegular, color: muted });

  // Divider
  y -= 20;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: line });

  // Bill To
  y -= 20;
  page.drawText('BILL TO', { x: 48, y, size: 8.5, font: fontBold, color: muted });
  page.drawText('PAYMENT TERMS', { x: 380, y, size: 8.5, font: fontBold, color: muted });
  y -= 15;
  page.drawText(spec.buyerName, { x: 48, y, size: 10.5, font: fontBold, color: dark });
  page.drawText(`${spec.paymentTerms} (${spec.currency})`, { x: 380, y, size: 10, font: fontRegular, color: dark });
  y -= 14;
  page.drawText(`Buyer GSTIN: ${spec.buyerTaxId}`, { x: 48, y, size: 9.5, font: fontRegular, color: muted });

  // Table header
  y -= 32;
  page.drawRectangle({ x: 48, y: y - 6, width: 499, height: 22, color: rgb(0.95, 0.96, 0.98) });
  page.drawText('Description', { x: 54, y, size: 9, font: fontBold, color: dark });
  page.drawText('HSN', { x: 270, y, size: 9, font: fontBold, color: dark });
  page.drawText('Qty', { x: 330, y, size: 9, font: fontBold, color: dark });
  page.drawText('Unit Price', { x: 380, y, size: 9, font: fontBold, color: dark });
  page.drawText('Tax', { x: 448, y, size: 9, font: fontBold, color: dark });
  page.drawText('Amount', { x: 492, y, size: 9, font: fontBold, color: dark });

  y -= 24;
  for (const item of spec.items) {
    const lineAmount = item.qty * item.rate;
    page.drawText(item.description.slice(0, 42), { x: 54, y, size: 9.5, font: fontRegular, color: dark });
    page.drawText(item.hsn, { x: 270, y, size: 9, font: fontRegular, color: muted });
    page.drawText(String(item.qty), { x: 334, y, size: 9.5, font: fontRegular, color: dark });
    page.drawText(item.rate.toFixed(2), { x: 380, y, size: 9.5, font: fontRegular, color: dark });
    page.drawText(`${item.taxPct}%`, { x: 448, y, size: 9, font: fontRegular, color: muted });
    page.drawText(lineAmount.toFixed(2), { x: 492, y, size: 9.5, font: fontBold, color: dark });
    y -= 10;
    page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 0.5, color: line });
    y -= 16;
  }

  // Totals block
  y -= 14;
  const drawSummaryRow = (label: string, value: string, bold = false) => {
    page.drawText(label, { x: 365, y, size: bold ? 11 : 9.5, font: bold ? fontBold : fontRegular, color: bold ? dark : muted });
    page.drawText(value, { x: 472, y, size: bold ? 11 : 9.5, font: bold ? fontBold : fontRegular, color: dark });
    y -= 18;
  };

  drawSummaryRow('Subtotal:', `${spec.currency} ${spec.statedSubtotal.toFixed(2)}`);
  drawSummaryRow('Tax (GST):', `${spec.currency} ${spec.statedTax.toFixed(2)}`);
  if (spec.statedDiscount > 0) {
    drawSummaryRow('Discount:', `-${spec.currency} ${spec.statedDiscount.toFixed(2)}`);
  }
  page.drawLine({ start: { x: 360, y: y + 8 }, end: { x: 547, y: y + 8 }, thickness: 1, color: dark });
  drawSummaryRow('Grand Total:', `${spec.currency} ${spec.statedTotal.toFixed(2)}`, true);

  if (spec.notes) {
    y -= 30;
    page.drawText('Notes:', { x: 48, y, size: 9, font: fontBold, color: muted });
    y -= 14;
    page.drawText(spec.notes, { x: 48, y, size: 9, font: fontRegular, color: muted });
  }

  const bytes = await pdfDoc.save();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const base64 = uint8ToBase64(bytes);
  return { blob, base64 };
}

export async function generateAuditCertificatePdf(inv: InvoiceRecord): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const dark = rgb(0.08, 0.1, 0.14);
  const muted = rgb(0.38, 0.43, 0.5);
  const line = rgb(0.84, 0.87, 0.9);
  const finalStatus = inv.manualOverride || inv.decision;
  const statusColor =
    finalStatus === 'APPROVE'
      ? rgb(0.08, 0.52, 0.26)
      : finalStatus === 'REVIEW'
        ? rgb(0.75, 0.45, 0.04)
        : rgb(0.78, 0.16, 0.18);

  let y = 790;
  page.drawText('VERILEDGER AUDIT DECISION CERTIFICATE', { x: 48, y, size: 16, font: fontBold, color: dark });
  y -= 20;
  page.drawText(`Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`, { x: 48, y, size: 9, font: fontRegular, color: muted });

  y -= 24;
  page.drawRectangle({ x: 48, y: y - 34, width: 499, height: 48, color: rgb(0.96, 0.97, 0.99), borderColor: line, borderWidth: 1 });
  page.drawText(`DECISION: ${finalStatus}`, { x: 64, y: y - 8, size: 13, font: fontBold, color: statusColor });
  page.drawText(`${inv.currency} ${inv.totalAmount.toLocaleString()}`, { x: 420, y: y - 8, size: 13, font: fontBold, color: dark });
  page.drawText(inv.decisionReasonEn.slice(0, 88), { x: 64, y: y - 24, size: 9, font: fontRegular, color: muted });

  y -= 62;
  const rows: Array<[string, string]> = [
    ['Invoice Number', inv.invoiceNumber || 'N/A'],
    ['Vendor Name', inv.vendorName || 'N/A'],
    ['Vendor Tax ID / GSTIN', inv.vendorTaxId || 'N/A'],
    ['Purchase Order (PO)', inv.poNumber || 'Missing'],
    ['Issue / Due Date', `${inv.issueDate || '-'} / ${inv.dueDate || '-'}`],
    ['Stated vs Computed Subtotal', `${inv.currency} ${inv.subtotal.toFixed(2)} vs ${inv.computedSubtotal.toFixed(2)}`],
    ['Tax & Grand Total', `${inv.currency} ${inv.taxAmount.toFixed(2)} tax / ${inv.totalAmount.toFixed(2)} total`],
    ['Extraction Confidence', `${inv.confidenceScores.overall}%`],
  ];

  for (const [k, v] of rows) {
    page.drawText(k, { x: 48, y, size: 9.5, font: fontBold, color: muted });
    page.drawText(v.slice(0, 58), { x: 230, y, size: 9.5, font: fontRegular, color: dark });
    y -= 10;
    page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 0.5, color: line });
    y -= 14;
  }

  y -= 14;
  page.drawText('POLICY & ARITHMETIC RULE TRACE', { x: 48, y, size: 10.5, font: fontBold, color: dark });
  y -= 18;

  for (const check of inv.ruleChecks) {
    if (y < 80) break;
    const tag = check.passed ? '[PASS]' : '[FAIL]';
    const c = check.passed ? rgb(0.08, 0.52, 0.26) : rgb(0.78, 0.16, 0.18);
    page.drawText(tag, { x: 48, y, size: 9, font: fontBold, color: c });
    page.drawText(check.nameEn, { x: 94, y, size: 9.5, font: fontBold, color: dark });
    y -= 13;
    page.drawText(check.detailEn.slice(0, 92), { x: 94, y, size: 8.5, font: fontRegular, color: muted });
    y -= 16;
  }

  const bytes = await pdfDoc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function generateHistoricalRecordPdf(inv: InvoiceRecord): Promise<string> {
  const spec: SampleFixtureSpec = {
    id: inv.id,
    scope: inv.scope || (inv.currency !== 'INR' ? 'international' : 'national'),
    labelEn: inv.invoiceNumber,
    labelHi: inv.invoiceNumber,
    tagEn: inv.decision,
    tagHi: inv.decision,
    fileName: inv.fileName,
    invoiceNumber: inv.invoiceNumber,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    poNumber: inv.poNumber,
    currency: inv.currency,
    vendorName: inv.vendorName,
    vendorTaxId: inv.vendorTaxId,
    vendorAddress: inv.vendorAddress,
    vendorEmail: inv.vendorEmail,
    buyerName: inv.buyerName,
    buyerTaxId: inv.buyerTaxId,
    paymentTerms: inv.paymentTerms,
    items: inv.lineItems.map((l) => ({
      description: l.description,
      hsn: l.hsnOrSku || '998315',
      qty: l.quantity,
      rate: l.unitPrice,
      taxPct: l.taxRatePercent,
    })),
    statedSubtotal: inv.subtotal,
    statedTax: inv.taxAmount,
    statedDiscount: inv.discountAmount,
    statedTotal: inv.totalAmount,
  };
  const { blob } = await generateSampleInvoicePdf(spec);
  return URL.createObjectURL(blob);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

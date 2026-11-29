import { useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AppView,
  DecisionStatus,
  FxRatesSnapshot,
  InvoiceRecord,
  InvoiceScope,
  Language,
  PolicyConfig,
  ThemeMode,
} from './types/invoice';
import { DEFAULT_POLICY, SEED_INVOICES } from './data/seedInvoices';
import {
  SampleFixtureSpec,
  generateHistoricalRecordPdf,
  generateSampleInvoicePdf,
} from './utils/pdfGenerator';
import { inspectUploadedDocument } from './utils/documentInspector';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView, getInvoiceScope } from './components/DashboardView';
import { WorkbenchView } from './components/WorkbenchView';
import { InternationalView } from './components/InternationalView';
import { InvoiceDetailsView } from './components/InvoiceDetailsView';
import { LedgerView } from './components/LedgerView';
import { PolicyView } from './components/PolicyView';
import { AnalyticsView } from './components/AnalyticsView';
import { VendorMapView } from './components/VendorMapView';
import { CopilotDrawer } from './components/CopilotDrawer';
import { useAuth } from './contexts/AuthContext';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  sanitizeAuditNote,
  sanitizeId,
  sanitizeInvoiceForCreate,
  sanitizeInvoiceReevaluation,
  sanitizePolicyForCreate,
  sanitizePolicyForUpdate,
} from './utils/firestoreSanitizer';

const STORAGE_INVOICES_KEY = 'veriledger_invoices_v1';
const STORAGE_POLICY_KEY = 'veriledger_policy_v1';
const STORAGE_LANG_KEY = 'veriledger_lang_v1';
const STORAGE_THEME_KEY = 'veriledger_theme_v1';

function loadStoredInvoices(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_INVOICES_KEY);
    if (!raw) return SEED_INVOICES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item) => {
        const seedMatch = SEED_INVOICES.find((s) => s.id === item.id);
        return {
          ...item,
          pdfUrl: undefined,
          forensics: item.forensics || seedMatch?.forensics,
        };
      });
    }
  } catch {
    // fall back to defaults
  }
  return SEED_INVOICES;
}

function loadStoredPolicy(): PolicyConfig {
  try {
    const raw = localStorage.getItem(STORAGE_POLICY_KEY);
    if (raw) return { ...DEFAULT_POLICY, ...JSON.parse(raw) };
  } catch {
    // fall back to defaults
  }
  return DEFAULT_POLICY;
}

export default function App() {
  const { user, authReady, profileReady, authError, clearAuthError } = useAuth();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(loadStoredInvoices);
  const [activeInvoiceId, setActiveInvoiceId] = useState<string>(() => {
    const list = loadStoredInvoices();
    return list[0]?.id || '';
  });
  const [policy, setPolicy] = useState<PolicyConfig>(loadStoredPolicy);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [workspaceScope, setWorkspaceScope] = useState<InvoiceScope>('national');
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    return saved === 'hi' ? 'hi' : 'en';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [fxRates, setFxRates] = useState<FxRatesSnapshot | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isReevaluating, setIsReevaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [fatalFirestoreError, setFatalFirestoreError] = useState<Error | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const policyDocExistsRef = useRef(false);
  const seededUidRef = useRef<string | null>(null);
  const noteTimersRef = useRef<Record<string, number>>({});
  const policyTimerRef = useRef<number | null>(null);

  if (fatalFirestoreError) {
    throw fatalFirestoreError;
  }

  const reportFirestoreError = (
    err: unknown,
    operationType: OperationType,
    path: string | null
  ) => {
    try {
      handleFirestoreError(err, operationType, path);
    } catch (wrapped) {
      setFatalFirestoreError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const fetchLiveFx = async (forceRefresh = false) => {
    setFxLoading(true);
    setFxError(null);
    try {
      const res = await fetch(`/api/fx/rates${forceRefresh ? '?refresh=1' : ''}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to fetch live exchange rates.');
      }
      setFxRates(data);
    } catch (err: any) {
      setFxError(err?.message || 'Unable to load live Google FX rates.');
    } finally {
      setFxLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveFx(false);
  }, []);

  // Smooth inertial scrolling via Lenis (respects prefers-reduced-motion)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({
      duration: 1.0,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_LANG_KEY, language);
  }, [language]);

  // Persist to localStorage only for signed-out guest sessions
  useEffect(() => {
    if (user) return;
    const serializable = invoices.map(({ pdfUrl: _omit, ...rest }) => rest);
    localStorage.setItem(STORAGE_INVOICES_KEY, JSON.stringify(serializable));
  }, [invoices, user]);

  useEffect(() => {
    if (user) return;
    localStorage.setItem(STORAGE_POLICY_KEY, JSON.stringify(policy));
  }, [policy, user]);

  // Real-time Firestore synchronization when signed in & profile ensured
  useEffect(() => {
    // Clear any pending debounced writes on auth transition
    Object.values(noteTimersRef.current).forEach((id) => window.clearTimeout(id));
    noteTimersRef.current = {};
    if (policyTimerRef.current !== null) {
      window.clearTimeout(policyTimerRef.current);
      policyTimerRef.current = null;
    }

    if (!authReady) return;

    if (!user) {
      policyDocExistsRef.current = false;
      seededUidRef.current = null;
      const localList = loadStoredInvoices();
      setInvoices(localList);
      setPolicy(loadStoredPolicy());
      setActiveInvoiceId(localList[0]?.id || '');
      return;
    }

    if (!profileReady) return;

    const uid = user.uid;
    const policyPath = `users/${uid}/settings/policy`;
    const invoicesPath = `users/${uid}/invoices`;

    const policyRef = doc(db, 'users', uid, 'settings', 'policy');
    const unsubPolicy = onSnapshot(
      policyRef,
      async (snapshot) => {
        if (!snapshot.exists()) {
          policyDocExistsRef.current = false;
          try {
            await setDoc(policyRef, sanitizePolicyForCreate(DEFAULT_POLICY, uid));
            policyDocExistsRef.current = true;
          } catch (err) {
            reportFirestoreError(err, OperationType.CREATE, policyPath);
          }
          return;
        }
        policyDocExistsRef.current = true;
        const data = snapshot.data();
        setPolicy({
          autoApproveLimit: Number(data.autoApproveLimit ?? DEFAULT_POLICY.autoApproveLimit),
          taxTolerancePercent: Number(data.taxTolerancePercent ?? DEFAULT_POLICY.taxTolerancePercent),
          requirePoNumber: Boolean(data.requirePoNumber ?? DEFAULT_POLICY.requirePoNumber),
          requireTaxId: Boolean(data.requireTaxId ?? DEFAULT_POLICY.requireTaxId),
          blockDuplicateInvoices: Boolean(
            data.blockDuplicateInvoices ?? DEFAULT_POLICY.blockDuplicateInvoices
          ),
          blockedVendors: Array.isArray(data.blockedVendors)
            ? data.blockedVendors.map((v: unknown) => String(v))
            : DEFAULT_POLICY.blockedVendors,
        });
      },
      (error) => {
        reportFirestoreError(error, OperationType.GET, policyPath);
      }
    );

    const invoicesQuery = query(
      collection(db, 'users', uid, 'invoices'),
      where('ownerId', '==', uid)
    );

    const unsubInvoices = onSnapshot(
      invoicesQuery,
      async (snapshot) => {
        if (snapshot.empty && seededUidRef.current !== uid) {
          seededUidRef.current = uid;
          try {
            const batch = writeBatch(db);
            for (const seed of SEED_INVOICES) {
              const safeId = sanitizeId(seed.id, 'inv');
              const ref = doc(db, 'users', uid, 'invoices', safeId);
              batch.set(ref, sanitizeInvoiceForCreate({ ...seed, id: safeId }, uid));
            }
            await batch.commit();
          } catch (err) {
            reportFirestoreError(err, OperationType.CREATE, invoicesPath);
          }
          return;
        }

        seededUidRef.current = uid;
        setInvoices((prev) => {
          const urlById = new Map<string, string>();
          for (const item of prev) {
            if (item.pdfUrl) urlById.set(item.id, item.pdfUrl);
          }

          const nextRecords: InvoiceRecord[] = snapshot.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const {
              ownerId: _ownerId,
              createdAt: _createdAt,
              updatedAt: _updatedAt,
              ...rest
            } = raw;
            const rec = rest as unknown as InvoiceRecord;
            const existingUrl = urlById.get(rec.id);
            return existingUrl ? { ...rec, pdfUrl: existingUrl } : rec;
          });

          nextRecords.sort((a, b) =>
            String(b.uploadedAt || '').localeCompare(String(a.uploadedAt || ''))
          );

          setActiveInvoiceId((curr) =>
            nextRecords.some((r) => r.id === curr) ? curr : nextRecords[0]?.id || ''
          );

          return nextRecords;
        });
      },
      (error) => {
        reportFirestoreError(error, OperationType.LIST, invoicesPath);
      }
    );

    return () => {
      unsubPolicy();
      unsubInvoices();
    };
  }, [authReady, user?.uid, profileReady]);

  const activeInvoice = useMemo(
    () => invoices.find((inv) => inv.id === activeInvoiceId) || invoices[0] || null,
    [invoices, activeInvoiceId]
  );

  // Auto-generate binary PDF preview for active historical record if missing
  useEffect(() => {
    if (!activeInvoice || activeInvoice.pdfUrl) return;
    let cancelled = false;
    generateHistoricalRecordPdf(activeInvoice).then((url) => {
      if (cancelled) {
        URL.revokeObjectURL(url);
        return;
      }
      setInvoices((prev) =>
        prev.map((inv) => (inv.id === activeInvoice.id && !inv.pdfUrl ? { ...inv, pdfUrl: url } : inv))
      );
    });
    return () => {
      cancelled = true;
    };
  }, [activeInvoice?.id, activeInvoice?.pdfUrl]);

  const handleSelectView = (view: AppView) => {
    setActiveView(view);
    if (view === 'international') {
      setWorkspaceScope('international');
    } else if (view === 'workbench') {
      setWorkspaceScope('national');
    }
  };

  const handleSwitchScope = (scope: InvoiceScope) => {
    setWorkspaceScope(scope);
    if (scope === 'international') {
      setActiveView('international');
      const firstIntl = invoices.find((inv) => getInvoiceScope(inv) === 'international');
      if (firstIntl) setActiveInvoiceId(firstIntl.id);
    } else {
      setActiveView('workbench');
      const firstNat = invoices.find((inv) => getInvoiceScope(inv) === 'national');
      if (firstNat) setActiveInvoiceId(firstNat.id);
    }
  };

  const analyzeBase64Document = async (params: {
    fileName: string;
    mimeType: string;
    base64: string;
    pdfUrl: string;
    blob: Blob;
    source: 'uploaded' | 'sample';
    targetView?: AppView;
  }) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    if (params.targetView) {
      handleSelectView(params.targetView);
    }
    const startedAt = performance.now();

    try {
      const inspection = await inspectUploadedDocument(params.blob, params.mimeType);
      const existingNumbers = invoices.map((i) => i.invoiceNumber).filter(Boolean);
      const res = await fetch('/api/invoices/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: params.fileName,
          mimeType: params.mimeType,
          fileBase64: params.base64,
          enhancedImageBase64: inspection?.enhancedImageBase64,
          enhancedImageMimeType: inspection?.enhancedImageMimeType,
          extractedPdfText: inspection?.extractedPdfText,
          pixelTelemetry: inspection?.telemetry,
          policy,
          existingInvoiceNumbers: existingNumbers,
          language,
        }),
      });

      const rawRespText = await res.text();
      let data: any = {};
      try {
        data = rawRespText ? JSON.parse(rawRespText) : {};
      } catch {
        data = { error: rawRespText || `Server error (${res.status}) while analyzing invoice.` };
      }
      if (!res.ok) {
        throw new Error(data?.error || `Failed to analyze invoice (${res.status}).`);
      }

      const elapsed = Math.round(performance.now() - startedAt);
      const { extracted, evaluation } = data;
      const detectedCurrency = String(extracted.currency || 'INR').toUpperCase();
      const detectedScope: InvoiceScope =
        extracted.scope === 'international' || detectedCurrency !== 'INR'
          ? 'international'
          : 'national';

      const safeId = sanitizeId(`inv-${Date.now()}`, 'inv');
      const newRecord: InvoiceRecord = {
        id: safeId,
        fileName: params.fileName,
        mimeType: params.mimeType,
        pdfUrl: params.pdfUrl,
        uploadedAt: new Date().toISOString(),
        processingMs: elapsed,
        source: params.source,
        scope: detectedScope,
        invoiceNumber: extracted.invoiceNumber || `INV-${Date.now().toString().slice(-5)}`,
        issueDate: extracted.issueDate || new Date().toISOString().slice(0, 10),
        dueDate: extracted.dueDate || '',
        poNumber: extracted.poNumber || '',
        currency: detectedCurrency,
        vendorName: extracted.vendorName || 'Unknown Vendor',
        vendorTaxId: extracted.vendorTaxId || '',
        vendorAddress: extracted.vendorAddress || '',
        vendorEmail: extracted.vendorEmail || '',
        buyerName: extracted.buyerName || '',
        buyerTaxId: extracted.buyerTaxId || '',
        paymentTerms: extracted.paymentTerms || 'Net 30',
        category: extracted.category || 'Office & Operations',
        subtotal: Number(extracted.subtotal || 0),
        taxAmount: Number(extracted.taxAmount || 0),
        discountAmount: Number(extracted.discountAmount || 0),
        totalAmount: Number(extracted.totalAmount || 0),
        computedSubtotal: evaluation.computedSubtotal,
        expectedTotal: evaluation.expectedTotal,
        fxConversion: extracted.fxConversion,
        lineItems: extracted.lineItems || [],
        confidenceScores: extracted.confidenceScores || {
          overall: 90,
          vendor: 90,
          amounts: 90,
          lineItems: 90,
          taxId: 90,
        },
        anomalies: extracted.anomalies || [],
        ruleChecks: evaluation.ruleChecks || [],
        forensics: extracted.forensics,
        decision: evaluation.decision,
        decisionReasonEn: evaluation.decisionReasonEn,
        decisionReasonHi: evaluation.decisionReasonHi,
        summaryEn: extracted.summaryEn || '',
        summaryHi: extracted.summaryHi || '',
      };

      setInvoices((prev) => [newRecord, ...prev]);
      setActiveInvoiceId(newRecord.id);
      setWorkspaceScope(detectedScope);
      if (!params.targetView) {
        setActiveView(detectedScope === 'international' ? 'international' : 'workbench');
      }

      if (user && profileReady) {
        const docPath = `users/${user.uid}/invoices/${newRecord.id}`;
        try {
          await setDoc(
            doc(db, 'users', user.uid, 'invoices', newRecord.id),
            sanitizeInvoiceForCreate(newRecord, user.uid)
          );
        } catch (err) {
          reportFirestoreError(err, OperationType.CREATE, docPath);
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while analyzing document.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const resolveUploadMimeType = (file: File): string => {
    const raw = (file.type || '').toLowerCase();
    if (raw === 'application/x-pdf') return 'application/pdf';
    if (['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(raw)) {
      return raw;
    }
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.pdf')) return 'application/pdf';
    if (lowerName.endsWith('.png')) return 'image/png';
    if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
    if (lowerName.endsWith('.webp')) return 'image/webp';
    return raw;
  };

  const handleUploadFile = async (file: File, targetView?: AppView) => {
    const resolvedMime = resolveUploadMimeType(file);
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(resolvedMime)) {
      setErrorMsg('Please upload a PDF, PNG, JPG, or WebP invoice file.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('File exceeds 20 MB limit.');
      return;
    }

    const pdfUrl = URL.createObjectURL(file);
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      await analyzeBase64Document({
        fileName: file.name,
        mimeType: resolvedMime,
        base64,
        pdfUrl,
        blob: file,
        source: 'uploaded',
        targetView,
      });
    };
    reader.onerror = () => {
      setErrorMsg('Unable to read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleRunSampleFixture = async (fixture: SampleFixtureSpec) => {
    setErrorMsg(null);
    const { blob, base64 } = await generateSampleInvoicePdf(fixture);
    const pdfUrl = URL.createObjectURL(blob);
    await analyzeBase64Document({
      fileName: fixture.fileName,
      mimeType: 'application/pdf',
      base64,
      pdfUrl,
      blob,
      source: 'sample',
      targetView: fixture.scope === 'international' ? 'international' : 'workbench',
    });
  };

  const handleOverrideDecision = async (id: string, decision: DecisionStatus) => {
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, manualOverride: decision } : inv))
    );
    if (user && profileReady) {
      const docPath = `users/${user.uid}/invoices/${id}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'invoices', id), {
          manualOverride: decision,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportFirestoreError(err, OperationType.UPDATE, docPath);
      }
    }
  };

  const handleAttachPdfUrl = (id: string, pdfUrl: string) => {
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, pdfUrl } : inv))
    );
  };

  const handleUpdateAuditNote = (id: string, note: string) => {
    const safeNote = sanitizeAuditNote(note);
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, auditNote: safeNote } : inv))
    );

    if (user && profileReady) {
      const uid = user.uid;
      if (noteTimersRef.current[id]) {
        window.clearTimeout(noteTimersRef.current[id]);
      }
      noteTimersRef.current[id] = window.setTimeout(async () => {
        const docPath = `users/${uid}/invoices/${id}`;
        try {
          await updateDoc(doc(db, 'users', uid, 'invoices', id), {
            auditNote: safeNote,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          reportFirestoreError(err, OperationType.UPDATE, docPath);
        }
      }, 600);
    }
  };

  const handleUpdatePolicy = (nextPolicy: PolicyConfig) => {
    setPolicy(nextPolicy);
    if (user && profileReady) {
      const uid = user.uid;
      if (policyTimerRef.current !== null) {
        window.clearTimeout(policyTimerRef.current);
      }
      policyTimerRef.current = window.setTimeout(async () => {
        const policyPath = `users/${uid}/settings/policy`;
        const policyRef = doc(db, 'users', uid, 'settings', 'policy');
        try {
          if (policyDocExistsRef.current) {
            await updateDoc(policyRef, sanitizePolicyForUpdate(nextPolicy));
          } else {
            await setDoc(policyRef, sanitizePolicyForCreate(nextPolicy, uid));
            policyDocExistsRef.current = true;
          }
        } catch (err) {
          reportFirestoreError(err, OperationType.WRITE, policyPath);
        }
      }, 600);
    }
  };

  const handleReevaluateAll = async () => {
    setIsReevaluating(true);
    try {
      const updated = await Promise.all(
        invoices.map(async (inv) => {
          const otherNumbers = invoices
            .filter((o) => o.id !== inv.id)
            .map((o) => o.invoiceNumber);
          const res = await fetch('/api/invoices/re-evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              invoice: inv,
              policy,
              existingInvoiceNumbers: otherNumbers,
            }),
          });
          if (!res.ok) return inv;
          const { evaluation } = await res.json();
          return {
            ...inv,
            computedSubtotal: evaluation.computedSubtotal,
            expectedTotal: evaluation.expectedTotal,
            ruleChecks: evaluation.ruleChecks,
            decision: evaluation.decision,
            decisionReasonEn: evaluation.decisionReasonEn,
            decisionReasonHi: evaluation.decisionReasonHi,
          };
        })
      );
      setInvoices(updated);

      if (user && profileReady && updated.length > 0) {
        const batch = writeBatch(db);
        for (const inv of updated) {
          const ref = doc(db, 'users', user.uid, 'invoices', inv.id);
          batch.update(ref, sanitizeInvoiceReevaluation(inv));
        }
        try {
          await batch.commit();
        } catch (err) {
          reportFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/invoices`);
        }
      }
    } finally {
      setIsReevaluating(false);
    }
  };

  const handleResetDemo = async () => {
    setErrorMsg(null);
    setActiveView('workbench');

    if (user && profileReady) {
      const uid = user.uid;
      try {
        if (invoices.length > 0) {
          const deleteBatch = writeBatch(db);
          for (const existing of invoices) {
            deleteBatch.delete(doc(db, 'users', uid, 'invoices', existing.id));
          }
          await deleteBatch.commit();
        }

        const createBatch = writeBatch(db);
        for (const seed of SEED_INVOICES) {
          const safeId = sanitizeId(seed.id, 'inv');
          createBatch.set(
            doc(db, 'users', uid, 'invoices', safeId),
            sanitizeInvoiceForCreate({ ...seed, id: safeId }, uid)
          );
        }
        const policyRef = doc(db, 'users', uid, 'settings', 'policy');
        if (policyDocExistsRef.current) {
          createBatch.update(policyRef, sanitizePolicyForUpdate(DEFAULT_POLICY));
        } else {
          createBatch.set(policyRef, sanitizePolicyForCreate(DEFAULT_POLICY, uid));
          policyDocExistsRef.current = true;
        }
        await createBatch.commit();
        setActiveInvoiceId(SEED_INVOICES[0].id);
      } catch (err) {
        reportFirestoreError(err, OperationType.WRITE, `users/${uid}/invoices`);
      }
      return;
    }

    localStorage.removeItem(STORAGE_INVOICES_KEY);
    localStorage.removeItem(STORAGE_POLICY_KEY);
    setInvoices(SEED_INVOICES);
    setPolicy(DEFAULT_POLICY);
    setActiveInvoiceId(SEED_INVOICES[0].id);
  };

  const ledgerCounts = useMemo(
    () => ({
      total: invoices.length,
      review: invoices.filter((i) => (i.manualOverride || i.decision) === 'REVIEW').length,
    }),
    [invoices]
  );

  const isIntlTheme = workspaceScope === 'international';

  return (
    <div
      data-workspace-scope={workspaceScope}
      className={`workspace-shell min-h-screen flex ${
        isIntlTheme
          ? 'bg-[#EAF1F8] dark:bg-[#060E1B] text-slate-900 dark:text-slate-100'
          : 'bg-[#F6F7F9] dark:bg-[#0A0D12] text-slate-900 dark:text-slate-100'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleUploadFile(file, activeView === 'international' ? 'international' : undefined);
          }
          e.target.value = '';
        }}
        className="hidden"
      />
      <Sidebar
        activeView={activeView}
        workspaceScope={workspaceScope}
        onSelectView={handleSelectView}
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'hi' : 'en'))}
        theme={theme}
        onToggleTheme={() => setTheme((m) => (m === 'light' ? 'dark' : 'light'))}
        onRunSampleFixture={handleRunSampleFixture}
        onResetDemo={handleResetDemo}
        isAnalyzing={isAnalyzing}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        ledgerCounts={ledgerCounts}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {quotaExceeded && (
          <div className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 px-4 py-2 text-amber-900 text-xs sm:text-sm flex items-center justify-between gap-3">
            <span>
              Demo Google Maps quota reached for today — live map tiles and geocoding are paused. Upgrade to a paid Google Cloud project for unlimited quota.
            </span>
            <button
              type="button"
              onClick={() => setQuotaExceeded(false)}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {authError && (
          <div className="bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 px-4 py-2 text-rose-800 dark:text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <TopBar
          activeView={activeView}
          workspaceScope={workspaceScope}
          onSwitchScope={handleSwitchScope}
          activeInvoiceNumber={activeInvoice?.invoiceNumber}
          language={language}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onTriggerUpload={() => {
            if (activeView !== 'international') {
              handleSelectView('workbench');
            }
            window.setTimeout(() => fileInputRef.current?.click(), 50);
          }}
          onToggleCopilot={() => setCopilotOpen((o) => !o)}
          copilotOpen={copilotOpen}
        />

        <main className="flex-1 p-5 sm:p-7 lg:p-9">
          {activeView === 'dashboard' && (
            <DashboardView
              invoices={invoices}
              language={language}
              fxRates={fxRates}
              fxLoading={fxLoading}
              onRefreshFx={() => fetchLiveFx(true)}
              onInspectInvoice={(inv) => {
                setActiveInvoiceId(inv.id);
                const sc = getInvoiceScope(inv);
                setWorkspaceScope(sc);
                setActiveView(sc === 'international' ? 'international' : 'workbench');
              }}
              onOpenScopeWorkspace={handleSwitchScope}
            />
          )}

          {activeView === 'workbench' && (
            <WorkbenchView
              activeInvoice={activeInvoice}
              isAnalyzing={isAnalyzing}
              errorMsg={errorMsg}
              onDismissError={() => setErrorMsg(null)}
              language={language}
              onUploadFile={(f) => handleUploadFile(f)}
              onRunSampleFixture={handleRunSampleFixture}
              onOverrideDecision={handleOverrideDecision}
              onAttachPdfUrl={handleAttachPdfUrl}
              onUpdateAuditNote={handleUpdateAuditNote}
              onOpenDetailsTab={() => handleSelectView('details')}
              fileInputRef={fileInputRef}
            />
          )}

          {activeView === 'international' && (
            <InternationalView
              invoices={invoices}
              activeInvoiceId={activeInvoice?.id || ''}
              onSelectInvoiceId={setActiveInvoiceId}
              language={language}
              fxRates={fxRates}
              fxLoading={fxLoading}
              fxError={fxError}
              onRefreshFx={() => fetchLiveFx(true)}
              onUploadFile={(f) => handleUploadFile(f, 'international')}
              onRunSampleFixture={handleRunSampleFixture}
              onOpenInWorkbench={(inv) => {
                setActiveInvoiceId(inv.id);
                setWorkspaceScope(getInvoiceScope(inv));
                setActiveView('workbench');
              }}
              onOpenDetails={(inv) => {
                setActiveInvoiceId(inv.id);
                setActiveView('details');
              }}
              isAnalyzing={isAnalyzing}
              errorMsg={errorMsg}
              onDismissError={() => setErrorMsg(null)}
            />
          )}

          {activeView === 'details' && (
            <InvoiceDetailsView
              invoices={invoices}
              activeInvoice={activeInvoice}
              language={language}
              onSelectInvoiceId={setActiveInvoiceId}
              onOpenInWorkbench={() => handleSelectView('workbench')}
            />
          )}

          {activeView === 'ledger' && (
            <LedgerView
              invoices={invoices}
              language={language}
              onInspectInvoice={(inv) => {
                setActiveInvoiceId(inv.id);
                setWorkspaceScope(getInvoiceScope(inv));
                setActiveView('workbench');
              }}
              onTriggerUpload={() => {
                handleSelectView('workbench');
                window.setTimeout(() => fileInputRef.current?.click(), 50);
              }}
            />
          )}

          {activeView === 'policy' && (
            <PolicyView
              policy={policy}
              onUpdatePolicy={handleUpdatePolicy}
              onReevaluateAll={handleReevaluateAll}
              isReevaluating={isReevaluating}
              language={language}
            />
          )}

          {activeView === 'analytics' && (
            <AnalyticsView invoices={invoices} language={language} />
          )}

          {activeView === 'map' && (
            <VendorMapView
              invoices={invoices}
              language={language}
              theme={theme}
              quotaExceeded={quotaExceeded}
              onInspectInvoice={(inv) => {
                setActiveInvoiceId(inv.id);
                setWorkspaceScope(getInvoiceScope(inv));
                setActiveView('workbench');
              }}
            />
          )}
        </main>
      </div>

      <CopilotDrawer
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        language={language}
        activeInvoice={activeInvoice}
        invoices={invoices}
        policy={policy}
      />
    </div>
  );
}

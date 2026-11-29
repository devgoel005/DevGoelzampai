import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';
import { DecisionStatus, InvoiceRecord, Language, ThemeMode } from '../types/invoice';
import { t } from '../i18n/translations';

interface VendorMapViewProps {
  invoices: InvoiceRecord[];
  language: Language;
  theme: ThemeMode;
  quotaExceeded: boolean;
  onInspectInvoice: (inv: InvoiceRecord) => void;
}

interface VendorCluster {
  key: string;
  vendorName: string;
  vendorTaxId: string;
  vendorAddress: string;
  currency: string;
  totalVolume: number;
  invoiceCount: number;
  worstStatus: DecisionStatus;
  latestInvoice: InvoiceRecord;
}

interface GeocodedLocation {
  lat: number;
  lng: number;
  formattedAddress: string;
  placeId: string;
}

function getPinColors(status: DecisionStatus) {
  if (status === 'REJECT') {
    return { background: '#DC2626', borderColor: '#991B1B', glyphColor: '#FFFFFF' };
  }
  if (status === 'REVIEW') {
    return { background: '#D97706', borderColor: '#92400E', glyphColor: '#FFFFFF' };
  }
  return { background: '#16A34A', borderColor: '#166534', glyphColor: '#FFFFFF' };
}

interface VendorMarkerPinProps {
  vendor: VendorCluster;
  position: { lat: number; lng: number };
  formattedAddress: string;
  isSelected: boolean;
  language: Language;
  onSelect: () => void;
  onClose: () => void;
  onInspect: () => void;
}

const VendorMarkerPin: React.FC<VendorMarkerPinProps> = ({
  vendor,
  position,
  formattedAddress,
  isSelected,
  language,
  onSelect,
  onClose,
  onInspect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const colors = getPinColors(vendor.worstStatus);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={vendor.vendorName}
        onClick={onSelect}
      >
        <Pin
          background={colors.background}
          borderColor={colors.borderColor}
          glyphColor={colors.glyphColor}
          scale={isSelected ? 1.25 : 1.05}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={290} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 space-y-2">
            <div>
              <div className="font-semibold text-sm leading-snug">{vendor.vendorName}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">{formattedAddress}</div>
            </div>
            <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-200 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">{t(language, 'mapTotalSpend')}</div>
                <div className="font-mono font-semibold tabular-nums">
                  {vendor.currency} {vendor.totalVolume.toLocaleString()}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-500">{t(language, 'mapInvoiceCount')}</div>
                <div className="font-mono font-semibold tabular-nums">{vendor.invoiceCount}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onInspect}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
            >
              <span>{t(language, 'mapInspectLatest')}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const VendorMapView: React.FC<VendorMapViewProps> = ({
  invoices,
  language,
  theme,
  quotaExceeded,
  onInspectInvoice,
}) => {
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || ''
  );
  const [geocodedCache, setGeocodedCache] = useState<Record<string, GeocodedLocation>>({});
  const [failedAddresses, setFailedAddresses] = useState<Record<string, string>>({});
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({
    lat: 20.5937,
    lng: 78.9629,
  });

  useEffect(() => {
    if (mapsApiKey) return;
    fetch('/api/maps/config')
      .then((res) => res.json())
      .then((data) => {
        if (data?.apiKey) {
          setMapsApiKey(data.apiKey);
        }
      })
      .catch(() => {});
  }, [mapsApiKey]);

  // Group invoices by vendor + address using plain object dictionary (never new Map)
  const vendors = useMemo(() => {
    const grouped: Record<string, VendorCluster> = {};
    for (const inv of invoices) {
      const address = (inv.vendorAddress || '').trim();
      const key = `${inv.vendorName}::${address}`.toLowerCase();
      const effective = inv.manualOverride || inv.decision;
      const existing = grouped[key];
      if (!existing) {
        grouped[key] = {
          key,
          vendorName: inv.vendorName,
          vendorTaxId: inv.vendorTaxId,
          vendorAddress: address,
          currency: inv.currency,
          totalVolume: inv.totalAmount,
          invoiceCount: 1,
          worstStatus: effective,
          latestInvoice: inv,
        };
      } else {
        existing.totalVolume += inv.totalAmount;
        existing.invoiceCount += 1;
        if (
          effective === 'REJECT' ||
          (effective === 'REVIEW' && existing.worstStatus === 'APPROVE')
        ) {
          existing.worstStatus = effective;
        }
      }
    }
    return Object.values(grouped);
  }, [invoices]);

  // Geocode unresolved addresses through server-side Geocoding v4 proxy
  useEffect(() => {
    if (quotaExceeded) return;
    const pending = vendors.filter(
      (v) =>
        v.vendorAddress.length >= 4 &&
        !geocodedCache[v.key] &&
        !failedAddresses[v.key]
    );
    if (pending.length === 0) return;

    let cancelled = false;
    setIsGeocoding(true);

    (async () => {
      for (const vendor of pending) {
        if (cancelled) break;
        try {
          const res = await fetch('/api/maps/geocode', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ address: vendor.vendorAddress }),
          });
          const data = await res.json().catch(() => ({}));

          if (res.status === 429 || data?.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            break;
          }

          if (!res.ok || !data?.location) {
            if (!cancelled) {
              setFailedAddresses((prev) => ({
                ...prev,
                [vendor.key]: data?.error || 'Address not resolved',
              }));
            }
            continue;
          }

          if (!cancelled) {
            setGeocodedCache((prev) => ({
              ...prev,
              [vendor.key]: {
                lat: data.location.lat,
                lng: data.location.lng,
                formattedAddress: data.formattedAddress || vendor.vendorAddress,
                placeId: data.placeId || '',
              },
            }));
          }
        } catch {
          if (!cancelled) {
            setFailedAddresses((prev) => ({
              ...prev,
              [vendor.key]: 'Network error during geocoding',
            }));
          }
        }
      }
      if (!cancelled) {
        setIsGeocoding(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [vendors, geocodedCache, failedAddresses, quotaExceeded]);

  const renderStatusBadge = (status: DecisionStatus) => {
    if (status === 'APPROVE') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{t(language, 'decisionApproved')}</span>
        </span>
      );
    }
    if (status === 'REVIEW') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{t(language, 'decisionReview')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400">
        <XCircle className="w-3.5 h-3.5" />
        <span>{t(language, 'decisionRejected')}</span>
      </span>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6 animate-view-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {language === 'en' ? (
              <>
                Vendor <em className="italic font-medium text-blue-600 dark:text-blue-400">geospatial</em> registry
              </>
            ) : (
              t(language, 'breadcrumbMap')
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t(language, 'mapSubtitle')}
          </p>
        </div>

        {isGeocoding && (
          <div className="inline-flex items-center gap-2 text-xs text-blue-600 dark:text-blue-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{t(language, 'mapGeocoding')}</span>
          </div>
        )}
      </div>

      {/* Main Grid: Vendor Directory + Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Vendor List */}
        <section className="lg:col-span-4 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden flex flex-col max-h-[560px]">
          <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'vendorDetails')}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {vendors.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {vendors.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t(language, 'mapNoVendors')}
              </div>
            ) : (
              vendors.map((vendor) => {
                const coords = geocodedCache[vendor.key];
                const isSelected = selectedKey === vendor.key;
                return (
                  <div
                    key={vendor.key}
                    onClick={() => {
                      setSelectedKey(vendor.key);
                      if (coords) {
                        setMapCenter({ lat: coords.lat, lng: coords.lng });
                      }
                    }}
                    className={`p-4 cursor-pointer transition-colors space-y-2 ${
                      isSelected
                        ? 'bg-blue-50/60 dark:bg-blue-950/25'
                        : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {vendor.vendorName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                          <span>
                            {coords?.formattedAddress ||
                              vendor.vendorAddress ||
                              t(language, 'missingValue')}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0">{renderStatusBadge(vendor.worstStatus)}</div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1">
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 font-semibold">
                        {vendor.currency} {vendor.totalVolume.toLocaleString()} ({vendor.invoiceCount})
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectInvoice(vendor.latestInvoice);
                        }}
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium hover:underline"
                      >
                        <span>{t(language, 'openInWorkbench')}</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Interactive Google Map */}
        <section className="lg:col-span-8 bg-white dark:bg-[#0E1219] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden h-[560px] relative">
          {!mapsApiKey ? (
            <div className="h-full flex items-center justify-center p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t(language, 'mapMissingKey')}
            </div>
          ) : (
            <APIProvider
              apiKey={mapsApiKey}
              libraries={['marker']}
              language={language}
              region="IN"
            >
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={mapCenter}
                center={selectedKey && geocodedCache[selectedKey] ? { lat: geocodedCache[selectedKey].lat, lng: geocodedCache[selectedKey].lng } : undefined}
                defaultZoom={5}
                gestureHandling="greedy"
                colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                {vendors.map((vendor) => {
                  const coords = geocodedCache[vendor.key];
                  if (!coords) return null;
                  return (
                    <VendorMarkerPin
                      key={vendor.key}
                      vendor={vendor}
                      position={{ lat: coords.lat, lng: coords.lng }}
                      formattedAddress={coords.formattedAddress}
                      isSelected={selectedKey === vendor.key}
                      language={language}
                      onSelect={() => setSelectedKey(vendor.key)}
                      onClose={() => setSelectedKey(null)}
                      onInspect={() => onInspectInvoice(vendor.latestInvoice)}
                    />
                  );
                })}
              </GoogleMap>
            </APIProvider>
          )}
        </section>
      </div>
    </div>
  );
};

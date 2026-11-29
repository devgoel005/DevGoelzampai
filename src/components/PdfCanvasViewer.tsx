import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfCanvasViewerProps {
  pdfUrl: string;
  fileName: string;
}

export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({ pdfUrl, fileName }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [scale, setScale] = useState<number>(1.0);
  const [loading, setLoading] = useState<boolean>(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function renderDocument() {
      setLoading(true);
      setRenderError(null);

      try {
        const res = await fetch(pdfUrl);
        if (!res.ok) throw new Error('Unable to read PDF document stream.');
        const buffer = await res.arrayBuffer();

        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const activePdf = await loadingTask.promise;
        if (cancelled) return;

        setNumPages(activePdf.numPages);
        const container = containerRef.current;
        if (!container) return;

        // Clear any prior rendered canvases
        container.innerHTML = '';

        const containerWidth = Math.max(280, container.clientWidth - 32);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= activePdf.numPages; pageNum++) {
          const page = await activePdf.getPage(pageNum);
          if (cancelled) return;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = (containerWidth / baseViewport.width) * scale;
          const viewport = page.getViewport({ scale: fitScale });

          const pageWrapper = document.createElement('div');
          pageWrapper.className =
            'bg-white shadow-sm border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden mx-auto';
          pageWrapper.style.width = `${Math.floor(viewport.width)}px`;

          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.setAttribute('aria-label', `${fileName} page ${pageNum}`);

          if (context) {
            context.setTransform(dpr, 0, 0, dpr, 0, 0);
            await page.render({
              canvasContext: context,
              viewport,
              canvas,
            }).promise;
          }

          pageWrapper.appendChild(canvas);
          container.appendChild(pageWrapper);
        }
      } catch (err: any) {
        if (!cancelled) {
          setRenderError(err?.message || 'Unable to render PDF pages.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    renderDocument();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [pdfUrl, fileName, scale]);

  return (
    <div className="w-full h-full flex flex-col min-h-[540px]">
      {/* Compact Viewer Toolbar */}
      <div className="px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 shrink-0">
        <span className="font-mono tabular-nums">
          {numPages > 0 ? `${numPages} ${numPages === 1 ? 'page' : 'pages'}` : 'Loading...'}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="p-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono tabular-nums w-12 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="p-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {scale !== 1 && (
            <button
              type="button"
              onClick={() => setScale(1.0)}
              aria-label="Reset zoom"
              className="p-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Rendered PDF Pages Canvas Container */}
      <div className="flex-1 overflow-auto p-4 relative bg-slate-100 dark:bg-[#07090D]">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 dark:bg-[#07090D]/80 z-10">
            <div className="w-6 h-6 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          </div>
        )}

        {renderError ? (
          <div className="h-full flex items-center justify-center text-xs text-red-600 dark:text-red-400 p-6 text-center">
            {renderError}
          </div>
        ) : (
          <div ref={containerRef} className="space-y-4" />
        )}
      </div>
    </div>
  );
};

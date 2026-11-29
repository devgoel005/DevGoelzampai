import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { ImagePixelTelemetry } from '../types/invoice';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface DocumentInspectionOutput {
  telemetry: ImagePixelTelemetry;
  enhancedImageBase64?: string;
}

function computeSharpnessScore(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 60;

  // Downsample/crop up to 480px width for fast edge-variance (Laplacian) sharpness estimate
  const sampleW = Math.min(480, canvas.width);
  const sampleH = Math.max(1, Math.round((canvas.height / canvas.width) * sampleW));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = sampleW;
  tempCanvas.height = sampleH;
  const tctx = tempCanvas.getContext('2d', { willReadFrequently: true });
  if (!tctx) return 60;
  tctx.drawImage(canvas, 0, 0, sampleW, sampleH);

  const imgData = tctx.getImageData(0, 0, sampleW, sampleH).data;
  const gray = new Float32Array(sampleW * sampleH);
  for (let i = 0; i < gray.length; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const lap =
        4 * gray[idx] -
        gray[idx - 1] -
        gray[idx + 1] -
        gray[idx - sampleW] -
        gray[idx + sampleW];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  if (count === 0) return 60;
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  // Normalize variance into 0-100 sharpness score
  const normalized = Math.min(100, Math.round((Math.sqrt(variance) / 38) * 100));
  return Math.max(5, normalized);
}

function createContrastEnhancedBase64(sourceCanvas: HTMLCanvasElement): string {
  const out = document.createElement('canvas');
  const targetW = Math.max(sourceCanvas.width, 1200);
  const scale = targetW / Math.max(1, sourceCanvas.width);
  out.width = Math.min(2000, Math.round(sourceCanvas.width * scale));
  out.height = Math.min(2800, Math.round(sourceCanvas.height * scale));
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'contrast(1.32) brightness(1.04) grayscale(0.2)';
  ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);

  const dataUrl = out.toDataURL('image/png');
  return dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
}

export async function inspectUploadedDocument(
  blob: Blob,
  mimeType: string
): Promise<DocumentInspectionOutput | null> {
  try {
    if (mimeType.startsWith('image/')) {
      const url = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Failed to decode image'));
          el.src = url;
        });

        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0);

        const sharpnessScore = computeSharpnessScore(canvas);
        const megapixels = Number(((canvas.width * canvas.height) / 1_000_000).toFixed(2));
        const isLowPixel = canvas.width < 900 || canvas.height < 900 || sharpnessScore < 32;

        return {
          telemetry: {
            width: canvas.width,
            height: canvas.height,
            megapixels,
            sharpnessScore,
            hasVectorText: false,
            pageCount: 1,
            isLowPixel,
          },
          enhancedImageBase64: isLowPixel ? createContrastEnhancedBase64(canvas) : undefined,
        };
      } finally {
        URL.revokeObjectURL(url);
      }
    }

    if (mimeType === 'application/pdf') {
      const buffer = await blob.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: buffer });
      try {
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(1);
        const textContent = await page.getTextContent();
        const nonEmptyStrings = textContent.items.filter(
          (item: any) => typeof item?.str === 'string' && item.str.trim().length > 0
        );
        const hasVectorText = nonEmptyStrings.length >= 6;

        // Render page 1 at native-ish scale 1.5 to inspect visual sharpness & pixel density
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const sharpnessScore = computeSharpnessScore(canvas);
        const megapixels = Number(((canvas.width * canvas.height) / 1_000_000).toFixed(2));
        const isLowPixel = !hasVectorText && sharpnessScore < 42;

        return {
          telemetry: {
            width: canvas.width,
            height: canvas.height,
            megapixels,
            sharpnessScore,
            hasVectorText,
            pageCount: pdf.numPages,
            isLowPixel,
          },
          // Provide contrast-enhanced page 1 raster whenever PDF is scanned/non-vector for manual/low-res legibility
          enhancedImageBase64: !hasVectorText ? createContrastEnhancedBase64(canvas) : undefined,
        };
      } finally {
        loadingTask.destroy().catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Client document pixel inspection skipped:', err);
  }
  return null;
}

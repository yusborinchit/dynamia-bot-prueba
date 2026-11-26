import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const TARGET_LONG_SIDE_PX = 2000;
const MAX_SCALE = 3;
const JPEG_QUALITY = 85;

const pdfjsRoot = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const standardFontDataUrl = `${join(pdfjsRoot, 'standard_fonts')}/`;

export class PdfTooLongError extends Error {
  constructor(readonly pageCount: number) {
    super(`El PDF tiene ${pageCount} páginas.`);
  }
}

export async function pdfToJpegPages(data: Uint8Array, maxPages: number): Promise<Uint8Array[]> {
  const loadingTask = getDocument({ data: new Uint8Array(data), standardFontDataUrl });
  const document = await loadingTask.promise;

  try {
    if (document.numPages > maxPages) {
      throw new PdfTooLongError(document.numPages);
    }
    const pages: Uint8Array[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(TARGET_LONG_SIDE_PX / Math.max(base.width, base.height), MAX_SCALE);
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas, viewport, background: 'white' }).promise;
      pages.push(canvas.toBuffer('image/jpeg', JPEG_QUALITY));
      page.cleanup();
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}

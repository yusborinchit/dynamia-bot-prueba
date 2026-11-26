import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { createExtractionModel } from '#/config/ai';
import { env } from '#/config/env';
import { CATALOG } from '#/db/catalog';
import { pdfToJpegPages } from '#/lib/pdf-to-images';
import { extractOrders } from '#/modules/extraction/extract-order';
import type {
  BranchEntry,
  CatalogEntry,
  ConversationEntry,
  MediaPage,
} from '#/modules/extraction/prompt';

const TEXT_PREFIX = 'texto:';
const CAPTION_SEPARATOR = '::';
const MAX_PDF_PAGES = 5;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: 'string' },
    branches: { type: 'string' },
  },
});

const input = z
  .object({
    model: z.string().default(env.AI_MODEL),
    branches: z.string().optional(),
  })
  .parse(values);

if (positionals.length === 0) {
  console.error(
    'Uso: pnpm ai:try-media [--branches sucursales.json] [--model x] "texto:..." foto.jpg "foto.jpg::pie" doc.pdf',
  );
  process.exit(1);
}

const branchFileSchema = z.array(
  z.object({ name: z.string().min(1), aliases: z.array(z.string()).default([]) }),
);

async function loadBranches(path: string | undefined): Promise<BranchEntry[]> {
  if (!path) {
    return [];
  }
  const parsed = branchFileSchema.parse(JSON.parse(await readFile(path, 'utf8')));
  return parsed.map((branch, index) => ({ id: index + 1, ...branch }));
}

type MediaKind = { kind: 'image'; mediaType: string } | { kind: 'pdf' };

function sniffMedia(bytes: Uint8Array): MediaKind | null {
  const head = Buffer.from(bytes.subarray(0, 12));
  if (head.subarray(0, 4).toString('latin1') === '%PDF') {
    return { kind: 'pdf' };
  }
  if (head[0] === 0xff && head[1] === 0xd8) {
    return { kind: 'image', mediaType: 'image/jpeg' };
  }
  if (head.subarray(1, 4).toString('latin1') === 'PNG') {
    return { kind: 'image', mediaType: 'image/png' };
  }
  if (head.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { kind: 'image', mediaType: 'image/webp' };
  }
  return null;
}

async function toEntry(arg: string, index: number): Promise<ConversationEntry> {
  const messageId = index + 1;
  const time = 'local';
  if (arg.startsWith(TEXT_PREFIX)) {
    return {
      kind: 'text',
      messageId,
      time,
      body: arg.slice(TEXT_PREFIX.length).trim(),
      quoted: null,
    };
  }
  const [path = '', caption = null] = arg.split(CAPTION_SEPARATOR);
  const bytes = new Uint8Array(await readFile(path));
  const media = sniffMedia(bytes);
  if (!media) {
    throw new Error(`Formato no soportado: ${path}`);
  }
  if (media.kind === 'image') {
    return {
      kind: 'image',
      messageId,
      time,
      caption,
      pages: [{ data: bytes, mediaType: media.mediaType }],
    };
  }
  const pages: MediaPage[] = (await pdfToJpegPages(bytes, MAX_PDF_PAGES)).map((data) => ({
    data,
    mediaType: 'image/jpeg',
  }));
  return { kind: 'pdf', messageId, time, caption, pages };
}

function describe(arg: string): string {
  if (arg.startsWith(TEXT_PREFIX)) {
    return arg.slice(TEXT_PREFIX.length).trim();
  }
  const [path = '', caption] = arg.split(CAPTION_SEPARATOR);
  return caption ? `[${basename(path)}] pie: "${caption}"` : `[${basename(path)}]`;
}

const catalog: CatalogEntry[] = Object.entries(CATALOG).map(([name, aliases], index) => ({
  id: index + 1,
  name,
  aliases,
}));
const productNames = new Map(catalog.map((entry) => [entry.id, entry.name]));
const branches = await loadBranches(input.branches);
const branchNames = new Map(branches.map((entry) => [entry.id, entry.name]));
const entries = await Promise.all(positionals.map(toEntry));

console.info(
  `Modelo: ${input.model} · catálogo: ${catalog.length} · sucursales: ${branches.length}\n`,
);
for (const [index, arg] of positionals.entries()) {
  console.info(`   #${index + 1}  ${describe(arg)}`);
}

const started = Date.now();
const orders = await extractOrders({
  model: createExtractionModel(input.model),
  catalog,
  branches,
  entries,
});
console.info(`\n${orders.length} pedido(s) en ${Date.now() - started} ms\n`);

for (const order of orders) {
  const branch = order.branch_id ? branchNames.get(order.branch_id) : 'SIN SUCURSAL';
  console.info(
    `── ${branch} · etiqueta: ${order.branch_label ?? '-'} · ${order.items.length} ítems`,
  );
  if (order.notes) {
    console.info(`   notas: ${order.notes}`);
  }
  for (const item of order.items) {
    const product = item.product_id ? productNames.get(item.product_id) : '¿NO RECONOCIDO?';
    console.info(
      `   → #${item.source_message_id ?? '?'} · ${item.quantity} ${item.unit} · ${product} · "${item.raw_text}" · ${item.confidence}`,
    );
  }
  console.info('');
}

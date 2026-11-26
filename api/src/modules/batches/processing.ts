import type { Branch } from '@wsp/contracts';
import { and, eq } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import pLimit from 'p-limit';
import { extractionModel } from '#/config/ai';
import { env } from '#/config/env';
import { db, type Tx } from '#/db/client';
import { batches, orderItems, orders } from '#/db/schema';
import { pdfToJpegPages } from '#/lib/pdf-to-images';
import { normalizeText } from '#/lib/text';
import { labelFitsBranch, listBranches, matchBranch } from '#/modules/branches/service';
import { type ExtractedOrder, extractOrders } from '#/modules/extraction/extract-order';
import type { CatalogEntry, ConversationEntry } from '#/modules/extraction/prompt';
import { listSourceMessages, loadMediaData } from '#/modules/messages/service';
import { listProducts } from '#/modules/products/service';

const MAX_PDF_PAGES = 5;
const PDF_PAGE_MEDIA_TYPE = 'image/jpeg';

const timeFormat = new Intl.DateTimeFormat('es', {
  timeZone: env.APP_TIMEZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export async function loadCatalog(): Promise<CatalogEntry[]> {
  return listProducts();
}

type Conversation = { entries: ConversationEntry[]; hasUnprocessedMedia: boolean };

async function pdfPages(data: Uint8Array) {
  try {
    const pages = await pdfToJpegPages(data, MAX_PDF_PAGES);
    return pages.map((page) => ({ data: page, mediaType: PDF_PAGE_MEDIA_TYPE }));
  } catch {
    return null;
  }
}

export async function conversationOf(batchId: number, buyerId: number): Promise<Conversation> {
  const rows = await listSourceMessages(batchId, buyerId);
  const media = await loadMediaData(rows.filter((row) => row.hasMedia).map((row) => row.id));
  const entries: ConversationEntry[] = [];
  let hasUnprocessedMedia = false;

  for (const row of rows) {
    const time = timeFormat.format(row.sentAt);
    const file = media.get(row.id);
    if (row.kind === 'image' && file) {
      entries.push({
        kind: 'image',
        messageId: row.id,
        time,
        caption: row.body,
        pages: [{ data: file.data, mediaType: file.mimeType }],
      });
      continue;
    }
    const pages = row.kind === 'pdf' && file ? await pdfPages(file.data) : null;
    if (pages) {
      entries.push({ kind: 'pdf', messageId: row.id, time, caption: row.body, pages });
      continue;
    }
    if (row.kind !== 'text') {
      hasUnprocessedMedia = true;
    }
    if (row.body) {
      entries.push({
        kind: 'text',
        messageId: row.id,
        time,
        body: row.body,
        quoted: row.quotedBody,
      });
    }
  }
  return { entries, hasUnprocessedMedia };
}

function groupKey(order: ExtractedOrder): string {
  return order.branch_id !== null
    ? `branch:${order.branch_id}`
    : `label:${normalizeText(order.branch_label ?? '')}`;
}

function joinNotes(notes: (string | null)[]): string | null {
  const present = notes.filter((note): note is string => Boolean(note?.trim()));
  return present.length > 0 ? present.join(' · ') : null;
}

function resolveBranchId(order: ExtractedOrder, branchList: Branch[]): number | null {
  const proposed = branchList.find((branch) => branch.id === order.branch_id);
  if (proposed && labelFitsBranch(proposed, order.branch_label)) {
    return proposed.id;
  }
  return matchBranch(branchList, order.branch_label)?.id ?? null;
}

export function resolveBranches(
  extracted: ExtractedOrder[],
  branchList: Branch[],
): ExtractedOrder[] {
  const grouped = new Map<string, ExtractedOrder>();
  for (const order of extracted) {
    const resolved = { ...order, branch_id: resolveBranchId(order, branchList) };
    const key = groupKey(resolved);
    const existing = grouped.get(key);
    grouped.set(
      key,
      existing
        ? {
            ...existing,
            notes: joinNotes([existing.notes, resolved.notes]),
            items: [...existing.items, ...resolved.items],
          }
        : resolved,
    );
  }
  return [...grouped.values()];
}

async function insertItems(tx: Tx, orderId: number, items: ExtractedOrder['items']) {
  if (items.length === 0) {
    return;
  }
  await tx.insert(orderItems).values(
    items.map((item) => ({
      orderId,
      productId: item.product_id,
      sourceMessageId: item.source_message_id,
      rawText: item.raw_text,
      quantity: item.quantity,
      unit: item.unit,
      confidence: item.confidence,
    })),
  );
}

const EMPTY_DRAFT: ExtractedOrder = { branch_id: null, branch_label: null, notes: null, items: [] };

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Error desconocido';
  return message.slice(0, 300);
}

export async function processOrder(orderId: number, catalog: CatalogEntry[]): Promise<boolean> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!order) {
    return true;
  }
  const { entries, hasUnprocessedMedia } = await conversationOf(order.batchId, order.buyerId);

  if (entries.length === 0 && !hasUnprocessedMedia) {
    await db.delete(orders).where(eq(orders.id, orderId));
    return true;
  }

  try {
    const branchList = await listBranches([order.buyerId]);
    const extracted =
      entries.length === 0
        ? []
        : await extractOrders({ model: extractionModel, catalog, branches: branchList, entries });
    const drafts = resolveBranches(extracted, branchList);
    if (drafts.length === 0 && !hasUnprocessedMedia) {
      await db.delete(orders).where(eq(orders.id, orderId));
      return true;
    }
    const [first = EMPTY_DRAFT, ...rest] = drafts;
    await db.transaction(async (tx) => {
      await tx.delete(orderItems).where(eq(orderItems.orderId, orderId));
      await tx
        .update(orders)
        .set({
          status: 'draft',
          branchId: first.branch_id,
          branchLabel: first.branch_label,
          notes: first.notes,
          hasUnprocessedMedia,
          error: null,
        })
        .where(eq(orders.id, orderId));
      await insertItems(tx, orderId, first.items);
      for (const draft of rest) {
        const [created] = await tx
          .insert(orders)
          .values({
            batchId: order.batchId,
            buyerId: order.buyerId,
            branchId: draft.branch_id,
            branchLabel: draft.branch_label,
            notes: draft.notes,
            status: 'draft',
            hasUnprocessedMedia,
          })
          .returning({ id: orders.id });
        if (!created) {
          throw new Error('Order insert returned no row');
        }
        await insertItems(tx, created.id, draft.items);
      }
    });
    return true;
  } catch (error) {
    await db
      .update(orders)
      .set({ status: 'failed', hasUnprocessedMedia, error: errorMessage(error) })
      .where(eq(orders.id, orderId));
    return false;
  }
}

export async function runBatch(batchId: number, logger: FastifyBaseLogger): Promise<void> {
  const catalog = await loadCatalog();
  const pending = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.batchId, batchId), eq(orders.status, 'processing')));
  const limit = pLimit(env.AI_CONCURRENCY);
  const results = await Promise.all(
    pending.map((order) => limit(() => processOrder(order.id, catalog))),
  );
  await db
    .update(batches)
    .set({ status: 'done', finishedAt: new Date() })
    .where(eq(batches.id, batchId));
  logger.info(
    { batchId, buyers: results.length, failed: results.filter((ok) => !ok).length },
    'Batch processed',
  );
}

export async function recoverInterruptedWork(): Promise<void> {
  await db
    .update(orders)
    .set({ status: 'failed', error: 'Procesamiento interrumpido por un reinicio.' })
    .where(eq(orders.status, 'processing'));
  await db
    .update(batches)
    .set({ status: 'done', finishedAt: new Date() })
    .where(eq(batches.status, 'processing'));
}

import { parseArgs } from 'node:util';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { createExtractionModel } from '#/config/ai';
import { env } from '#/config/env';
import { db, sql } from '#/db/client';
import { messages } from '#/db/schema';
import { conversationOf, loadCatalog, resolveBranches } from '#/modules/batches/processing';
import { listBranches } from '#/modules/branches/service';
import { extractOrders } from '#/modules/extraction/extract-order';
import type { ConversationEntry } from '#/modules/extraction/prompt';

const { values } = parseArgs({
  options: {
    batch: { type: 'string' },
    buyer: { type: 'string' },
    model: { type: 'string' },
  },
});

const input = z
  .object({
    batch: z.coerce.number().int().positive(),
    buyer: z.coerce.number().int().positive().optional(),
    model: z.string().default(env.AI_MODEL),
  })
  .parse(values);

const model = createExtractionModel(input.model);
const catalog = await loadCatalog();
const names = new Map(catalog.map((entry) => [entry.id, entry.name]));

const buyerRows = await db
  .selectDistinct({ buyerId: messages.buyerId })
  .from(messages)
  .where(
    and(
      eq(messages.batchId, input.batch),
      isNull(messages.deletedAt),
      input.buyer ? eq(messages.buyerId, input.buyer) : undefined,
    ),
  );

console.info(`Modelo: ${input.model} · compradores: ${buyerRows.length}\n`);

function describe(entry: ConversationEntry): string {
  if (entry.kind === 'text') {
    return `${entry.body}${entry.quoted ? `  (cita: ${entry.quoted})` : ''}`;
  }
  const label = entry.kind === 'image' ? '[imagen]' : `[PDF, ${entry.pages.length} pág.]`;
  return entry.caption ? `${label} pie: "${entry.caption}"` : label;
}

for (const { buyerId } of buyerRows) {
  const { entries, hasUnprocessedMedia } = await conversationOf(input.batch, buyerId);
  if (entries.length === 0) {
    continue;
  }
  const branchList = await listBranches([buyerId]);
  const branchNames = new Map(branchList.map((branch) => [branch.id, branch.name]));
  const started = Date.now();
  const extracted = await extractOrders({ model, catalog, branches: branchList, entries });
  const orders = resolveBranches(extracted, branchList);
  console.info(
    `── Comprador ${buyerId} (${Date.now() - started} ms)${hasUnprocessedMedia ? ' · con media sin procesar' : ''}`,
  );
  for (const entry of entries) {
    console.info(`   msg ${entry.messageId} · ${entry.time}  ${describe(entry)}`);
  }
  for (const order of orders) {
    const branch = order.branch_id ? branchNames.get(order.branch_id) : 'SIN SUCURSAL';
    console.info(`   ▸ ${branch} · etiqueta: ${order.branch_label ?? '-'}`);
    if (order.notes) {
      console.info(`     notas: ${order.notes}`);
    }
    for (const item of order.items) {
      const product = item.product_id ? names.get(item.product_id) : '¿NO RECONOCIDO?';
      console.info(
        `     → msg ${item.source_message_id ?? '?'} · ${item.quantity} ${item.unit} · ${product} · "${item.raw_text}" · ${item.confidence}`,
      );
    }
  }
  console.info('');
}

await sql.end();

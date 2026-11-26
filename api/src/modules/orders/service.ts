import type {
  OrderBranchBody,
  OrderDetail,
  OrderItem,
  OrderItemsBody,
  OrderListQuery,
  OrderMessage,
  OrderMoveItemsBody,
  OrderMoveItemsResponse,
  OrderSummary,
  SellerBatch,
  SellerBatchParams,
  User,
} from '@wsp/contracts';
import { and, asc, count, desc, eq, inArray, ne, type SQL } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import { db, type Tx } from '#/db/client';
import { batches, branches, orderItems, orders } from '#/db/schema';
import { toIso, toIsoOrNull } from '#/lib/dates';
import { conflict, notFound, unprocessable } from '#/lib/http-error';
import { loadCatalog, processOrder } from '#/modules/batches/processing';
import { learnBranchAlias } from '#/modules/branches/service';
import { buyerName } from '#/modules/buyers/service';
import { listSourceMessages } from '#/modules/messages/service';
import { learnAlias } from '#/modules/products/service';

const orderWith = {
  buyer: true,
  branch: { columns: { id: true, name: true } },
  items: { with: { product: { columns: { name: true } } }, orderBy: asc(orderItems.id) },
} as const;

type OrderRow = NonNullable<
  Awaited<ReturnType<typeof db.query.orders.findFirst<{ with: typeof orderWith }>>>
>;

function toItem(item: OrderRow['items'][number]): OrderItem {
  return {
    id: item.id,
    product_id: item.productId,
    product_name: item.product?.name ?? null,
    source_message_id: item.sourceMessageId,
    raw_text: item.rawText,
    quantity: item.quantity,
    unit: item.unit,
    confidence: item.confidence,
  };
}

function toSummary(row: OrderRow): OrderSummary {
  return {
    id: row.id,
    batch_id: row.batchId,
    buyer: { id: row.buyer.id, name: buyerName(row.buyer) },
    branch: row.branch ? { id: row.branch.id, name: row.branch.name } : null,
    branch_label: row.branchLabel,
    notes: row.notes,
    status: row.status,
    has_unprocessed_media: row.hasUnprocessedMedia,
    item_count: row.items.length,
    unknown_count: row.items.filter((item) => item.productId === null).length,
    error: row.error,
    items: row.items.map(toItem),
    created_at: toIso(row.createdAt),
    approved_at: toIsoOrNull(row.approvedAt),
  };
}

export async function listOrders(query: OrderListQuery): Promise<OrderSummary[]> {
  const filters: SQL[] = [];
  if (query.status) {
    filters.push(eq(orders.status, query.status));
  }
  const rows = await db.query.orders.findMany({
    with: orderWith,
    where: and(...filters),
    orderBy: desc(orders.id),
    limit: 300,
  });
  return rows.map(toSummary);
}

async function messagesOf(batchId: number, buyerId: number): Promise<OrderMessage[]> {
  const rows = await listSourceMessages(batchId, buyerId);
  return rows.map((message) => ({
    id: message.id,
    kind: message.kind,
    has_media: message.hasMedia,
    body: message.body,
    quoted_body: message.quotedBody,
    sent_at: toIso(message.sentAt),
  }));
}

export async function getOrder(id: number): Promise<OrderDetail> {
  const row = await db.query.orders.findFirst({ with: orderWith, where: eq(orders.id, id) });
  if (!row) {
    throw notFound('Pedido no encontrado.');
  }
  return { ...toSummary(row), messages: await messagesOf(row.batchId, row.buyerId) };
}

export async function getSellerBatch(params: SellerBatchParams): Promise<SellerBatch> {
  const rows = await db.query.orders.findMany({
    with: orderWith,
    where: and(eq(orders.batchId, params.batchId), eq(orders.buyerId, params.sellerId)),
    orderBy: asc(orders.id),
  });
  const [batch] = await db.select().from(batches).where(eq(batches.id, params.batchId));
  const [first] = rows;
  if (!batch || !first) {
    throw notFound('No hay pedidos de ese vendedor en esa tanda.');
  }
  return {
    batch_id: batch.id,
    seller: { id: first.buyer.id, name: buyerName(first.buyer) },
    created_at: toIso(batch.createdAt),
    messages: await messagesOf(params.batchId, params.sellerId),
    orders: rows.map(toSummary),
  };
}

async function requireStatus(id: number, allowed: OrderSummary['status'][]): Promise<void> {
  const [order] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, id));
  if (!order) {
    throw notFound('Pedido no encontrado.');
  }
  if (!allowed.includes(order.status)) {
    throw conflict('El pedido no se puede modificar en su estado actual.');
  }
}

async function assertSourcesBelongToOrder(id: number, body: OrderItemsBody): Promise<void> {
  const sourceIds = body.items
    .map((item) => item.source_message_id)
    .filter((sourceId): sourceId is number => sourceId !== null);
  if (sourceIds.length === 0) {
    return;
  }
  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  const known = order
    ? new Set((await listSourceMessages(order.batchId, order.buyerId)).map((message) => message.id))
    : new Set<number>();
  if (sourceIds.some((sourceId) => !known.has(sourceId))) {
    throw unprocessable('Hay productos vinculados a mensajes que no son de este pedido.');
  }
}

export async function updateOrderItems(id: number, body: OrderItemsBody): Promise<OrderDetail> {
  await requireStatus(id, ['draft', 'failed']);
  await assertSourcesBelongToOrder(id, body);
  await db.transaction(async (tx) => {
    await tx.delete(orderItems).where(eq(orderItems.orderId, id));
    if (body.items.length > 0) {
      await tx.insert(orderItems).values(
        body.items.map((item) => ({
          orderId: id,
          productId: item.product_id,
          sourceMessageId: item.source_message_id,
          rawText: item.raw_text,
          quantity: item.quantity,
          unit: item.unit,
          confidence: null,
        })),
      );
    }
    for (const item of body.items) {
      if (item.product_id !== null) {
        await learnAlias(tx, item.product_id, item.raw_text);
      }
    }
    await tx.update(orders).set({ status: 'draft', error: null }).where(eq(orders.id, id));
  });
  return getOrder(id);
}

export async function approveOrder(id: number, user: User): Promise<OrderDetail> {
  await requireStatus(id, ['draft']);
  await db
    .update(orders)
    .set({ status: 'approved', approvedAt: new Date(), approvedBy: user.id })
    .where(eq(orders.id, id));
  return getOrder(id);
}

export async function retryOrder(id: number, logger: FastifyBaseLogger): Promise<OrderDetail> {
  await requireStatus(id, ['failed']);
  await db.update(orders).set({ status: 'processing', error: null }).where(eq(orders.id, id));
  loadCatalog()
    .then((catalog) => processOrder(id, catalog))
    .catch((error: unknown) => {
      logger.error({ err: error, orderId: id }, 'Order retry failed');
    });
  return getOrder(id);
}

type OrderRecord = typeof orders.$inferSelect;

async function findSibling(tx: Tx, order: OrderRecord, branchId: number) {
  const [sibling] = await tx
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.batchId, order.batchId),
        eq(orders.buyerId, order.buyerId),
        eq(orders.branchId, branchId),
        ne(orders.id, order.id),
      ),
    );
  return sibling ?? null;
}

async function assertBuyerBranch(tx: Tx, order: OrderRecord, branchId: number): Promise<void> {
  const [branch] = await tx
    .select({ buyerId: branches.buyerId })
    .from(branches)
    .where(eq(branches.id, branchId));
  if (!branch || branch.buyerId !== order.buyerId) {
    throw unprocessable('Ese cliente no es de este vendedor.');
  }
}

function assertMergeable(target: OrderRecord): void {
  if (target.status === 'approved' || target.status === 'processing') {
    throw conflict('Ese cliente ya tiene un pedido aprobado o en proceso en esta tanda.');
  }
}

async function findOrCreateBranchOrder(
  tx: Tx,
  order: OrderRecord,
  branchId: number | null,
): Promise<number> {
  if (branchId !== null) {
    await assertBuyerBranch(tx, order, branchId);
    const sibling = await findSibling(tx, order, branchId);
    if (sibling) {
      assertMergeable(sibling);
      await tx
        .update(orders)
        .set({ status: 'draft', error: null })
        .where(eq(orders.id, sibling.id));
      return sibling.id;
    }
  }
  const [created] = await tx
    .insert(orders)
    .values({ batchId: order.batchId, buyerId: order.buyerId, branchId, status: 'draft' })
    .returning({ id: orders.id });
  if (!created) {
    throw new Error('Order insert returned no row');
  }
  return created.id;
}

export async function setOrderBranch(id: number, body: OrderBranchBody): Promise<OrderDetail> {
  await requireStatus(id, ['draft', 'failed']);
  const targetId = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!order) {
      throw notFound('Pedido no encontrado.');
    }
    if (body.branch_id === null) {
      await tx.update(orders).set({ branchId: null }).where(eq(orders.id, id));
      return id;
    }
    await assertBuyerBranch(tx, order, body.branch_id);
    if (order.branchLabel) {
      await learnBranchAlias(tx, body.branch_id, order.branchLabel);
    }
    const sibling = await findSibling(tx, order, body.branch_id);
    if (!sibling) {
      await tx.update(orders).set({ branchId: body.branch_id }).where(eq(orders.id, id));
      return id;
    }
    assertMergeable(sibling);
    await tx.update(orderItems).set({ orderId: sibling.id }).where(eq(orderItems.orderId, id));
    await tx
      .update(orders)
      .set({
        status: 'draft',
        error: null,
        notes: [sibling.notes, order.notes].filter(Boolean).join(' · ') || null,
        hasUnprocessedMedia: sibling.hasUnprocessedMedia || order.hasUnprocessedMedia,
      })
      .where(eq(orders.id, sibling.id));
    await tx.delete(orders).where(eq(orders.id, id));
    return sibling.id;
  });
  return getOrder(targetId);
}

export async function moveOrderItems(
  id: number,
  body: OrderMoveItemsBody,
): Promise<OrderMoveItemsResponse> {
  await requireStatus(id, ['draft', 'failed']);
  const itemIds = [...new Set(body.item_ids)];
  const moved = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!order) {
      throw notFound('Pedido no encontrado.');
    }
    if (body.branch_id !== null && body.branch_id === order.branchId) {
      throw unprocessable('Esos productos ya son de ese cliente.');
    }
    const owned = await tx
      .select({ id: orderItems.id })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, id), inArray(orderItems.id, itemIds)));
    if (owned.length !== itemIds.length) {
      throw unprocessable('Algunos productos no son de este pedido.');
    }
    const targetId = await findOrCreateBranchOrder(tx, order, body.branch_id);
    await tx.update(orderItems).set({ orderId: targetId }).where(inArray(orderItems.id, itemIds));
    const [remaining] = await tx
      .select({ total: count() })
      .from(orderItems)
      .where(eq(orderItems.orderId, id));
    const empty = (remaining?.total ?? 0) === 0 && !order.hasUnprocessedMedia;
    if (empty) {
      await tx.delete(orders).where(eq(orders.id, id));
    }
    return { targetId, sourceId: empty ? null : id };
  });
  return {
    source: moved.sourceId === null ? null : await getOrder(moved.sourceId),
    target: await getOrder(moved.targetId),
  };
}

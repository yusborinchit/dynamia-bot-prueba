import type { OrderMessage, OrderSummary } from '@wsp/contracts';
import { z } from 'zod';
import { type ClientState, clientName, clientState } from '#/features/orders/lib/order-client';

const MIN_NAME_LENGTH = 3;

export const messageScopeSchema = z.enum(['client', 'all']);

export type MessageScope = z.infer<typeof messageScopeSchema>;

export const sellerBatchSearchSchema = z.object({
  client: z.number().int().positive().optional(),
  messages: messageScopeSchema.default('client'),
});

export type NamedClient = { orderId: number; name: string };

export type MessageDestination = NamedClient & { count: number };

export type MessageInfo = {
  number: number;
  namedClients: NamedClient[];
  destinations: MessageDestination[];
  contextOrderIds: number[];
};

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function namesOf(order: OrderSummary): string[] {
  return [order.branch?.name, order.branch_label].filter((name): name is string =>
    Boolean(name && name.length >= MIN_NAME_LENGTH),
  );
}

function namedClients(message: OrderMessage, orders: OrderSummary[]): NamedClient[] {
  if (!message.body) {
    return [];
  }
  const body = normalize(message.body);
  return orders
    .filter((order) => namesOf(order).some((name) => body.includes(normalize(name))))
    .map((order) => ({ orderId: order.id, name: clientName(order) }));
}

export function belongsToOrder(info: MessageInfo | undefined, orderId: number): boolean {
  return Boolean(
    info &&
      (info.destinations.some((destination) => destination.orderId === orderId) ||
        info.namedClients.some((client) => client.orderId === orderId) ||
        info.contextOrderIds.includes(orderId)),
  );
}

export function nextPendingOrder(
  orders: OrderSummary[],
  currentId: number,
): OrderSummary | undefined {
  const index = orders.findIndex((order) => order.id === currentId);
  const rotated = [...orders.slice(index + 1), ...orders.slice(0, index)];
  return rotated.find((order) => order.status !== 'approved');
}

function destinations(messageId: number, orders: OrderSummary[]): MessageDestination[] {
  return orders
    .map((order) => ({
      orderId: order.id,
      name: clientName(order),
      count: order.items.filter((item) => item.source_message_id === messageId).length,
    }))
    .filter((destination) => destination.count > 0);
}

export function messageInfos(
  messages: OrderMessage[],
  orders: OrderSummary[],
): Map<number, MessageInfo> {
  const infos = new Map<number, MessageInfo>();
  let previousOwners: number[] = [];
  for (const [index, message] of messages.entries()) {
    const named = namedClients(message, orders);
    const sent = destinations(message.id, orders);
    const owners = [...sent, ...named].map((client) => client.orderId);
    infos.set(message.id, {
      number: index + 1,
      namedClients: named,
      destinations: sent,
      contextOrderIds: owners.length === 0 ? previousOwners : [],
    });
    if (owners.length > 0) {
      previousOwners = [...new Set(owners)];
    }
  }
  return infos;
}

const stateRank: Record<ClientState, number> = { new: 0, unidentified: 0, known: 1 };
const statusRank: Record<OrderSummary['status'], number> = {
  failed: 0,
  processing: 1,
  draft: 1,
  approved: 2,
};

export function sortClientOrders(orders: OrderSummary[]): OrderSummary[] {
  return [...orders].sort(
    (a, b) =>
      statusRank[a.status] - statusRank[b.status] ||
      stateRank[clientState(a)] - stateRank[clientState(b)] ||
      clientName(a).localeCompare(clientName(b)),
  );
}

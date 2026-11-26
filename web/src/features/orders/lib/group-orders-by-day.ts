import type { OrderStatus, OrderSummary } from '@wsp/contracts';

export type OrderSellerGroup = {
  key: string;
  batchId: number;
  seller: OrderSummary['buyer'];
  orders: OrderSummary[];
};

export type OrderDayGroup = {
  key: string;
  label: string;
  sellers: OrderSellerGroup[];
};

const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const weekdayFormat = new Intl.DateTimeFormat('es-UY', { weekday: 'long' });

const shortDateFormat = new Intl.DateTimeFormat('es-UY', { day: '2-digit', month: '2-digit' });

const statusRank: Record<OrderStatus, number> = {
  failed: 0,
  draft: 1,
  processing: 2,
  approved: 3,
};

function dayKey(date: Date): string {
  return dayKeyFormat.format(date);
}

function dayLabel(date: Date, today: Date): string {
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const dateText = `${weekdayFormat.format(date)} ${shortDateFormat.format(date)}`;
  if (dayKey(date) === dayKey(today)) return `Hoy · ${dateText}`;
  if (dayKey(date) === dayKey(yesterday)) return `Ayer · ${dateText}`;
  return dateText;
}

function compareOrders(a: OrderSummary, b: OrderSummary): number {
  return statusRank[a.status] - statusRank[b.status] || b.created_at.localeCompare(a.created_at);
}

function groupBySeller(orders: OrderSummary[]): OrderSellerGroup[] {
  const sellers = new Map<string, OrderSellerGroup>();
  for (const order of [...orders].sort(compareOrders)) {
    const key = `${order.batch_id}-${order.buyer.id}`;
    const group = sellers.get(key) ?? {
      key,
      batchId: order.batch_id,
      seller: order.buyer,
      orders: [],
    };
    group.orders.push(order);
    sellers.set(key, group);
  }
  return [...sellers.values()];
}

export function groupOrdersByDay(orders: OrderSummary[], today = new Date()): OrderDayGroup[] {
  const days = new Map<string, { key: string; label: string; orders: OrderSummary[] }>();
  for (const order of orders) {
    const createdAt = new Date(order.created_at);
    const key = dayKey(createdAt);
    const day = days.get(key) ?? { key, label: dayLabel(createdAt, today), orders: [] };
    day.orders.push(order);
    days.set(key, day);
  }
  return [...days.values()]
    .sort((a, b) => b.key.localeCompare(a.key))
    .map((day) => ({ key: day.key, label: day.label, sellers: groupBySeller(day.orders) }));
}

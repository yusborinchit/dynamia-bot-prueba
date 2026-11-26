import { Link } from '@tanstack/react-router';
import type { OrderSummary } from '@wsp/contracts';
import { ArrowRight, UserRound } from 'lucide-react';
import OrderCard from '#/features/orders/components/order-card';
import type { OrderSellerGroup } from '#/features/orders/lib/group-orders-by-day';

type Props = {
  group: OrderSellerGroup;
};

function summary(orders: OrderSummary[]): string {
  const clients = orders.length === 1 ? '1 cliente' : `${orders.length} clientes`;
  const pending = orders.filter((order) => order.status === 'draft' || order.status === 'failed');
  return pending.length > 0 ? `${clients} · ${pending.length} por revisar` : clients;
}

export default function OrdersSellerGroup({ group }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex flex-wrap items-baseline gap-x-2">
          <span className="inline-flex items-center gap-2 font-semibold">
            <UserRound className="size-4 text-muted-foreground" />
            {group.seller.name}
          </span>
          <span className="text-muted-foreground text-sm">vendedor · {summary(group.orders)}</span>
        </h3>
        <Link
          to="/batches/$batchId/sellers/$sellerId"
          params={{ batchId: String(group.batchId), sellerId: String(group.seller.id) }}
          className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-medium text-primary text-sm hover:bg-accent"
        >
          Revisar la tanda
          <ArrowRight className="size-4" />
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {group.orders.map((order) => (
          <OrderCard key={order.id} order={order} />
        ))}
      </div>
    </div>
  );
}

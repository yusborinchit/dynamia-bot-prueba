import type { OrderSummary } from '@wsp/contracts';
import { CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react';
import { clientName, clientState } from '#/features/orders/lib/order-client';

type Props = {
  orders: OrderSummary[];
  selectedOrderId: number;
  onSelect: (orderId: number) => void;
};

function StatusIcon({ order }: { order: OrderSummary }) {
  if (order.status === 'approved') {
    return <CircleCheck className="size-4 shrink-0 text-status-done-foreground" />;
  }
  if (order.status === 'failed' || clientState(order) !== 'known') {
    return <TriangleAlert className="size-4 shrink-0 text-destructive" />;
  }
  return <CircleDashed className="size-4 shrink-0 text-muted-foreground" />;
}

export default function SellerBatchClients({ orders, selectedOrderId, onSelect }: Props) {
  return (
    <ul className="flex flex-col gap-1">
      {orders.map((order) => (
        <li key={order.id}>
          <button
            type="button"
            aria-current={order.id === selectedOrderId}
            className="flex w-full cursor-pointer items-start gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted aria-[current=true]:bg-accent aria-[current=true]:text-accent-foreground"
            onClick={() => onSelect(order.id)}
          >
            <StatusIcon order={order} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{clientName(order)}</span>
              <span className="text-muted-foreground text-xs">
                {order.items.length === 1 ? '1 producto' : `${order.items.length} productos`}
                {order.status === 'approved' && ' · aprobado'}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

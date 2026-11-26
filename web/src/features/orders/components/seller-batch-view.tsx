import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { SellerBatchParams } from '@wsp/contracts';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import ClientOrderCard from '#/features/orders/components/client-order-card';
import SellerBatchClients from '#/features/orders/components/seller-batch-clients';
import SellerBatchMessages from '#/features/orders/components/seller-batch-messages';
import {
  belongsToOrder,
  type MessageScope,
  messageInfos,
  nextPendingOrder,
  sortClientOrders,
} from '#/features/orders/lib/seller-batch';
import { sellerBatchQueryOptions } from '#/features/orders/queries/orders';
import { formatDateTime } from '#/lib/format-date-time';

type Props = {
  params: SellerBatchParams;
  selectedClient: number | undefined;
  scope: MessageScope;
  onSelectClient: (orderId: number) => void;
  onScopeChange: (scope: MessageScope) => void;
};

const SCOPES: { value: MessageScope; label: string }[] = [
  { value: 'client', label: 'De este cliente' },
  { value: 'all', label: 'Todos los del vendedor' },
];

export default function SellerBatchView({
  params,
  selectedClient,
  scope,
  onSelectClient,
  onScopeChange,
}: Props) {
  const { data } = useSuspenseQuery(sellerBatchQueryOptions(params));
  const [focusedMessageId, setFocusedMessageId] = useState<number | null>(null);
  const orders = sortClientOrders(data.orders);
  const selected =
    orders.find((order) => order.id === selectedClient) ??
    orders.find((order) => order.status !== 'approved') ??
    orders[0];

  if (!selected) {
    return null;
  }

  const infos = messageInfos(data.messages, data.orders);
  const messageNumbers = new Map([...infos].map(([id, info]) => [id, info.number]));
  const ownMessages = data.messages.filter((message) =>
    belongsToOrder(infos.get(message.id), selected.id),
  );
  const visible = scope === 'all' ? data.messages : ownMessages;
  const approvedCount = data.orders.filter((order) => order.status === 'approved').length;

  function handleApproved() {
    if (!selected) {
      return;
    }
    const next = nextPendingOrder(orders, selected.id);
    if (next) {
      onSelectClient(next.id);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          to="/orders"
          className="inline-flex items-center gap-2 self-start text-muted-foreground text-sm hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Pedidos
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="font-semibold text-xl">Tanda de {data.seller.name}</h1>
          <p className="text-muted-foreground text-sm">
            {formatDateTime(data.created_at)} · {approvedCount} de {data.orders.length} clientes
            aprobados
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,2fr)_minmax(0,3fr)]">
        <aside className="flex flex-col gap-2 lg:sticky lg:top-4">
          <h2 className="px-3 font-medium text-muted-foreground text-xs uppercase tracking-widest">
            Clientes
          </h2>
          <SellerBatchClients
            orders={orders}
            selectedOrderId={selected.id}
            onSelect={onSelectClient}
          />
        </aside>

        <section className="flex flex-col gap-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium text-muted-foreground text-xs uppercase tracking-widest">
              Mensajes
            </h2>
            <div className="flex gap-1 rounded-md bg-muted p-1">
              {SCOPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={option.value === scope}
                  className="cursor-pointer rounded-md px-2 py-1 font-medium text-muted-foreground text-xs transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs"
                  onClick={() => onScopeChange(option.value)}
                >
                  {option.label} (
                  {option.value === 'all' ? data.messages.length : ownMessages.length})
                </button>
              ))}
            </div>
          </div>
          {scope === 'all' && (
            <p className="text-muted-foreground text-xs">
              Los mensajes de este cliente están resaltados. Tocá a qué cliente fue un mensaje para
              ir a ese cliente.
            </p>
          )}
          <SellerBatchMessages
            messages={visible}
            infos={infos}
            selectedOrderId={selected.id}
            focusedMessageId={focusedMessageId}
            onSelectClient={onSelectClient}
          />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-medium text-muted-foreground text-xs uppercase tracking-widest">
            Productos
          </h2>
          <ClientOrderCard
            key={`${selected.id}-${selected.status}-${selected.items.map((item) => item.id).join('.')}`}
            order={selected}
            messageNumbers={messageNumbers}
            focusedMessageId={focusedMessageId}
            onFocusMessage={setFocusedMessageId}
            onApproved={handleApproved}
          />
        </section>
      </div>
    </div>
  );
}

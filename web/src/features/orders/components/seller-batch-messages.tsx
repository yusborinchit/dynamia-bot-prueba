import type { MessageKind, OrderMessage } from '@wsp/contracts';
import { ArrowRight, Paperclip, Store } from 'lucide-react';
import OrderMessageMedia from '#/features/orders/components/order-message-media';
import { belongsToOrder, type MessageInfo } from '#/features/orders/lib/seller-batch';
import { formatTime } from '#/lib/format-date-time';

const UNPROCESSED_LABELS: Record<Exclude<MessageKind, 'text'>, string> = {
  image: 'Foto que no se pudo descargar (revisar en WhatsApp)',
  pdf: 'PDF que no se pudo descargar (revisar en WhatsApp)',
  media: 'Audio, video o archivo (no se procesa)',
};

type Props = {
  messages: OrderMessage[];
  infos: Map<number, MessageInfo>;
  selectedOrderId: number;
  focusedMessageId: number | null;
  onSelectClient: (orderId: number) => void;
};

const chipClass =
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 data-[current=true]:bg-accent data-[current=true]:text-accent-foreground data-[current=false]:cursor-pointer data-[current=false]:bg-muted data-[current=false]:hover:bg-accent';

export default function SellerBatchMessages({
  messages,
  infos,
  selectedOrderId,
  focusedMessageId,
  onSelectClient,
}: Props) {
  if (messages.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-8 text-center text-muted-foreground text-sm">
        Ningún mensaje generó productos para este cliente.
      </p>
    );
  }

  return (
    <ol className="flex flex-col gap-3">
      {messages.map((message) => {
        const info = infos.get(message.id);
        const own = belongsToOrder(info, selectedOrderId);
        return (
          <li
            key={message.id}
            id={`message-${message.id}`}
            data-own={own}
            data-focused={message.id === focusedMessageId}
            className="flex scroll-mt-4 flex-col gap-2 rounded-lg border bg-card p-3 shadow-xs transition-opacity data-[focused=true]:ring-2 data-[focused=true]:ring-ring/40 data-[own=false]:opacity-60 data-[own=true]:border-primary/60 hover:opacity-100"
          >
            <span className="text-muted-foreground text-xs">
              Mensaje #{info?.number} · {formatTime(message.sent_at)}
            </span>
            {message.quoted_body && (
              <p className="rounded-r-md border-primary border-l-2 bg-muted py-1 pl-2 text-muted-foreground text-xs">
                {message.quoted_body}
              </p>
            )}
            {message.has_media ? (
              <OrderMessageMedia message={message} />
            ) : (
              message.kind !== 'text' && (
                <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
                  <Paperclip className="size-4" />
                  {UNPROCESSED_LABELS[message.kind]}
                </span>
              )
            )}
            {message.body && <p className="whitespace-pre-wrap text-sm">{message.body}</p>}
            {info && (info.namedClients.length > 0 || info.destinations.length > 0) ? (
              <div className="flex flex-wrap gap-2 border-t pt-2 text-xs">
                {info.namedClients.map((client) => (
                  <button
                    key={`named-${client.orderId}`}
                    type="button"
                    data-current={client.orderId === selectedOrderId}
                    disabled={client.orderId === selectedOrderId}
                    className={chipClass}
                    onClick={() => onSelectClient(client.orderId)}
                  >
                    <Store className="size-3" />
                    Nombra a {client.name}
                  </button>
                ))}
                {info.destinations.map((destination) => (
                  <button
                    key={`to-${destination.orderId}`}
                    type="button"
                    data-current={destination.orderId === selectedOrderId}
                    disabled={destination.orderId === selectedOrderId}
                    className={chipClass}
                    onClick={() => onSelectClient(destination.orderId)}
                  >
                    <ArrowRight className="size-3" />
                    {destination.count === 1 ? '1 producto' : `${destination.count} productos`} en{' '}
                    {destination.name}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-xs">
                {info && info.contextOrderIds.length > 0
                  ? 'No generó productos: es una aclaración o corrección del mensaje anterior.'
                  : 'No generó productos.'}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

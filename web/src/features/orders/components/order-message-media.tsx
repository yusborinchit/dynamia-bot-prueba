import { useQuery } from '@tanstack/react-query';
import type { OrderMessage } from '@wsp/contracts';
import { FileText } from 'lucide-react';
import { messageMediaQueryOptions } from '#/features/orders/queries/orders';
import { useObjectUrl } from '#/lib/use-object-url';

type Props = {
  message: OrderMessage;
};

export default function OrderMessageMedia({ message }: Props) {
  const { data, isError } = useQuery(messageMediaQueryOptions(message.id));
  const url = useObjectUrl(data);

  if (isError) {
    return <p className="text-destructive text-xs">No pudimos cargar el archivo.</p>;
  }
  if (!url) {
    return <div className="h-40 animate-pulse rounded-md bg-card/60" />;
  }
  if (message.kind === 'pdf') {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 self-start rounded-md border bg-card px-3 py-2 text-sm shadow-xs hover:bg-muted"
      >
        <FileText className="size-4" />
        Abrir PDF
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block rounded-md">
      <img
        src={url}
        alt="Imagen enviada por el vendedor"
        className="max-h-96 w-full rounded-md bg-card object-contain"
      />
    </a>
  );
}

import type { FallbackProps } from 'react-error-boundary';
import QueryErrorState from '#/components/query-error-state';

export default function SellerBatchError({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <QueryErrorState
      error={error}
      message="No pudimos cargar la tanda."
      notFound="No hay pedidos de ese vendedor en esa tanda."
      onRetry={resetErrorBoundary}
    />
  );
}

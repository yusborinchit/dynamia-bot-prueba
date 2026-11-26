import { createFileRoute } from '@tanstack/react-router';
import { sellerBatchParamsSchema } from '@wsp/contracts';
import { QueryBoundary } from '#/components/ui/query-boundary';
import SellerBatchError from '#/features/orders/components/seller-batch-error';
import SellerBatchView from '#/features/orders/components/seller-batch-view';
import { type MessageScope, sellerBatchSearchSchema } from '#/features/orders/lib/seller-batch';

export const Route = createFileRoute('/_authed/batches/$batchId/sellers/$sellerId')({
  validateSearch: sellerBatchSearchSchema,
  component: SellerBatchPage,
});

function SellerBatchPage() {
  const params = sellerBatchParamsSchema.parse(Route.useParams());
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  function handleSelectClient(client: number) {
    navigate({ search: (current) => ({ ...current, client }), replace: true });
  }

  function handleScopeChange(messages: MessageScope) {
    navigate({ search: (current) => ({ ...current, messages }), replace: true });
  }

  return (
    <div className="p-6">
      <QueryBoundary
        fallback={<div className="h-96 animate-pulse rounded-lg border bg-card" />}
        errorFallback={SellerBatchError}
      >
        <SellerBatchView
          key={`${params.batchId}-${params.sellerId}`}
          params={params}
          selectedClient={search.client}
          scope={search.messages}
          onSelectClient={handleSelectClient}
          onScopeChange={handleScopeChange}
        />
      </QueryBoundary>
    </div>
  );
}

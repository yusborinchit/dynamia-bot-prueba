import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { OrderListQuery, SellerBatchParams } from '@wsp/contracts';
import { getMessageMedia, getSellerBatch, listOrders } from '#/features/orders/api/orders';

export const orderKeys = {
  all: ['orders'] as const,
  list: (query: OrderListQuery) => [...orderKeys.all, 'list', query] as const,
  sellerBatch: (params: SellerBatchParams) =>
    [...orderKeys.all, 'seller-batch', params.batchId, params.sellerId] as const,
  media: (messageId: number) => ['message-media', messageId] as const,
};

export function ordersQueryOptions(query: OrderListQuery) {
  return queryOptions({
    queryKey: orderKeys.list(query),
    queryFn: () => listOrders(query),
    placeholderData: keepPreviousData,
    refetchInterval: (current) =>
      current.state.data?.some((order) => order.status === 'processing') ? 2_000 : false,
  });
}

export function sellerBatchQueryOptions(params: SellerBatchParams) {
  return queryOptions({
    queryKey: orderKeys.sellerBatch(params),
    queryFn: () => getSellerBatch(params),
    refetchInterval: (current) =>
      current.state.data?.orders.some((order) => order.status === 'processing') ? 2_000 : false,
  });
}

export function messageMediaQueryOptions(messageId: number) {
  return queryOptions({
    queryKey: orderKeys.media(messageId),
    queryFn: () => getMessageMedia(messageId),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 10 * 60_000,
  });
}

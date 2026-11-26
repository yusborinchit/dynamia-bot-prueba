import {
  type OrderBranchBody,
  type OrderDetail,
  type OrderItemsBody,
  type OrderListQuery,
  type OrderMoveItemsBody,
  type OrderMoveItemsResponse,
  type OrderSummary,
  orderDetailSchema,
  orderListResponseSchema,
  orderMoveItemsResponseSchema,
  type SellerBatch,
  type SellerBatchParams,
  sellerBatchSchema,
} from '@wsp/contracts';
import { apiError } from '#/lib/api/api-error';
import { api } from '#/lib/api/client';

export async function listOrders(query: OrderListQuery): Promise<OrderSummary[]> {
  const searchParams: Record<string, string | number> = {};
  if (query.status) {
    searchParams.status = query.status;
  }
  return orderListResponseSchema.parse(await api.get('orders', { searchParams }).json()).data;
}

export async function getSellerBatch(params: SellerBatchParams): Promise<SellerBatch> {
  return sellerBatchSchema.parse(
    await api.get(`batches/${params.batchId}/sellers/${params.sellerId}`).json(),
  );
}

export async function updateOrderItems({
  id,
  body,
}: {
  id: number;
  body: OrderItemsBody;
}): Promise<OrderDetail> {
  try {
    return orderDetailSchema.parse(await api.put(`orders/${id}/items`, { json: body }).json());
  } catch (error) {
    throw apiError(error, 'No pudimos guardar el pedido.');
  }
}

export async function approveOrder(id: number): Promise<OrderDetail> {
  try {
    return orderDetailSchema.parse(await api.post(`orders/${id}/approve`).json());
  } catch (error) {
    throw apiError(error, 'No pudimos aprobar el pedido.');
  }
}

export async function retryOrder(id: number): Promise<OrderDetail> {
  try {
    return orderDetailSchema.parse(await api.post(`orders/${id}/retry`).json());
  } catch (error) {
    throw apiError(error, 'No pudimos reintentar el pedido.');
  }
}

export async function setOrderBranch({
  id,
  body,
}: {
  id: number;
  body: OrderBranchBody;
}): Promise<OrderDetail> {
  try {
    return orderDetailSchema.parse(await api.put(`orders/${id}/branch`, { json: body }).json());
  } catch (error) {
    throw apiError(error, 'No pudimos cambiar el cliente.');
  }
}

export async function getMessageMedia(messageId: number): Promise<Blob> {
  return api.get(`messages/${messageId}/media`, { headers: { Accept: '*/*' } }).blob();
}

export async function moveOrderItems({
  id,
  body,
}: {
  id: number;
  body: OrderMoveItemsBody;
}): Promise<OrderMoveItemsResponse> {
  try {
    return orderMoveItemsResponseSchema.parse(
      await api.post(`orders/${id}/move-items`, { json: body }).json(),
    );
  } catch (error) {
    throw apiError(error, 'No pudimos mover los productos.');
  }
}

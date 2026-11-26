import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { OrderDetail, OrderMoveItemsResponse } from '@wsp/contracts';
import { toast } from '#/components/ui/toast';
import { buyerKeys } from '#/features/buyers/queries/buyers';
import {
  approveOrder,
  moveOrderItems,
  retryOrder,
  setOrderBranch,
  updateOrderItems,
} from '#/features/orders/api/orders';
import { orderKeys } from '#/features/orders/queries/orders';
import { productKeys } from '#/features/products/queries/products';

function useRefreshOrders() {
  const queryClient = useQueryClient();

  return async function refresh() {
    await queryClient.invalidateQueries({ queryKey: orderKeys.all });
  };
}

function showError(error: Error) {
  toast.error(error.message);
}

export function useSaveOrderItemsMutation() {
  const queryClient = useQueryClient();
  const refresh = useRefreshOrders();

  async function handleSuccess() {
    await refresh();
    await queryClient.invalidateQueries({ queryKey: productKeys.all });
  }

  return useMutation({ mutationFn: updateOrderItems, onSuccess: handleSuccess });
}

export function useApproveOrderMutation() {
  const refresh = useRefreshOrders();

  async function handleSuccess(order: OrderDetail) {
    await refresh();
    toast.success(`Pedido de ${order.branch?.name ?? 'cliente sin identificar'} aprobado.`);
  }

  return useMutation({ mutationFn: approveOrder, onSuccess: handleSuccess });
}

export function useRetryOrderMutation() {
  const refresh = useRefreshOrders();

  return useMutation({ mutationFn: retryOrder, onSuccess: refresh, onError: showError });
}

export function useSetOrderBranchMutation() {
  const queryClient = useQueryClient();
  const refresh = useRefreshOrders();

  async function handleSuccess(order: OrderDetail, variables: { id: number }) {
    await refresh();
    await queryClient.invalidateQueries({ queryKey: buyerKeys.all });
    if (order.id !== variables.id) {
      toast.success('Ese cliente ya tenía un pedido en esta tanda: se unieron.');
    }
  }

  return useMutation({
    mutationFn: setOrderBranch,
    onSuccess: handleSuccess,
    onError: showError,
  });
}

export function useMoveOrderItemsMutation() {
  const refresh = useRefreshOrders();

  async function handleSuccess(result: OrderMoveItemsResponse) {
    await refresh();
    const destination = result.target.branch?.name ?? 'un pedido aparte, sin cliente';
    toast.success(`Producto movido a ${destination}.`);
  }

  return useMutation({
    mutationFn: moveOrderItems,
    onSuccess: handleSuccess,
    onError: showError,
  });
}

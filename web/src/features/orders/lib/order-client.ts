import type { OrderSummary } from '@wsp/contracts';

export type ClientState = 'known' | 'new' | 'unidentified';

type OrderClient = Pick<OrderSummary, 'branch' | 'branch_label'>;

export function clientState(order: OrderClient): ClientState {
  if (order.branch) {
    return 'known';
  }
  return order.branch_label ? 'new' : 'unidentified';
}

export function clientName(order: OrderClient): string {
  return order.branch?.name ?? order.branch_label ?? 'Cliente sin identificar';
}

export const CLIENT_STATE_HINTS: Record<Exclude<ClientState, 'known'>, string> = {
  new: 'Cliente nuevo: falta agregarlo',
  unidentified: 'Falta elegir el cliente',
};

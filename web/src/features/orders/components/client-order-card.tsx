import { useForm, useStore } from '@tanstack/react-form';
import { type OrderItemsBody, type OrderSummary, orderItemsBodySchema } from '@wsp/contracts';
import { Check, Plus, RotateCcw, Save, StickyNote, Store, Trash2 } from 'lucide-react';
import type { FormEvent } from 'react';
import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import OrderBranchPicker from '#/features/orders/components/order-branch-picker';
import OrderConfidence from '#/features/orders/components/order-confidence';
import OrderItemClientSelect from '#/features/orders/components/order-item-client-select';
import OrderProductPicker from '#/features/orders/components/order-product-picker';
import OrderStatusBadge from '#/features/orders/components/order-status-badge';
import OrderUnitPicker from '#/features/orders/components/order-unit-picker';
import { clientName } from '#/features/orders/lib/order-client';
import {
  useApproveOrderMutation,
  useRetryOrderMutation,
  useSaveOrderItemsMutation,
} from '#/features/orders/mutations/use-order-mutations';

type Props = {
  order: OrderSummary;
  messageNumbers: Map<number, number>;
  focusedMessageId: number | null;
  onFocusMessage: (messageId: number) => void;
  onApproved: () => void;
};

function initialValues(order: OrderSummary): OrderItemsBody {
  return {
    items: order.items.map((item) => ({
      product_id: item.product_id,
      source_message_id: item.source_message_id,
      raw_text: item.raw_text,
      quantity: item.quantity,
      unit: item.unit,
    })),
  };
}

function scrollToMessage(messageId: number) {
  document
    .getElementById(`message-${messageId}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export default function ClientOrderCard({
  order,
  messageNumbers,
  focusedMessageId,
  onFocusMessage,
  onApproved,
}: Props) {
  const saveMutation = useSaveOrderItemsMutation();
  const approveMutation = useApproveOrderMutation();
  const retryMutation = useRetryOrderMutation();
  const readOnly = order.status === 'approved' || order.status === 'processing';

  const form = useForm({
    defaultValues: initialValues(order),
    validators: { onChange: orderItemsBodySchema },
    onSubmit: async ({ value, meta }) => {
      const saved = await saveMutation.mutateAsync({ id: order.id, body: value }).catch(() => null);
      if (saved && meta === 'approve') {
        const approved = await approveMutation.mutateAsync(order.id).catch(() => null);
        if (approved) {
          onApproved();
        }
      }
    },
    onSubmitMeta: 'save' as 'save' | 'approve',
  });
  const isDirty = useStore(form.store, (state) => state.isDirty);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    form.handleSubmit('save');
  }

  function focusMessage(messageId: number) {
    onFocusMessage(messageId);
    scrollToMessage(messageId);
  }

  const error = saveMutation.error ?? approveMutation.error;

  return (
    <form
      id={`order-${order.id}`}
      onSubmit={handleSubmit}
      data-status={order.status}
      className="flex scroll-mt-4 flex-col gap-4 rounded-lg border bg-card p-5 shadow-xs data-[status=approved]:bg-card/60"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="inline-flex items-center gap-2 font-semibold text-lg">
          <Store className="size-5 text-muted-foreground" />
          {clientName(order)}
          <span className="font-normal text-muted-foreground text-sm">
            · {order.items.length === 1 ? '1 producto' : `${order.items.length} productos`}
          </span>
        </h2>
        <OrderStatusBadge status={order.status} />
      </div>

      <OrderBranchPicker order={order} />

      {order.notes && (
        <p className="flex items-start gap-2 self-start rounded-md bg-muted px-3 py-2 text-sm">
          <StickyNote className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          {order.notes}
        </p>
      )}

      {order.status === 'failed' && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-destructive/10 px-3 py-2 text-destructive text-sm">
          <span>{order.error ?? 'No se pudo armar el pedido.'}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={retryMutation.isPending}
            onClick={() => retryMutation.mutate(order.id)}
          >
            <RotateCcw className="size-4" />
            Reintentar con IA
          </Button>
        </div>
      )}

      {order.status === 'processing' && (
        <p className="text-muted-foreground text-sm">La IA está armando este pedido…</p>
      )}

      <fieldset disabled={readOnly} className="flex flex-col gap-2 border-0 p-0">
        <form.Field name="items" mode="array">
          {(itemsField) => (
            <div className="flex flex-col gap-2">
              {itemsField.state.value.length === 0 && (
                <p className="text-muted-foreground text-sm">Sin productos.</p>
              )}
              {itemsField.state.value.map((item, index) => {
                const original = order.items[index];
                const itemId = isDirty ? null : (original?.id ?? null);
                const sourceId = item.source_message_id;
                return (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional in the form array
                    key={index}
                    data-unknown={item.product_id === null}
                    data-focused={sourceId !== null && sourceId === focusedMessageId}
                    className="flex flex-col gap-2 rounded-md border p-3 data-[focused=true]:border-primary data-[unknown=true]:border-destructive data-[focused=true]:bg-accent/40 data-[unknown=true]:bg-destructive/5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-48 flex-1">
                        <form.Field name={`items[${index}].product_id`}>
                          {(field) => (
                            <OrderProductPicker
                              value={field.state.value}
                              disabled={readOnly}
                              onChange={field.handleChange}
                            />
                          )}
                        </form.Field>
                      </div>
                      <div className="w-20">
                        <form.Field name={`items[${index}].quantity`}>
                          {(field) => (
                            <Input
                              type="number"
                              aria-label="Cantidad"
                              min={0}
                              step="0.5"
                              value={Number.isNaN(field.state.value) ? '' : field.state.value}
                              aria-invalid={field.state.meta.errors.length > 0}
                              onChange={(event) => field.handleChange(event.target.valueAsNumber)}
                            />
                          )}
                        </form.Field>
                      </div>
                      <div className="w-32">
                        <form.Field name={`items[${index}].unit`}>
                          {(field) => (
                            <OrderUnitPicker
                              value={field.state.value}
                              disabled={readOnly}
                              onChange={field.handleChange}
                            />
                          )}
                        </form.Field>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Quitar producto"
                        onClick={() => itemsField.removeValue(index)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
                        {sourceId !== null ? (
                          <button
                            type="button"
                            className="shrink-0 cursor-pointer rounded-full bg-muted px-2 py-0.5 hover:bg-accent hover:text-accent-foreground"
                            onClick={() => focusMessage(sourceId)}
                          >
                            Mensaje #{messageNumbers.get(sourceId) ?? '?'}
                          </button>
                        ) : (
                          <span className="shrink-0">Agregado a mano</span>
                        )}
                        <span className="truncate">Escribió: "{item.raw_text}"</span>
                        {original && original.raw_text === item.raw_text && (
                          <OrderConfidence confidence={original.confidence} />
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                        Cliente:
                        <span className="w-52">
                          <OrderItemClientSelect
                            order={order}
                            itemId={itemId}
                            disabled={readOnly || isDirty}
                          />
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
              {!readOnly && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() =>
                    itemsField.pushValue({
                      product_id: null,
                      source_message_id: null,
                      raw_text: 'agregado a mano',
                      quantity: 1,
                      unit: 'lb',
                    })
                  }
                >
                  <Plus className="size-4" />
                  Agregar producto
                </Button>
              )}
            </div>
          )}
        </form.Field>

        {error && (
          <p className="text-destructive text-sm" role="alert">
            {error.message}
          </p>
        )}

        {!readOnly && (
          <form.Subscribe selector={(state) => [state.isSubmitting, state.canSubmit] as const}>
            {([isSubmitting, canSubmit]) => (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
                {isDirty && (
                  <span className="mr-auto text-muted-foreground text-xs">
                    Hay cambios sin guardar. Para cambiar el cliente de un producto, guardá primero.
                  </span>
                )}
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting || !canSubmit || !isDirty}
                >
                  <Save className="size-4" />
                  Guardar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting || !canSubmit}
                  onClick={() => form.handleSubmit('approve')}
                >
                  <Check className="size-4" />
                  {isDirty ? 'Guardar, aprobar y seguir' : 'Aprobar y seguir'}
                </Button>
              </div>
            )}
          </form.Subscribe>
        )}
      </fieldset>
    </form>
  );
}

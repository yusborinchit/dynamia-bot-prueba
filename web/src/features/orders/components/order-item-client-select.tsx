import { useQuery } from '@tanstack/react-query';
import type { OrderSummary } from '@wsp/contracts';
import { Picker, type PickerOption } from '#/components/ui/picker';
import { buyersQueryOptions } from '#/features/buyers/queries/buyers';
import { useMoveOrderItemsMutation } from '#/features/orders/mutations/use-order-mutations';
import { useLocalPicker } from '#/lib/use-local-picker';

const NO_CLIENT = 'none';

type Props = {
  order: OrderSummary;
  itemId: number | null;
  disabled: boolean;
};

export default function OrderItemClientSelect({ order, itemId, disabled }: Props) {
  const { data, isPending } = useQuery(buyersQueryOptions);
  const mutation = useMoveOrderItemsMutation();
  const branches = data?.find((buyer) => buyer.id === order.buyer.id)?.branches ?? [];
  const options: PickerOption[] = [
    ...branches.map((branch) => ({ value: branch.id, label: branch.name })),
    { value: NO_CLIENT, label: 'Pedido aparte, sin cliente' },
  ];
  const picker = useLocalPicker(options);
  const current = order.branch
    ? { value: order.branch.id, label: order.branch.name }
    : { value: NO_CLIENT, label: order.branch_label ?? 'Sin cliente' };

  function handleChange(option: PickerOption | null) {
    if (!option || itemId === null || option.value === current.value) {
      return;
    }
    mutation.mutate({
      id: order.id,
      body: {
        item_ids: [itemId],
        branch_id: option.value === NO_CLIENT ? null : Number(option.value),
      },
    });
  }

  return (
    <Picker
      variant="ghost"
      label="Cliente de este producto"
      value={current}
      options={picker.options}
      search={picker.search}
      loading={isPending}
      disabled={disabled || itemId === null || mutation.isPending}
      placeholder="Cliente…"
      searchPlaceholder="Buscar cliente…"
      emptyMessage="No hay clientes con ese nombre."
      onSearchChange={picker.onSearchChange}
      onChange={handleChange}
    />
  );
}

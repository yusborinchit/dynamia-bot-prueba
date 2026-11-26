import { useQuery } from '@tanstack/react-query';
import type { Branch, OrderSummary } from '@wsp/contracts';
import { Plus, Store, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Button } from '#/components/ui/button';
import { Picker, type PickerOption } from '#/components/ui/picker';
import BranchFormDialog from '#/features/buyers/components/branch-form-dialog';
import { buyersQueryOptions } from '#/features/buyers/queries/buyers';
import { clientState } from '#/features/orders/lib/order-client';
import { useSetOrderBranchMutation } from '#/features/orders/mutations/use-order-mutations';
import { useLocalPicker } from '#/lib/use-local-picker';

type Props = {
  order: OrderSummary;
};

function Explanation({ order }: Props) {
  const state = clientState(order);
  if (state === 'new') {
    return (
      <div className="flex items-start gap-2 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
        <p>
          <span className="font-medium">Cliente nuevo.</span> En los mensajes dice "
          {order.branch_label}", pero no está entre los clientes de {order.buyer.name}. Agregalo con
          el botón, o si ya existe con otro nombre, elegilo en la lista: el sistema va a recordar
          que "{order.branch_label}" es ese cliente.
        </p>
      </div>
    );
  }
  if (state === 'unidentified') {
    return (
      <div className="flex items-start gap-2 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
        <p>
          <span className="font-medium">No se sabe para qué cliente es.</span> Los mensajes no
          nombran a ningún cliente. Elegí a cuál de los clientes de {order.buyer.name} va este
          pedido.
        </p>
      </div>
    );
  }
  return null;
}

export default function OrderBranchPicker({ order }: Props) {
  const { data, isPending, isError } = useQuery(buyersQueryOptions);
  const mutation = useSetOrderBranchMutation();
  const branches = data?.find((buyer) => buyer.id === order.buyer.id)?.branches ?? [];
  const options = branches.map((branch) => ({ value: branch.id, label: branch.name }));
  const picker = useLocalPicker(options);
  const selected = options.find((option) => option.value === order.branch?.id) ?? null;
  const editable = order.status === 'draft' || order.status === 'failed';
  const state = clientState(order);
  const [changing, setChanging] = useState(false);

  function assign(branchId: number | null) {
    mutation.mutate(
      { id: order.id, body: { branch_id: branchId } },
      { onSuccess: () => setChanging(false) },
    );
  }

  function handleChange(option: PickerOption | null) {
    assign(option ? Number(option.value) : null);
  }

  function handleCreated(branch: Branch) {
    assign(branch.id);
  }

  if (state === 'known' && !changing) {
    const aliasHint =
      order.branch_label && order.branch_label !== order.branch?.name
        ? `En los mensajes figura como "${order.branch_label}".`
        : null;
    if (!aliasHint && !editable) {
      return null;
    }
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
        {aliasHint}
        {editable && (
          <button
            type="button"
            className="cursor-pointer underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => setChanging(true)}
          >
            ¿No es para {order.branch?.name}? Cambiar cliente
          </button>
        )}
      </p>
    );
  }

  return (
    <section
      data-missing={state !== 'known'}
      className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-xs data-[missing=true]:border-destructive data-[missing=true]:bg-destructive/5"
    >
      {state === 'known' ? (
        <p className="font-medium text-sm">Elegí el cliente correcto para este pedido.</p>
      ) : (
        <Explanation order={order} />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 font-medium text-sm">
          <Store className="size-4 text-muted-foreground" />
          Cliente
        </span>
        <div className="w-72 max-w-full">
          <Picker
            label="Cliente"
            value={selected}
            invalid={state !== 'known'}
            disabled={!editable || mutation.isPending}
            options={picker.options}
            search={picker.search}
            loading={isPending}
            errorMessage={isError ? 'No pudimos cargar los clientes.' : null}
            placeholder={
              branches.length > 0 ? 'Elegir un cliente existente…' : 'El vendedor no tiene clientes'
            }
            searchPlaceholder="Buscar cliente…"
            emptyMessage="Este vendedor no tiene clientes con ese nombre."
            onSearchChange={picker.onSearchChange}
            onChange={handleChange}
          />
        </div>
        {editable && (
          <BranchFormDialog
            buyerId={order.buyer.id}
            defaultName={state === 'new' ? (order.branch_label ?? undefined) : undefined}
            onSaved={handleCreated}
            trigger={
              <Button variant={state === 'new' ? 'default' : 'ghost'} size="sm">
                <Plus className="size-4" />
                {state === 'new'
                  ? `Agregar "${order.branch_label}" como cliente`
                  : 'Agregar cliente nuevo'}
              </Button>
            }
          />
        )}
        {changing && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setChanging(false)}>
            Cancelar
          </Button>
        )}
      </div>
    </section>
  );
}

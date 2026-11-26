import { useForm } from '@tanstack/react-form';
import type { Branch } from '@wsp/contracts';
import { type FormEvent, type ReactNode, useState } from 'react';
import { z } from 'zod';
import FieldError from '#/components/form/field-error';
import { Button } from '#/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '#/components/ui/dialog';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import { Textarea } from '#/components/ui/textarea';
import { useSaveBranchMutation } from '#/features/buyers/mutations/use-branch-mutations';
import { fieldInvalid } from '#/lib/form/field-invalid';

const branchFormSchema = z.object({
  name: z.string().trim().min(1).max(120),
  aliases: z.string(),
});

function parseAliases(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((alias) => alias.trim())
    .filter(Boolean);
}

type Props = {
  buyerId: number;
  branch?: Branch;
  defaultName?: string;
  trigger: ReactNode;
  onSaved?: (branch: Branch) => void;
};

export default function BranchFormDialog({
  buyerId,
  branch,
  defaultName,
  trigger,
  onSaved,
}: Props) {
  const [open, setOpen] = useState(false);
  const mutation = useSaveBranchMutation();

  const form = useForm({
    defaultValues: {
      name: branch?.name ?? defaultName ?? '',
      aliases: branch?.aliases.join(', ') ?? '',
    },
    validators: { onChange: branchFormSchema },
    onSubmit: async ({ value }) => {
      const saved = await mutation
        .mutateAsync({
          buyerId,
          id: branch?.id ?? null,
          body: { name: value.name.trim(), aliases: parseAliases(value.aliases) },
        })
        .catch(() => null);
      if (saved) {
        setOpen(false);
        onSaved?.(saved);
      }
    },
  });

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      form.reset();
      mutation.reset();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    form.handleSubmit();
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <div className="flex flex-col gap-2">
          <DialogTitle>{branch ? 'Editar cliente' : 'Nuevo cliente'}</DialogTitle>
          <DialogDescription>
            Un cliente es un restaurante o local al que le vende este vendedor. Los alias son otras
            formas en que el vendedor lo nombra en el grupo (por ejemplo en el pie de una foto).
          </DialogDescription>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <form.Field name="name">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor="branch-name">Nombre</Label>
                <Input
                  id="branch-name"
                  value={field.state.value}
                  aria-invalid={fieldInvalid(field.state.meta)}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldError meta={field.state.meta} />
              </div>
            )}
          </form.Field>

          <form.Field name="aliases">
            {(field) => (
              <div className="flex flex-col gap-2">
                <Label htmlFor="branch-aliases">Alias</Label>
                <Textarea
                  id="branch-aliases"
                  rows={3}
                  placeholder="bros, caes"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <p className="text-muted-foreground text-xs">Separados por coma.</p>
              </div>
            )}
          </form.Field>

          {mutation.isError && (
            <p className="text-destructive text-sm" role="alert">
              {mutation.error.message}
            </p>
          )}

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Guardando…' : 'Guardar'}
              </Button>
            )}
          </form.Subscribe>
        </form>
      </DialogContent>
    </Dialog>
  );
}
